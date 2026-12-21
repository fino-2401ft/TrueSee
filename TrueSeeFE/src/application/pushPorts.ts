import type { CallMediaType } from '../domain/call';

/** A call that rings here, from the socket or from a push. */
export interface IncomingCall {
  id: string;
  mediaType: CallMediaType;
  callerName: string;
}

export interface PushBridgeHandlers {
  /** A notification was tapped; read it with `takeAction`. */
  onAction?: () => void;
  onIncomingCall?: (call: IncomingCall) => void;
  onCallEnded?: (callId: string) => void;
}

/** The phone's notifications, which also work while the app is closed. */
export interface PushBridge {
  /** A notification rings for a call while the app is hidden. */
  readonly notifiesCalls: boolean;
  /** Pushes for anyone but this user are dropped; null when signed out. */
  setAccount(userId: string | null): void;
  /** The chat on screen gets no notifications. */
  setActiveConversation(conversationId: string | null): void;
  /** What the tapped notification asks for. Every tap is returned once. */
  takeAction(): Record<string, unknown> | null;
  /** The call whose notification is ringing right now. */
  ringingCall(): IncomingCall | null;
  cancelCallNotification(callId: string): void;
  startRingtone(): void;
  stopRingtone(): void;
  /** Keeps a call usable on a locked phone. Turn off when it is over. */
  showOverLockScreen(show: boolean): void;
  isLocked(): boolean;
  subscribe(handlers: PushBridgeHandlers): () => void;
}

/** Reads a call out of push data; null when it is not one. */
export function incomingCallFrom(
  data: Record<string, unknown> | null,
): IncomingCall | null {
  if (data?.kind !== 'CALL' || typeof data.callId !== 'string') return null;
  return {
    id: data.callId,
    mediaType: data.mediaType === 'VIDEO' ? 'VIDEO' : 'VOICE',
    callerName:
      typeof data.callerName === 'string' && data.callerName
        ? data.callerName
        : 'Incoming call',
  };
}
