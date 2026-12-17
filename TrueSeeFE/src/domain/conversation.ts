export type ConversationType = 'DIRECT' | 'GROUP';
export type ConversationMemberRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface ChatUserPublic {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}

export interface MemberProjection {
  userId: string;
  role: ConversationMemberRole;
  leftAt: string | null;
  user: ChatUserPublic;
}

export interface MessagePreview {
  id: string;
  kind: 'TEXT' | 'IMAGE' | 'VIDEO';
  body: string | null;
  senderId: string;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  type: ConversationType;
  title: string | null;
  updatedAt: string;
  unreadCount: number;
  lastMessage: MessagePreview | null;
  members: MemberProjection[];
  myRole?: ConversationMemberRole;
  createdById?: string;
}

export interface ConversationPage {
  items: ConversationSummary[];
  nextCursor: string | null;
}
