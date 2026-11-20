import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  GameProvider,
  LaunchRequest,
  WalletErrorCode,
  WalletReply,
  WalletRequest,
} from './provider.types';

/**
 * A worked example of a supplier adapter, and the one the tests run against.
 *
 * No commercial supplier is connected to this platform. This adapter exists so the
 * integration itself — launch, signing, bet, win, rollback, balance — is real code that
 * runs and is tested, rather than a plan. A real supplier is a file like this one plus
 * credentials in the environment; nothing else in the system has to change.
 *
 * Its scheme is the common one: HMAC-SHA256 over the raw body, in a header.
 */
export class DemoProvider implements GameProvider {
  readonly code = 'DEMO';

  constructor(
    private readonly secret: string | undefined,
    private readonly baseUrl: string | undefined,
  ) {}

  get configured(): boolean {
    return Boolean(this.secret && this.baseUrl);
  }

  verifySignature(headers: Record<string, string | undefined>, body: unknown): boolean {
    if (!this.secret) return false;
    if (typeof body !== 'object' || body === null) return false;

    const signature = headers['x-demo-signature'];
    if (typeof signature !== 'string') return false;

    const expected = createHmac('sha256', this.secret)
      .update(JSON.stringify(body))
      .digest('hex');

    // Constant-time, and length-checked first because timingSafeEqual throws otherwise.
    const given = Buffer.from(signature, 'utf8');
    const want = Buffer.from(expected, 'utf8');
    return given.length === want.length && timingSafeEqual(given, want);
  }

  parseWalletRequest(body: unknown): WalletRequest | null {
    if (typeof body !== 'object' || body === null) return null;

    const payload = body as Record<string, unknown>;
    const operation = payload.operation;
    if (
      operation !== 'balance' &&
      operation !== 'bet' &&
      operation !== 'win' &&
      operation !== 'rollback'
    ) {
      return null;
    }
    if (typeof payload.token !== 'string') return null;
    if (typeof payload.reference !== 'string') return null;

    const amount = payload.amount ?? '0';
    if (typeof amount !== 'string' || !/^\d{1,18}$/.test(amount)) return null;

    return {
      operation,
      token: payload.token,
      reference: payload.reference,
      amount: BigInt(amount),
      roundRef: typeof payload.roundRef === 'string' ? payload.roundRef : undefined,
      undoes: typeof payload.undoes === 'string' ? payload.undoes : undefined,
    };
  }

  renderWalletReply(request: WalletRequest, reply: WalletReply): unknown {
    return {
      status: 'OK',
      operation: request.operation,
      balance: reply.balance.toString(),
      reference: reply.reference,
    };
  }

  renderWalletError(request: WalletRequest | null, code: WalletErrorCode): unknown {
    return { status: 'ERROR', operation: request?.operation ?? null, code };
  }

  async launchUrl(request: LaunchRequest): Promise<string> {
    if (!this.baseUrl || !this.secret) {
      throw new Error('The DEMO provider has no credentials configured');
    }

    const url = new URL(this.baseUrl);
    url.searchParams.set('game', request.gameCode);
    url.searchParams.set('token', request.token);
    url.searchParams.set('lang', request.language);
    url.searchParams.set('return', request.returnUrl);
    // Suppliers sign the launch too, so a URL cannot be hand-assembled by a player.
    url.searchParams.set(
      'sig',
      createHmac('sha256', this.secret)
        .update(`${request.gameCode}:${request.token}`)
        .digest('hex'),
    );
    return url.toString();
  }
}
