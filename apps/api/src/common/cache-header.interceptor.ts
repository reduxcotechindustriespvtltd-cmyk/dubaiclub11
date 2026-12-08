import {
  Injectable,
  SetMetadata,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { tap } from 'rxjs';
import type { Response } from 'express';

export const PUBLIC_CACHE_SECONDS = 'public-cache-seconds';

/**
 * Marks a response as identical for every visitor, and says for how long.
 *
 * Only for answers that carry nothing personal: the lobby, the rules, published content.
 * A handler that reads the session must never carry this, or a CDN would hand one
 * player's answer to the next.
 */
export const PublicCache = (seconds: number) => SetMetadata(PUBLIC_CACHE_SECONDS, seconds);

/**
 * Lets the edge do the work.
 *
 * Our own cache stops a hundred thousand players becoming a hundred thousand queries;
 * this stops them becoming a hundred thousand requests. Cloudflare — or any cache in
 * front — can answer the lobby itself, and `stale-while-revalidate` means the one
 * request that does reach us never leaves anybody waiting.
 */
@Injectable()
export class CacheHeaderInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const seconds = this.reflector.getAllAndOverride<number | undefined>(PUBLIC_CACHE_SECONDS, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!seconds || context.getType() !== 'http') return next.handle();

    // Only once the handler has answered. Setting it up front would also mark a 404 or
    // a 500 as cacheable, and a CDN would then hand that error to everybody who asked
    // for the next few minutes.
    return next.handle().pipe(
      tap(() => {
        context
          .switchToHttp()
          .getResponse<Response>()
          .setHeader(
            'Cache-Control',
            `public, max-age=${seconds}, stale-while-revalidate=${seconds * 4}`,
          );
      }),
    );
  }
}
