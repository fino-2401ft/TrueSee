import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service.js';
import type {
  DevicePushToken,
  PushPlatform,
} from '../generated/prisma/client.js';

@Injectable()
export class DevicesRepository {
  constructor(private readonly prisma: PrismaService) {}

  upsertToken(
    userId: string,
    token: string,
    platform: PushPlatform,
  ): Promise<DevicePushToken> {
    return this.prisma.devicePushToken.upsert({
      where: { token },
      create: { id: randomUUID(), userId, token, platform },
      update: { userId, platform },
    });
  }

  findById(id: string): Promise<DevicePushToken | null> {
    return this.prisma.devicePushToken.findUnique({ where: { id } });
  }

  deleteById(id: string): Promise<{ count: number }> {
    return this.prisma.devicePushToken.deleteMany({ where: { id } });
  }

  listTokensForUser(userId: string): Promise<DevicePushToken[]> {
    return this.prisma.devicePushToken.findMany({ where: { userId } });
  }

  deleteByToken(token: string): Promise<{ count: number }> {
    return this.prisma.devicePushToken.deleteMany({ where: { token } });
  }
}
