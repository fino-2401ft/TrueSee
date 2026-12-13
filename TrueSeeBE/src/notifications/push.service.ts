import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/config.module.js';
import { DevicesRepository } from '../devices/devices.repository.js';

export type PushKind = 'MESSAGE' | 'LIKE' | 'COMMENT';

export interface PushPayload {
  kind: PushKind;
  recipientId: string;
  actorId: string;
  conversationId?: string;
  postId?: string;
  title: string;
  body: string;
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly devices: DevicesRepository,
    private readonly config: AppConfigService,
  ) {}

  /** Skip self; never include full private content in data. */
  shouldNotify(recipientId: string, actorId: string): boolean {
    return recipientId !== actorId;
  }

  async notify(payload: PushPayload): Promise<void> {
    if (!this.shouldNotify(payload.recipientId, payload.actorId)) return;

    const tokens = await this.devices.listTokensForUser(payload.recipientId);
    if (tokens.length === 0) return;

    const accessToken = this.config.get('EXPO_ACCESS_TOKEN');
    const messages = tokens.map((t) => ({
      to: t.token,
      title: payload.title,
      body: payload.body,
      data: {
        kind: payload.kind,
        conversationId: payload.conversationId ?? null,
        postId: payload.postId ?? null,
      },
      sound: 'default',
    }));

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      };
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers,
        body: JSON.stringify(messages),
      });
      if (!res.ok) {
        this.logger.warn(`Expo push failed status=${res.status}`);
      }
    } catch (err) {
      this.logger.warn(
        `Expo push error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
