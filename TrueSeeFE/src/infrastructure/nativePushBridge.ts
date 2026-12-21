import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { incomingCallFrom, type PushBridge } from '../application/pushPorts';

type PushData = Record<string, string>;

declare class TrueSeePushModule extends NativeModule<{
  onAction: () => void;
  onIncomingCall: (data: PushData) => void;
  onCallEnded: (data: PushData) => void;
}> {
  setAccount(userId: string | null, apiBaseUrl: string): void;
  setActiveConversation(conversationId: string | null): void;
  takeAction(): PushData | null;
  getRingingCall(): PushData | null;
  cancelCall(callId: string): void;
  startRingtone(): void;
  stopRingtone(): void;
  showOverLockScreen(show: boolean): void;
  isLocked(): boolean;
}

/** modules/truesee-push. Android only; does nothing where it is missing. */
export function createNativePushBridge(apiBaseUrl: string): PushBridge {
  const native = requireOptionalNativeModule<TrueSeePushModule>('TrueSeePush');
  return {
    notifiesCalls: true,
    setAccount: (userId) => native?.setAccount(userId, apiBaseUrl),
    setActiveConversation: (id) => native?.setActiveConversation(id),
    takeAction: () => native?.takeAction() ?? null,
    ringingCall: () => incomingCallFrom(native?.getRingingCall() ?? null),
    cancelCallNotification: (callId) => native?.cancelCall(callId),
    startRingtone: () => native?.startRingtone(),
    stopRingtone: () => native?.stopRingtone(),
    showOverLockScreen: (show) => native?.showOverLockScreen(show),
    isLocked: () => native?.isLocked() ?? false,
    subscribe(handlers) {
      if (!native) return () => undefined;
      const subscriptions = [
        native.addListener('onAction', () => handlers.onAction?.()),
        native.addListener('onIncomingCall', (data) => {
          const call = incomingCallFrom(data);
          if (call) handlers.onIncomingCall?.(call);
        }),
        native.addListener('onCallEnded', (data) => {
          if (data.callId) handlers.onCallEnded?.(data.callId);
        }),
      ];
      return () => subscriptions.forEach((s) => s.remove());
    },
  };
}
