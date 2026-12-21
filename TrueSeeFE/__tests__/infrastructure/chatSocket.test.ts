import { io } from 'socket.io-client';
import { createChatSocket } from '../../src/infrastructure/chatSocket';
import type { CallRecord } from '../../src/domain/call';

jest.mock('socket.io-client', () => ({ io: jest.fn() }));

type Listener = (payload?: unknown) => void;

class FakeSocket {
  connected = false;
  active = true;
  emit = jest.fn();
  connect = jest.fn();
  disconnect = jest.fn();
  private listeners = new Map<string, Listener>();

  on(event: string, listener: Listener): void {
    this.listeners.set(event, listener);
  }

  receive(event: string, payload?: unknown): void {
    this.listeners.get(event)?.(payload);
  }
}

const call = { id: 'call1' } as CallRecord;

describe('chat socket', () => {
  let fake: FakeSocket;
  const getAccessToken = jest.fn<Promise<string | null>, []>();

  beforeEach(() => {
    jest.useFakeTimers();
    fake = new FakeSocket();
    jest
      .mocked(io)
      .mockReset()
      .mockReturnValue(fake as never);
    getAccessToken.mockReset().mockResolvedValue('t1');
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function open() {
    const socket = createChatSocket('http://host:3000/api/v1', getAccessToken);
    socket.connect();
    return socket;
  }

  it('sends every event to every subscriber until it unsubscribes', () => {
    const socket = open();
    const host = jest.fn();
    const screen = jest.fn();
    socket.subscribe({ onCallEnded: host });
    const unsubscribe = socket.subscribe({ onCallEnded: screen });
    fake.receive('call:ended', call);
    unsubscribe();
    fake.receive('call:ended', call);
    expect(host).toHaveBeenCalledTimes(2);
    expect(screen).toHaveBeenCalledTimes(1);
  });

  it('tells screens to catch up after a reconnect, not at first', () => {
    const socket = open();
    const onConnect = jest.fn();
    const onReconnect = jest.fn();
    socket.subscribe({ onConnect, onReconnect });
    fake.receive('connect');
    expect(onReconnect).not.toHaveBeenCalled();
    fake.receive('disconnect');
    fake.receive('connect');
    expect(onReconnect).toHaveBeenCalledTimes(1);
    expect(onConnect).toHaveBeenCalledTimes(2);
  });

  it('passes on that a chat was read on another device', () => {
    const socket = open();
    const onConversationRead = jest.fn();
    socket.subscribe({ onConversationRead });
    fake.receive('conversation:read', { conversationId: 'c1' });
    expect(onConversationRead).toHaveBeenCalledWith({ conversationId: 'c1' });
  });

  it('asks for the current token on every connection', async () => {
    open();
    const options = jest.mocked(io).mock.calls[0]?.[1] as unknown as {
      auth: (send: (data: object) => void) => void;
    };
    const send = jest.fn();
    options.auth(send);
    await jest.advanceTimersByTimeAsync(0);
    getAccessToken.mockResolvedValue('t2');
    options.auth(send);
    await jest.advanceTimersByTimeAsync(0);
    expect(send.mock.calls).toEqual([[{ token: 't1' }], [{ token: 't2' }]]);
  });

  it('rejoins open conversations after a reconnect', () => {
    const socket = open();
    socket.joinConversation('c1');
    socket.joinConversation('c2');
    socket.leaveConversation('c2');
    fake.receive('connect');
    expect(fake.emit.mock.calls).toEqual([
      ['conversation:join', { conversationId: 'c1' }],
    ]);
  });

  it('retries after the server refuses it, but not after sign-out', () => {
    const socket = open();
    fake.active = false;
    fake.receive('connect_error');
    jest.advanceTimersByTime(2_000);
    expect(fake.connect).toHaveBeenCalledTimes(1);
    fake.receive('connect_error');
    socket.disconnect();
    jest.advanceTimersByTime(60_000);
    expect(fake.connect).toHaveBeenCalledTimes(1);
  });
});
