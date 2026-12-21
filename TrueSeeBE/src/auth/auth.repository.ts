import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import {
  Prisma,
  type AuthSession,
  type SessionClientType,
  type SessionRevokedReason,
  type User,
} from '../generated/prisma/client.js';

export interface SessionTokenData {
  accessTokenHash: string;
  accessExpiresAt: Date;
  refreshTokenHash: string;
  refreshExpiresAt: Date;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super('Email already registered');
    this.name = 'DuplicateEmailError';
  }
}

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  findUserById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  /** Creates the user and its first session atomically. Throws DuplicateEmailError. */
  async createUserWithSession(
    email: string,
    passwordHash: string,
    session: SessionTokenData,
    clientType: SessionClientType,
  ): Promise<User> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { email, passwordHash } });
        await tx.authSession.create({
          data: { userId: user.id, clientType, ...session },
        });
        return user;
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new DuplicateEmailError();
      }
      throw error;
    }
  }

  /**
   * Revokes the user's active session of the same type (SUPERSEDED) and
   * creates a new one. A replaced phone also stops getting pushes; the new one
   * registers.
   */
  async replaceSessions(
    userId: string,
    session: SessionTokenData,
    clientType: SessionClientType,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.authSession.updateMany({
        where: { userId, clientType, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'SUPERSEDED' },
      }),
      this.prisma.authSession.create({
        data: { userId, clientType, ...session },
      }),
      ...(clientType === 'MOBILE'
        ? [this.prisma.devicePushToken.deleteMany({ where: { userId } })]
        : []),
    ]);
  }

  findActiveSessionByAccessHash(
    accessTokenHash: string,
    now: Date,
  ): Promise<AuthSession | null> {
    return this.prisma.authSession.findFirst({
      where: { accessTokenHash, revokedAt: null, accessExpiresAt: { gt: now } },
    });
  }

  findActiveSessionByRefreshHash(
    refreshTokenHash: string,
    clientType: SessionClientType,
    now: Date,
  ): Promise<AuthSession | null> {
    return this.prisma.authSession.findFirst({
      where: {
        refreshTokenHash,
        clientType,
        revokedAt: null,
        refreshExpiresAt: { gt: now },
      },
    });
  }

  /**
   * Rotates both token hashes on the same row. Conditional on the presented
   * refresh hash still being current, so a replayed token loses the race.
   * Returns false if the row was not updated.
   */
  async rotateSession(
    oldRefreshTokenHash: string,
    next: SessionTokenData,
    now: Date,
  ): Promise<boolean> {
    const result = await this.prisma.authSession.updateMany({
      where: {
        refreshTokenHash: oldRefreshTokenHash,
        revokedAt: null,
        refreshExpiresAt: { gt: now },
      },
      data: { ...next, rotatedAt: now },
    });
    return result.count === 1;
  }

  /** A user has one phone session, so the push tokens end with it. */
  async revokeSession(
    sessionId: string,
    reason: SessionRevokedReason,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.devicePushToken.deleteMany({
        where: {
          user: {
            sessions: {
              some: { id: sessionId, clientType: 'MOBILE', revokedAt: null },
            },
          },
        },
      }),
      this.prisma.authSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: reason },
      }),
    ]);
  }

  // --- failed sign-in attempts ---

  /** Attempt timestamps for the email inside the window, oldest first. */
  async listFailedAttemptsSince(email: string, since: Date): Promise<Date[]> {
    const rows = await this.prisma.failedSignInAttempt.findMany({
      where: { email, attemptedAt: { gt: since } },
      orderBy: { attemptedAt: 'asc' },
      select: { attemptedAt: true },
    });
    return rows.map((row) => row.attemptedAt);
  }

  async recordFailedAttempt(email: string): Promise<void> {
    await this.prisma.failedSignInAttempt.create({ data: { email } });
  }

  async clearFailedAttempts(email: string): Promise<void> {
    await this.prisma.failedSignInAttempt.deleteMany({ where: { email } });
  }

  async deleteFailedAttemptsBefore(before: Date): Promise<void> {
    await this.prisma.failedSignInAttempt.deleteMany({
      where: { attemptedAt: { lt: before } },
    });
  }
}
