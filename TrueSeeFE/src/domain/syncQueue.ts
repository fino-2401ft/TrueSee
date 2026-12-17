export type SyncOpType =
  | 'MESSAGE_SEND'
  | 'MESSAGE_RETRY'
  | 'POST_CREATE'
  | 'POST_UPDATE'
  | 'POST_DELETE'
  | 'STORY_CREATE';

export type SyncQueueStatus = 'pending' | 'in_flight' | 'failed';

export interface SyncQueueItem {
  id: string;
  userId: string;
  opType: SyncOpType;
  payloadJson: string;
  status: SyncQueueStatus;
  attempts: number;
  nextAttemptAt: string | null;
  createdAt: string;
}
