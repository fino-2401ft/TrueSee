export type NotificationType = 'LIKE' | 'COMMENT' | 'SHARE' | 'FOLLOW';

export interface NotificationActor {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  isFollowedByMe: boolean;
}

export interface NotificationItem {
  id: string;
  type: NotificationType;
  createdAt: string;
  readAt: string | null;
  actor: NotificationActor;
  postId: string | null;
  commentId: string | null;
  previewText: string | null;
  postThumbnailUrl: string | null;
  postTextPreview: string | null;
}

export interface NotificationPage {
  items: NotificationItem[];
  nextCursor: string | null;
  unreadCount: number;
}

export interface ProfileShareItem {
  shareId: string;
  sharedAt: string;
  sharerId: string;
  available: boolean;
  post: import('./post').PostItem | null;
  unavailableReason?: 'NOT_FOUND' | 'FORBIDDEN';
}

export interface ProfileSharePage {
  items: ProfileShareItem[];
  nextCursor: string | null;
}
