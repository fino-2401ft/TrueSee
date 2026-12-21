import { io, type Socket } from 'socket.io-client';
import type { CallRecord } from '../domain/call';
import type { ChatMessage } from '../domain/message';

type ReceiptPayload = {
  messageId: string;
  conversationId: string;
  type: 'delivered' | 'read';
  userId: string;
  at: string;
};

export type ChatSocketHandlers = {
  onMessageNew?: (message: ChatMessage) => void;
  onMessageSent?: (message: ChatMessage) => void;
  onReceipt?: (payload: ReceiptPayload) => void;
  /** This member read a chat, here or on their other device. */
  onConversationRead?: (payload: { conversationId: string }) => void;
  /** Connected, for the first time or again. */
  onConnect?: () => void;
  /** Connected again: events may have been missed in between. */
  onReconnect?: () => void;
  onCallIncoming?: (call: CallRecord) => void;
  onCallAccepted?: (call: CallRecord) => void;
  onCallRejected?: (call: CallRecord) => void;
  onCallEnded?: (call: CallRecord) => void;
};

function socketBaseUrl(apiBaseUrl: string): string {
  // apiBaseUrl ends with /api/v1 — socket is on same host, namespace /chat
  try {
    const u = new URL(apiBaseUrl);
    return `${u.protocol}//${u.host}`;
  } catch {
    return apiBaseUrl.replace(/\/api\/v1\/?$/, '');
  }
}

export interface ChatSocketClient {
  /** Opens the socket and keeps it open until `disconnect`. */
  connect(): void;
  disconnect(): void;
  joinConversation(conversationId: string): void;
  leaveConversation(conversationId: string): void;
  /** Every subscriber gets every event. Returns the unsubscribe function. */
  subscribe(handlers: ChatSocketHandlers): () => void;
}

const RETRY_MIN_MS = 2_000;
const RETRY_MAX_MS = 30_000;

export function createChatSocket(
  apiBaseUrl: string,
  getAccessToken: () => Promise<string | null>,
): ChatSocketClient {
  let socket: Socket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryMs = RETRY_MIN_MS;
  const subscribers = new Set<ChatSocketHandlers>();
  const joined = new Set<string>();

  function notify(call: (handlers: ChatSocketHandlers) => void): void {
    for (const handlers of [...subscribers]) call(handlers);
  }

  /** socket.io retries network errors itself, but not a refusal by the server. */
  function retryAfterRefusal(target: Socket): void {
    if (socket !== target || target.active || retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (socket === target) target.connect();
    }, retryMs);
    retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
  }

  return {
    subscribe(handlers) {
      subscribers.add(handlers);
      return () => {
        subscribers.delete(handlers);
      };
    },
    connect() {
      if (socket) return;
      const next = io(`${socketBaseUrl(apiBaseUrl)}/chat`, {
        // Called on every (re)connect: access tokens are short-lived.
        auth: (send) => {
          getAccessToken().then(
            (token) => send({ token }),
            () => send({}),
          );
        },
        transports: ['websocket'],
        forceNew: true,
      });
      socket = next;
      let connectedBefore = false;
      next.on('connect', () => {
        retryMs = RETRY_MIN_MS;
        // The server forgets room membership when a connection drops.
        for (const conversationId of joined) {
          next.emit('conversation:join', { conversationId });
        }
        notify((h) => h.onConnect?.());
        if (connectedBefore) notify((h) => h.onReconnect?.());
        connectedBefore = true;
      });
      next.on('connect_error', () => retryAfterRefusal(next));
      next.on('disconnect', () => retryAfterRefusal(next));
      next.on('message:new', (message: ChatMessage) => {
        notify((h) => h.onMessageNew?.(message));
      });
      next.on('message:sent', (message: ChatMessage) => {
        notify((h) => h.onMessageSent?.(message));
      });
      next.on('message:receipt', (payload: ReceiptPayload) => {
        notify((h) => h.onReceipt?.(payload));
      });
      next.on('conversation:read', (payload: { conversationId: string }) => {
        notify((h) => h.onConversationRead?.(payload));
      });
      next.on('call:incoming', (call: CallRecord) => {
        notify((h) => h.onCallIncoming?.(call));
      });
      next.on('call:accepted', (call: CallRecord) => {
        notify((h) => h.onCallAccepted?.(call));
      });
      next.on('call:rejected', (call: CallRecord) => {
        notify((h) => h.onCallRejected?.(call));
      });
      next.on('call:ended', (call: CallRecord) => {
        notify((h) => h.onCallEnded?.(call));
      });
    },
    disconnect() {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      retryMs = RETRY_MIN_MS;
      joined.clear();
      const current = socket;
      socket = null;
      current?.disconnect();
    },
    joinConversation(conversationId) {
      joined.add(conversationId);
      if (socket?.connected) {
        socket.emit('conversation:join', { conversationId });
      }
    },
    leaveConversation(conversationId) {
      joined.delete(conversationId);
      if (socket?.connected) {
        socket.emit('conversation:leave', { conversationId });
      }
    },
  };
}
