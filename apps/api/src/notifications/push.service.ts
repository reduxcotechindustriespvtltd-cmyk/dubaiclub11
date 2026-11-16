import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { messaging } from 'firebase-admin';

export interface PushMessage {
  title: string;
  body: string;
  linkUrl?: string;
}

/**
 * Firebase Cloud Messaging.
 *
 * When no service-account credentials are configured this logs and reports
 * `delivered: 0` with `configured: false`. It does not pretend to have sent anything —
 * an admin looking at a campaign needs to be able to tell "nobody was reachable" from
 * "push is not set up on this environment".
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private messaging: messaging.Messaging | null = null;
  private initialised = false;

  constructor(private readonly config: ConfigService) {}

  get configured(): boolean {
    return Boolean(this.config.get<string>('FIREBASE_SERVICE_ACCOUNT'));
  }

  private async messagingClient() {
    if (this.initialised) return this.messaging;
    this.initialised = true;

    const raw = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT');
    if (!raw) {
      this.logger.warn('FIREBASE_SERVICE_ACCOUNT is not set; push notifications are disabled');
      return null;
    }

    try {
      // Imported lazily so the SDK is only loaded where push is actually used.
      const admin = await import('firebase-admin');
      if (admin.apps.length === 0) {
        admin.initializeApp({ credential: admin.credential.cert(JSON.parse(raw)) });
      }
      this.messaging = admin.messaging();
    } catch (error) {
      this.logger.error(`Could not initialise Firebase: ${(error as Error).message}`);
      this.messaging = null;
    }

    return this.messaging;
  }

  /**
   * Sends to a set of device tokens. Returns which tokens the service rejected as
   * unregistered so the caller can delete them rather than retry them forever.
   */
  async send(
    tokens: string[],
    message: PushMessage,
  ): Promise<{ configured: boolean; delivered: number; staleTokens: string[] }> {
    if (tokens.length === 0) return { configured: this.configured, delivered: 0, staleTokens: [] };

    const messaging = await this.messagingClient();
    if (!messaging) return { configured: false, delivered: 0, staleTokens: [] };

    const response = await messaging.sendEachForMulticast({
      tokens,
      notification: { title: message.title, body: message.body },
      data: message.linkUrl ? { linkUrl: message.linkUrl } : undefined,
    });

    const staleTokens = response.responses
      .map((result, index) =>
        !result.success &&
        (result.error?.code === 'messaging/registration-token-not-registered' ||
          result.error?.code === 'messaging/invalid-registration-token')
          ? (tokens[index] as string)
          : null,
      )
      .filter((token): token is string => token !== null);

    return { configured: true, delivered: response.successCount, staleTokens };
  }
}
