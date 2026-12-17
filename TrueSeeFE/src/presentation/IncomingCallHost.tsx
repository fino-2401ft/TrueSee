import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { incomingCallFrom, type IncomingCall } from '../application/pushPorts';
import { pushHref } from '../application/pushRouting';
import { RING_GIVE_UP_MS, type CallRecord } from '../domain/call';
import { useDeps } from './deps';
import { useAuthStore } from './useAuthStore';
import { space, type } from '../theme/tokens';

function fromRecord(call: CallRecord): IncomingCall {
  return {
    id: call.id,
    mediaType: call.mediaType,
    callerName:
      call.caller?.displayName?.trim() ||
      call.caller?.username ||
      'Incoming call',
  };
}

/** Incoming calls, plus what the user tapped in a notification. */
export function IncomingCallHost(): React.JSX.Element | null {
  const deps = useDeps();
  const { push } = deps;
  const router = useRouter();
  const pathname = usePathname();
  const me = useAuthStore(deps.authStore, (s) =>
    s.status === 'signedIn' ? s.user : null,
  );
  const [incoming, setIncoming] = useState<IncomingCall | null>(null);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(AppState.currentState === 'active');

  // Mounted only while signed in, so the socket never outlives the account.
  useEffect(() => {
    deps.connectChatSocket();
    return () => deps.disconnectChatSocket();
  }, [deps]);

  const clear = useCallback((callId: string) => {
    setIncoming((cur) => (cur?.id === callId ? null : cur));
  }, []);

  useEffect(() => {
    return deps.subscribeChatSocket({
      onCallIncoming: (call) => {
        if (call.calleeId === me?.id) setIncoming(fromRecord(call));
      },
      onCallEnded: (call) => clear(call.id),
      onCallRejected: (call) => clear(call.id),
    });
  }, [clear, deps, me?.id]);

  useEffect(() => {
    return push.subscribe({ onIncomingCall: setIncoming, onCallEnded: clear });
  }, [clear, push]);

  // While the app is hidden the notification rings, so this screen must not.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setVisible(state === 'active');
    });
    return () => sub.remove();
  }, []);

  const incomingId = incoming?.id;
  const answeredId = useRef<string | null>(null);
  // On a locked phone nothing of the app may show behind the call.
  const locked = useMemo(
    () => incomingId !== undefined && push.isLocked(),
    [incomingId, push],
  );
  useEffect(() => {
    if (!incomingId) return;
    // The "ended" event can be lost if the connection drops while ringing.
    const timer = setTimeout(() => setIncoming(null), RING_GIVE_UP_MS);
    return () => {
      clearTimeout(timer);
      push.cancelCallNotification(incomingId);
      // Rejected, missed or cancelled: the phone locks again.
      if (answeredId.current !== incomingId) push.showOverLockScreen(false);
    };
  }, [incomingId, push]);

  useEffect(() => {
    if (!incomingId || !visible) return;
    push.cancelCallNotification(incomingId);
    push.startRingtone();
    Vibration.vibrate([0, 800, 1200], true);
    return () => {
      push.stopRingtone();
      Vibration.cancel();
    };
  }, [incomingId, push, visible]);

  const answer = useCallback(
    async (target: IncomingCall) => {
      setBusy(true);
      const result = await deps.acceptCall(target.id);
      setBusy(false);
      if (result.kind === 'ok') answeredId.current = target.id;
      clear(target.id);
      if (result.kind !== 'ok') {
        push.showOverLockScreen(false);
        Alert.alert(
          'Could not answer',
          result.kind === 'error'
            ? result.message
            : 'Check your connection and try again.',
        );
        return;
      }
      router.push({
        pathname: '/call/[id]',
        params: {
          id: target.id,
          token: result.data.token,
          url: result.data.livekitUrl,
          media: target.mediaType,
          peer: encodeURIComponent(target.callerName),
          role: 'callee',
        },
      });
    },
    [clear, deps, push, router],
  );

  const reject = useCallback(async () => {
    if (!incoming || busy) return;
    setBusy(true);
    await deps.rejectCall(incoming.id);
    setBusy(false);
    setIncoming(null);
  }, [busy, deps, incoming]);

  // The start route redirects; going somewhere before that would be undone.
  const ready = pathname !== '/';
  useEffect(() => {
    if (!ready || !visible) return;
    const handle = (): void => {
      const action = push.takeAction();
      const call = incomingCallFrom(action);
      if (action && call) {
        push.cancelCallNotification(call.id);
        if (action.action === 'accept') void answer(call);
        else setIncoming(call);
        return;
      }
      const href = action ? pushHref(action) : null;
      if (href) {
        if (href !== pathname) router.push(href);
        return;
      }
      // Opened from the launcher while the notification rings.
      const ringing = push.ringingCall();
      if (ringing) setIncoming(ringing);
    };
    const timer = setTimeout(handle, 0);
    const unsubscribe = push.subscribe({ onAction: handle });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [answer, pathname, push, ready, router, visible]);

  if (!incoming) return null;

  return (
    <Modal transparent animationType="fade" visible>
      <View style={[styles.backdrop, locked && styles.backdropLocked]}>
        <View style={styles.card}>
          <Text style={styles.eyebrow}>
            {incoming.mediaType === 'VIDEO' ? 'Video call' : 'Voice call'}
          </Text>
          <Text style={styles.name}>{incoming.callerName}</Text>
          <View style={styles.actions}>
            <Pressable
              style={[styles.btn, styles.reject]}
              onPress={() => void reject()}
              disabled={busy}
              accessibilityLabel="Reject call"
            >
              <Ionicons name="close" size={28} color="#fff" />
            </Pressable>
            <Pressable
              style={[styles.btn, styles.accept]}
              onPress={() => void answer(incoming)}
              disabled={busy}
              accessibilityLabel="Accept call"
            >
              <Ionicons name="call" size={26} color="#fff" />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.lg,
  },
  backdropLocked: { backgroundColor: '#0F172A' },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#111827',
    borderRadius: 20,
    padding: space.lg,
    alignItems: 'center',
  },
  eyebrow: { ...type.caption, color: '#9CA3AF', marginBottom: space.xs },
  name: { ...type.headline, color: '#fff', marginBottom: space.lg },
  actions: { flexDirection: 'row', gap: space.xl },
  btn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reject: { backgroundColor: '#DC2626' },
  accept: { backgroundColor: '#16A34A' },
});
