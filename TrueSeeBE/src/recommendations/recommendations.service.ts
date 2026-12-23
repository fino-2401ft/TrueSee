import { Injectable } from '@nestjs/common';
import {
  computeAdaptiveAlpha,
  jaccardSimilarity,
  scorePostHybrid,
  scoreUserCandidate,
  tokenizeText,
  type RecommendationMode,
} from './hybrid-scoring.js';
import type {
  RecommendedFeedPageDto,
  RecommendedPostDto,
  RecommendedUserDto,
  RecommendedUsersResponseDto,
} from './recommendations.dto.js';
import {
  RecommendationsRepository,
  type CandidatePostRow,
} from './recommendations.repository.js';
import type {
  RecommendedFeedQueryInput,
  RecommendedUsersQueryInput,
} from './recommendations.schemas.js';

@Injectable()
export class RecommendationsService {
  constructor(private readonly repository: RecommendationsRepository) {}

  private mapPost(
    row: CandidatePostRow,
    recommendationScore: number,
    recommendationReason: string,
  ): RecommendedPostDto {
    return {
      id: row.id,
      clientPostId: row.clientPostId,
      text: row.text,
      visibility: row.visibility,
      author: {
        id: row.author.id,
        username: row.author.username,
        displayName: row.author.displayName,
        avatarUrl: row.author.avatarUrl,
        isVerified: row.author.isVerified,
      },
      media: row.media.map((m) => ({
        id: m.id,
        mediaType: m.mediaType,
        url: m.url,
        durationSeconds: m.durationSeconds,
      })),
      likesCount: row._count.likes + row.engagementBoostLikes,
      commentsCount: row._count.comments + row.engagementBoostComments,
      sharesCount: row._count.shares + row.engagementBoostShares,
      isLikedByMe: row.likes.length > 0,
      recentComments: row.comments.map((c) => ({
        id: c.id,
        userId: c.userId,
        parentId: c.parentId,
        username: c.user.username,
        displayName: c.user.displayName,
        avatarUrl: c.user.avatarUrl,
        content: c.content,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      createdAt: row.createdAt.toISOString(),
      recommendationScore,
      recommendationReason,
    };
  }

  async getRecommendedFeed(
    viewerId: string,
    query: RecommendedFeedQueryInput,
  ): Promise<RecommendedFeedPageDto> {
    const now = new Date();
    const [signals, candidates] = await Promise.all([
      this.repository.getViewerSignals(viewerId),
      this.repository.listPermittedCandidatePosts(viewerId, 200),
    ]);

    const alpha = computeAdaptiveAlpha(signals.interactionCount);
    const mode: RecommendationMode = alpha > 0 ? 'hybrid' : 'cold_start';

    const viewerTokens = tokenizeText(signals.interestTexts.join(' '));
    const neighborWeights = new Map<string, number>();

    if (mode === 'hybrid') {
      const potentialNeighbors = new Set<string>();
      for (const post of candidates) {
        for (const uid of post.engagedUserIds) {
          if (uid !== viewerId) potentialNeighbors.add(uid);
        }
      }
      const neighborMap = await this.repository.getNeighborInteractions([
        ...potentialNeighbors,
      ]);
      for (const [neighborId, nSig] of neighborMap) {
        const likeSim = jaccardSimilarity(
          signals.likedPostIds,
          nSig.likedPostIds,
        );
        const followSim = jaccardSimilarity(
          signals.followedIds,
          nSig.followedIds,
        );
        const combined = 0.6 * likeSim + 0.4 * followSim;
        if (combined > 0) {
          neighborWeights.set(neighborId, combined);
        }
      }
    }

    const ranked = candidates
      .map((row) => {
        const scored = scorePostHybrid({
          viewerInteractionCount: signals.interactionCount,
          viewerTokens,
          viewerFollowedIds: signals.followedIds,
          viewerAuthorAffinity: signals.authorAffinityIds,
          neighborWeights,
          post: {
            authorId: row.authorId,
            text: row.text,
            createdAt: row.createdAt,
            likes: row._count.likes + row.engagementBoostLikes,
            comments: row._count.comments + row.engagementBoostComments,
            shares: row._count.shares + row.engagementBoostShares,
            engagedUserIds: row.engagedUserIds,
          },
          now,
        });
        return { row, scored };
      })
      .sort((a, b) => {
        if (b.scored.score !== a.scored.score) {
          return b.scored.score - a.scored.score;
        }
        const timeDiff = b.row.createdAt.getTime() - a.row.createdAt.getTime();
        if (timeDiff !== 0) return timeDiff;
        return b.row.id.localeCompare(a.row.id);
      });

    const pageSlice = ranked.slice(query.offset, query.offset + query.limit);
    const nextOffset =
      query.offset + query.limit < ranked.length
        ? query.offset + query.limit
        : null;

    return {
      items: pageSlice.map(({ row, scored }) =>
        this.mapPost(row, scored.score, scored.reason),
      ),
      nextOffset,
      mode,
    };
  }

  async getRecommendedUsers(
    viewerId: string,
    query: RecommendedUsersQueryInput,
  ): Promise<RecommendedUsersResponseDto> {
    const signals = await this.repository.getViewerSignals(viewerId);
    const candidates = await this.repository.listCandidateUsers(
      viewerId,
      signals.followedIds,
      signals.likedPostIds,
      100,
    );

    const ranked: Array<{ dto: RecommendedUserDto; followersCount: number }> =
      candidates.map((candidate) => {
        const scored = scoreUserCandidate({
          viewerProfile: signals.profile,
          candidate: {
            category: candidate.category,
            location: candidate.location,
            work: candidate.work,
            mutualCount: candidate.mutualCount,
            coLikedPostsCount: candidate.coLikedPostsCount,
            followersCount: candidate.followersCount,
            followsViewer: candidate.followsViewer,
            postsCount: candidate.postsCount,
          },
        });
        return {
          followersCount: candidate.followersCount,
          dto: {
            id: candidate.id,
            username: candidate.username,
            displayName: candidate.displayName,
            avatarUrl: candidate.avatarUrl,
            bio: candidate.bio,
            category: candidate.category,
            location: candidate.location,
            isVerified: candidate.isVerified,
            mutualCount: scored.mutualCount,
            score: scored.score,
            reason: scored.reason,
          },
        };
      });

    ranked.sort((a, b) => {
      if (b.dto.score !== a.dto.score) return b.dto.score - a.dto.score;
      if (b.dto.mutualCount !== a.dto.mutualCount) {
        return b.dto.mutualCount - a.dto.mutualCount;
      }
      if (b.followersCount !== a.followersCount) {
        return b.followersCount - a.followersCount;
      }
      return a.dto.id.localeCompare(b.dto.id);
    });

    return {
      items: ranked.slice(0, query.limit).map((r) => r.dto),
    };
  }
}
