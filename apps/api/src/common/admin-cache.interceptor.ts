import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { tap } from 'rxjs';
import type { Request } from 'express';
import { CacheService } from './redis/cache.service';

/**
 * Clears the public caches after an admin changes anything.
 *
 * Without this an operator would disable a game, see it stay on the board for the length
 * of a TTL, and reasonably conclude the panel is broken. Doing it here rather than in
 * each handler means a new admin endpoint cannot forget: anything that is not a GET
 * under /admin clears them.
 */
@Injectable()
export class AdminCacheInterceptor implements NestInterceptor {
  constructor(private readonly cache: CacheService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType() !== 'http') return next.handle();

    const request = context.switchToHttp().getRequest<Request>();
    const mutating = request.method !== 'GET' && request.path.includes('/admin/');
    if (!mutating) return next.handle();

    // After the response, and only when it succeeded: a rejected edit changed nothing.
    return next.handle().pipe(tap(() => void this.cache.invalidatePublic()));
  }
}
