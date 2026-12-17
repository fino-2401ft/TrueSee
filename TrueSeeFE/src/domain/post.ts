export type PostVisibility = 'PUBLIC' | 'FOLLOWERS';
export type PostMediaType = 'IMAGE' | 'VIDEO';

export interface PostMedia {
  id: string;
  mediaType: PostMediaType;
  url: string;
  durationSeconds?: number | null;
}

export interface PostComment {
  id: string;
  userId: string;
  parentId?: string | null;
  username: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  content: string;
  createdAt: string;
  updatedAt?: string;
}

export type LocalPostStatus = 'queued' | 'sending' | 'sent' | 'failed';

export interface PostItem {
  id: string;
  clientPostId?: string | null;
  text: string;
  visibility: PostVisibility;
  syncStatus?: LocalPostStatus;
  author: {
    id: string;
    username: string | null;
    displayName: string | null;
    avatarUrl: string | null;
    isVerified?: boolean;
  };
  media: PostMedia[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  isLikedByMe: boolean;
  recentComments: PostComment[];
  createdAt: string;
}

export interface FeedPage {
  items: PostItem[];
  nextCursor: string | null;
}

export interface CommentList {
  items: PostComment[];
}
