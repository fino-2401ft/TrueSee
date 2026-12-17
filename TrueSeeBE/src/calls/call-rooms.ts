import { Injectable, Logger } from '@nestjs/common';
import { RoomServiceClient } from 'livekit-server-sdk';
import { AppConfigService } from '../config/config.module.js';

/** Server-side view of the LiveKit rooms that carry call media. */
@Injectable()
export class CallRooms {
  private readonly logger = new Logger(CallRooms.name);
  private client: RoomServiceClient | null = null;

  constructor(private readonly config: AppConfigService) {}

  private getClient(): RoomServiceClient | null {
    if (this.client) return this.client;
    const url = this.config.get('LIVEKIT_URL');
    const apiKey = this.config.get('LIVEKIT_API_KEY');
    const apiSecret = this.config.get('LIVEKIT_API_SECRET');
    if (!url || !apiKey || !apiSecret) return null;
    this.client = new RoomServiceClient(url, apiKey, apiSecret, {
      requestTimeout: 5,
    });
    return this.client;
  }

  /** True only when LiveKit confirms nobody is in the room. */
  async isEmpty(roomName: string): Promise<boolean> {
    const client = this.getClient();
    if (!client) return false;
    try {
      const participants = await client.listParticipants(roomName);
      return participants.length === 0;
    } catch (err) {
      if (isNotFound(err)) return true;
      this.logger.warn({ err }, 'Could not read LiveKit room');
      return false;
    }
  }

  /** Best effort: disconnects anyone still in the room. */
  async close(roomName: string): Promise<void> {
    const client = this.getClient();
    if (!client) return;
    try {
      await client.deleteRoom(roomName);
    } catch (err) {
      if (isNotFound(err)) return;
      this.logger.warn({ err }, 'Could not close LiveKit room');
    }
  }
}

function isNotFound(err: unknown): boolean {
  return err instanceof Error && 'status' in err && err.status === 404;
}
