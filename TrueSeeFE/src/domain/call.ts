export type CallMediaType = 'VOICE' | 'VIDEO';

export type CallStatus =
  | 'RINGING'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'ENDED'
  | 'REJECTED'
  | 'MISSED'
  | 'FAILED';

export type CallParticipant = {
  id: string;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
};

export type CallRecord = {
  id: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  mediaType: CallMediaType;
  status: CallStatus;
  livekitRoomName: string;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  caller?: CallParticipant;
  callee?: CallParticipant;
};

export type CallTokenPayload = {
  call: CallRecord;
  token: string;
  livekitUrl: string;
};

export type CallPage = {
  items: CallRecord[];
  nextCursor: string | null;
};
