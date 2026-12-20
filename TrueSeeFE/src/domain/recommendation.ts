import type { PostItem } from './post';

export type RecommendationMode = 'hybrid' | 'cold_start';

export interface RecommendedPostItem extends PostItem {
  recommendationScore: number;
  recommendationReason: string;
}

export interface RecommendedFeedPage {
  items: RecommendedPostItem[];
  nextOffset: number | null;
  mode: RecommendationMode;
}

export interface RecommendedUser {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  category: string | null;
  location: string | null;
  isVerified: boolean;
  mutualCount: number;
  score: number;
  reason: string;
}

export interface RecommendedUsersPage {
  items: RecommendedUser[];
}
