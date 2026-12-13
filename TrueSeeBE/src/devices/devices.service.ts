import { HttpStatus, Injectable } from '@nestjs/common';
import { AppError } from '../common/app-error.js';
import { ErrorCode } from '../common/error-codes.js';
import type {
  DevicePushToken,
  PushPlatform,
} from '../generated/prisma/client.js';
import { DevicesRepository } from './devices.repository.js';
import type { RegisterPushTokenInput } from './devices.schemas.js';

export interface DevicePushTokenDto {
  id: string;
  userId: string;
  platform: PushPlatform;
  createdAt: string;
  updatedAt: string;
}

@Injectable()
export class DevicesService {
  constructor(private readonly repository: DevicesRepository) {}

  async register(
    userId: string,
    input: RegisterPushTokenInput,
  ): Promise<DevicePushTokenDto> {
    const row = await this.repository.upsertToken(
      userId,
      input.token,
      input.platform,
    );
    return {
      id: row.id,
      userId: row.userId,
      platform: row.platform,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async revoke(userId: string, id: string): Promise<void> {
    const row = await this.repository.findById(id);
    if (!row) return;
    if (row.userId !== userId) {
      throw new AppError(
        ErrorCode.FORBIDDEN,
        HttpStatus.FORBIDDEN,
        'Token belongs to another user',
      );
    }
    await this.repository.deleteById(id);
  }

  listTokensForUser(userId: string): Promise<DevicePushToken[]> {
    return this.repository.listTokensForUser(userId);
  }
}
