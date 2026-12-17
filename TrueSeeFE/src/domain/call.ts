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

/** The server ends an unanswered call after 20 s; leave room for the network. */
export const RING_GIVE_UP_MS = 25_000;

/** Time both sides get to join the media room after the call is answered. */
export const JOIN_GIVE_UP_MS = 30_000;

/** How long a peer may drop out of the room before the call is over. */
export const PEER_LOST_MS = 10_000;

/** What to show when a call is over. `role` is the viewer's side. */
export function callEndedLabel(
  status: CallStatus,
  role: 'caller' | 'callee',
): string {
  switch (status) {
    case 'REJECTED':
      return role === 'caller' ? 'Call declined' : 'Call ended';
    case 'MISSED':
      return role === 'caller' ? 'No answer' : 'Missed call';
    case 'FAILED':
      return 'Call cancelled';
    default:
      return 'Call ended';
  }
}
