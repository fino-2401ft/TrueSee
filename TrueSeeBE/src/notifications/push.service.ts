import { Injectable, Logger } from '@nestjs/common';
import { DevicesRepository } from '../devices/devices.repository.js';
import { FcmClient } from './fcm.client.js';

interface PushBase {
  recipientId: string;
  actorId: string;
}

/**
 * What a phone is told. Never put private content (message text, comment
 * text) in here, only who and where.
 */
export type PushPayload = PushBase &
  (
    | {
        kind: 'MESSAGE';
        conversationId: string;
        title: string;
        body: string;
      }
    | {
        kind: 'LIKE' | 'COMMENT';
        postId: string;
        title: string;
        body: string;
      }
    | {
        kind: 'CALL';
        callId: string;
        conversationId: string;
        mediaType: string;
        callerName: string;
        /** Lets the notification's Decline button work without opening the app. */
        declineToken: string;
      }
    | {
        /** `CALL_TAKEN`: answered or declined in the browser. */
        kind: 'CALL_MISSED' | 'CALL_TAKEN';
        callId: string;
        conversationId: string;
        mediaType: string;
        callerName: string;
      }
  );

const DAY_SECONDS = 86_400;
/** A call nobody can answer any more must not ring a phone that wakes up late. */
const CALL_TTL_SECONDS = 30;

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    private readonly devices: DevicesRepository,
    private readonly fcm: FcmClient,
  ) {}

  /** Nobody is notified about their own actions. */
  shouldNotify(recipientId: string, actorId: string): boolean {
    return recipientId !== actorId;
  }

  /** Never throws. Returns how many devices the push was handed over for. */
  async notify(payload: PushPayload): Promise<number> {
    const { actorId, ...data } = payload;
    if (!this.shouldNotify(payload.recipientId, actorId)) return 0;
    if (!this.fcm.isConfigured) return 0;
    try {
      const devices = await this.devices.listTokensForUser(payload.recipientId);
      const results = await Promise.all(
        devices.map(async ({ token }) => {
          const result = await this.fcm.send(
            token,
            data,
            payload.kind === 'CALL' || payload.kind === 'CALL_TAKEN'
              ? CALL_TTL_SECONDS
              : DAY_SECONDS,
          );
          if (result === 'unregistered') {
            await this.devices.deleteByToken(token);
          }
          return result;
        }),
      );
      return results.filter((result) => result === 'sent').length;
    } catch (err) {
      this.logger.warn({ err }, 'Could not send a push');
      return 0;
    }
  }
}
