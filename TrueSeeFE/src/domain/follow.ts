export interface FollowProfileSummary {
  followerCount: number;
  followingCount: number;
  isFollowedByMe: boolean;
}

export interface FollowListItem {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
  isFollowedByMe: boolean;
}

export interface FollowListPage {
  items: FollowListItem[];
  nextCursor: string | null;
}
