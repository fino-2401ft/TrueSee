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

/** The server ends an unanswered call after 40 s; leave room for the network. */
export const RING_GIVE_UP_MS = 45_000;

/** Time both sides get to join the media room after the call is answered. */
export const JOIN_GIVE_UP_MS = 30_000;

/** How long a peer may drop out of the room before the call is over. */
export const PEER_LOST_MS = 10_000;

/** True for calls that still ring or run; those are not part of the chat yet. */
export function isCallActive(status: CallStatus): boolean {
  return (
    status === 'RINGING' || status === 'CONNECTING' || status === 'CONNECTED'
  );
}

/** "2:05", or "1:02:05" for a long call. */
export function formatCallDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const tail = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${tail}` : `${m}:${tail}`;
}

export interface CallNote {
  title: string;
  detail: string;
  /** The viewer did not get to talk: shown in red. */
  missed: boolean;
}

/** How a finished call reads inside the chat, from the viewer's side. */
export function callNote(call: CallRecord, myId: string | null): CallNote {
  const kind = call.mediaType === 'VIDEO' ? 'video call' : 'voice call';
  const title = kind.charAt(0).toUpperCase() + kind.slice(1);
  const outgoing = call.callerId === myId;
  const unanswered = call.status === 'MISSED' || call.status === 'FAILED';
  if (unanswered && !outgoing) {
    return {
      title: `Missed ${kind}`,
      detail: 'Tap to call back',
      missed: true,
    };
  }
  if (unanswered) {
    return {
      title,
      detail: call.status === 'MISSED' ? 'No answer' : 'Not connected',
      missed: false,
    };
  }
  if (call.status === 'REJECTED') {
    return {
      title,
      detail: outgoing ? 'Declined' : 'You declined',
      missed: false,
    };
  }
  const detail =
    call.startedAt && call.endedAt
      ? `Ended · ${formatCallDuration(
          (Date.parse(call.endedAt) - Date.parse(call.startedAt)) / 1000,
        )}`
      : 'Ended';
  return { title, detail, missed: false };
}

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
