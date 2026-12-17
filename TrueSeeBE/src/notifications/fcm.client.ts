import { createSign } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../config/config.module.js';
import type { FirebaseServiceAccount } from '../config/service-account.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const REQUEST_TIMEOUT_MS = 5_000;
/** Renew the Google access token this long before it expires. */
const EXPIRY_MARGIN_MS = 60_000;

export type FcmResult = 'sent' | 'unregistered' | 'failed';

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** Minimal client for the FCM HTTP v1 API. */
@Injectable()
export class FcmClient {
  private readonly logger = new Logger(FcmClient.name);
  private accessToken: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: AppConfigService) {}

  get isConfigured(): boolean {
    return this.config.get('FIREBASE_SERVICE_ACCOUNT') !== undefined;
  }

  /**
   * Sends a data-only message: the app itself decides what to show, also when
   * it is not running. High priority, so a sleeping phone wakes up for it.
   */
  async send(
    deviceToken: string,
    data: Record<string, string>,
    ttlSeconds: number,
  ): Promise<FcmResult> {
    const account = this.config.get('FIREBASE_SERVICE_ACCOUNT');
    if (!account) return 'failed';
    try {
      const res = await fetch(
        `https://fcm.googleapis.com/v1/projects/${account.projectId}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${await this.getAccessToken(account)}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            message: {
              token: deviceToken,
              data,
              android: { priority: 'HIGH', ttl: `${ttlSeconds}s` },
            },
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        },
      );
      if (res.ok) return 'sent';
      // 404 UNREGISTERED: the app was removed or got a new token.
      if (res.status === 404) return 'unregistered';
      if (res.status === 401) this.accessToken = null;
      this.logger.warn(`FCM refused a push, status=${res.status}`);
    } catch (err) {
      this.logger.warn(
        `FCM push error: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    return 'failed';
  }

  private async getAccessToken(
    account: FirebaseServiceAccount,
  ): Promise<string> {
    const now = Date.now();
    if (
      this.accessToken &&
      this.accessToken.expiresAt - EXPIRY_MARGIN_MS > now
    ) {
      return this.accessToken.value;
    }
    const issuedAt = Math.floor(now / 1000);
    const unsigned = [
      base64url({ alg: 'RS256', typ: 'JWT' }),
      base64url({
        iss: account.clientEmail,
        scope: SCOPE,
        aud: TOKEN_URL,
        iat: issuedAt,
        exp: issuedAt + 3600,
      }),
    ].join('.');
    const signature = createSign('RSA-SHA256')
      .update(unsigned)
      .sign(account.privateKey, 'base64url');
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature}`,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!res.ok) {
      throw new Error(`Google sign-in refused, status=${res.status}`);
    }
    const body = (await res.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.accessToken = {
      value: body.access_token,
      expiresAt: now + body.expires_in * 1000,
    };
    return body.access_token;
  }
}
