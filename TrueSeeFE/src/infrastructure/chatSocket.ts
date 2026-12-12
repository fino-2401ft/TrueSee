import { io, type Socket } from 'socket.io-client';
import type { CallRecord } from '../domain/call';
import type { ChatMessage } from '../domain/message';

export type ChatSocketHandlers = {
  onMessageNew?: (message: ChatMessage) => void;
  onMessageSent?: (message: ChatMessage) => void;
  onReceipt?: (payload: {
    messageId: string;
    conversationId: string;
    type: 'delivered' | 'read';
    userId: string;
    at: string;
  }) => void;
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
  connect(accessToken: string): void;
  disconnect(): void;
  joinConversation(conversationId: string): void;
  leaveConversation(conversationId: string): void;
  setHandlers(handlers: ChatSocketHandlers): void;
}

export function createChatSocket(apiBaseUrl: string): ChatSocketClient {
  let socket: Socket | null = null;
  let handlers: ChatSocketHandlers = {};

  return {
    setHandlers(next) {
      handlers = { ...handlers, ...next };
    },
    connect(accessToken) {
      if (socket?.connected) return;
      socket?.disconnect();
      socket = io(`${socketBaseUrl(apiBaseUrl)}/chat`, {
        auth: { token: accessToken },
        transports: ['websocket'],
        autoConnect: true,
      });
      socket.on('message:new', (message: ChatMessage) => {
        handlers.onMessageNew?.(message);
      });
      socket.on('message:sent', (message: ChatMessage) => {
        handlers.onMessageSent?.(message);
      });
      socket.on(
        'message:receipt',
        (payload: {
          messageId: string;
          conversationId: string;
          type: 'delivered' | 'read';
          userId: string;
          at: string;
        }) => {
          handlers.onReceipt?.(payload);
        },
      );
      socket.on('call:incoming', (call: CallRecord) => {
        handlers.onCallIncoming?.(call);
      });
      socket.on('call:accepted', (call: CallRecord) => {
        handlers.onCallAccepted?.(call);
      });
      socket.on('call:rejected', (call: CallRecord) => {
        handlers.onCallRejected?.(call);
      });
      socket.on('call:ended', (call: CallRecord) => {
        handlers.onCallEnded?.(call);
      });
    },
    disconnect() {
      socket?.disconnect();
      socket = null;
    },
    joinConversation(conversationId) {
      socket?.emit('conversation:join', { conversationId });
    },
    leaveConversation(conversationId) {
      socket?.emit('conversation:leave', { conversationId });
    },
  };
}
