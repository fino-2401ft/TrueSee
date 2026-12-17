import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { RING_GIVE_UP_MS, type CallRecord } from '../domain/call';
import { useDeps } from './deps';
import { useAuthStore } from './useAuthStore';
import { space, type } from '../theme/tokens';

function peerLabel(call: CallRecord, myId: string | null): string {
  const peer = call.callerId === myId ? call.callee : call.caller;
  return peer?.displayName?.trim() || peer?.username || 'Incoming call';
}

export function IncomingCallHost(): React.JSX.Element | null {
  const deps = useDeps();
  const router = useRouter();
  const me = useAuthStore(deps.authStore, (s) =>
    s.status === 'signedIn' ? s.user : null,
  );
  const [incoming, setIncoming] = useState<CallRecord | null>(null);
  const [busy, setBusy] = useState(false);

  // Mounted only while signed in, so the socket never outlives the account.
  useEffect(() => {
    deps.connectChatSocket();
    return () => deps.disconnectChatSocket();
  }, [deps]);

  useEffect(() => {
    return deps.subscribeChatSocket({
      onCallIncoming: (call) => {
        if (call.calleeId === me?.id) setIncoming(call);
      },
      onCallEnded: (call) => {
        setIncoming((cur) => (cur?.id === call.id ? null : cur));
      },
      onCallRejected: (call) => {
        setIncoming((cur) => (cur?.id === call.id ? null : cur));
      },
    });
  }, [deps, me?.id]);

  const incomingId = incoming?.id;
  useEffect(() => {
    if (!incomingId) return;
    Vibration.vibrate([0, 800, 1200], true);
    // The "ended" event can be lost if the connection drops while ringing.
    const timer = setTimeout(() => setIncoming(null), RING_GIVE_UP_MS);
    return () => {
      Vibration.cancel();
      clearTimeout(timer);
    };
  }, [incomingId]);

  const accept = useCallback(async () => {
    if (!incoming || busy) return;
    setBusy(true);
    const result = await deps.acceptCall(incoming.id);
    setBusy(false);
    if (result.kind !== 'ok') {
      setIncoming(null);
      Alert.alert(
        'Could not answer',
        result.kind === 'error'
          ? result.message
          : 'Check your connection and try again.',
      );
      return;
    }
    const call = result.data.call;
    const peer = peerLabel(call, me?.id ?? null);
    setIncoming(null);
    router.push({
      pathname: '/call/[id]',
      params: {
        id: call.id,
        token: result.data.token,
        url: result.data.livekitUrl,
        media: call.mediaType,
        peer: encodeURIComponent(peer),
        role: 'callee',
      },
    });
  }, [busy, deps, incoming, me?.id, router]);

  const reject = useCallback(async () => {
    if (!incoming || busy) return;
    setBusy(true);
    await deps.rejectCall(incoming.id);
    setBusy(false);
    setIncoming(null);
  }, [busy, deps, incoming]);

  if (!incoming) return null;

  return (
    <Modal transparent animationType="fade" visible>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.eyebrow}>
            {incoming.mediaType === 'VIDEO' ? 'Video call' : 'Voice call'}
          </Text>
          <Text style={styles.name}>{peerLabel(incoming, me?.id ?? null)}</Text>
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
              onPress={() => void accept()}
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
