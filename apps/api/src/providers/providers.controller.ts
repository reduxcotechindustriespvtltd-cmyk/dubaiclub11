import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { ProvidersService } from './providers.service';

@Controller()
@UseGuards(JwtAuthGuard)
export class ProvidersController {
  constructor(private readonly providers: ProvidersService) {}

  /** Opens a supplier's game for the signed-in player. */
  @Post('games/provider/:slug/launch')
  launch(
    @CurrentUser() user: { id: string },
    @Param('slug') slug: string,
    @Body() body: { returnUrl?: string; language?: string },
  ) {
    return this.providers.launch(
      user.id,
      slug,
      typeof body.returnUrl === 'string' ? body.returnUrl : '/',
      typeof body.language === 'string' ? body.language : 'en',
    );
  }

  /**
   * The wallet callback a supplier calls on every bet, win and rollback.
   *
   * Public to our own auth because the caller is a server, not a player: the adapter
   * authenticates it by signature instead, and an unsigned or wrongly signed call is
   * refused before anything is looked up.
   */
  @Public()
  @Post('providers/:code/wallet')
  async wallet(
    @Param('code') code: string,
    @Headers() headers: Record<string, string | undefined>,
    @Body() body: unknown,
    @Res() res: Response,
  ): Promise<void> {
    const adapter = this.providers.adapter(code);
    if (!adapter || !adapter.configured) {
      res.status(404).json({ status: 'ERROR', code: 'UNKNOWN_PROVIDER' });
      return;
    }

    if (!adapter.verifySignature(headers, body)) {
      res.status(401).json(adapter.renderWalletError(null, 'BAD_SIGNATURE'));
      return;
    }

    // Signed, but we could not make sense of it: say so, rather than blaming the
    // signature and sending their engineers after the wrong thing.
    const request = adapter.parseWalletRequest(body);
    if (!request) {
      res.status(200).json(adapter.renderWalletError(null, 'MALFORMED'));
      return;
    }

    const result = await this.providers.wallet(request);
    if (result.error) {
      // A refusal is still a 200 for most suppliers; the code in the body is what they
      // read. Sending a 500 would have them retry a call we meant to decline.
      res.status(200).json(adapter.renderWalletError(request, result.error));
      return;
    }

    res.status(200).json(adapter.renderWalletReply(request, result.reply!));
  }

  /** Which adapters exist, and whether each has credentials here. */
  @Public()
  @Get('providers/status')
  status(@Query('verbose') _verbose?: string) {
    return this.providers.status();
  }
}
