import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { Ionicons } from '@expo/vector-icons';
import { Track } from 'livekit-client';
import {
  JOIN_GIVE_UP_MS,
  PEER_LOST_MS,
  RING_GIVE_UP_MS,
  callEndedLabel,
  type CallTokenPayload,
} from '../domain/call';
import {
  CallVideo,
  LiveKitRoom,
  isTrackReference,
  startCallAudio,
  useLocalParticipant,
  useRemoteParticipants,
  useTracks,
} from './callMedia';
import { useDeps } from './deps';
import { lightColors as colors, space, type } from '../theme/tokens';

type Phase = 'ringing' | 'connecting' | 'live' | 'ended' | 'error';

const ENDED_NOTICE_MS = 1_500;

function statusText(phase: Phase, peerName: string): string {
  if (phase === 'ringing') return 'Ringing…';
  if (phase === 'connecting') return 'Connecting…';
  return peerName;
}

function CallRoomBody({
  isVideo,
  peerName,
  onEnd,
  onPeerPresence,
}: {
  isVideo: boolean;
  peerName: string;
  onEnd: () => void;
  onPeerPresence: (present: boolean) => void;
}): React.JSX.Element {
  const { height } = useWindowDimensions();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } =
    useLocalParticipant();
  const peerPresent = useRemoteParticipants().length > 0;
  useEffect(() => {
    onPeerPresence(peerPresent);
  }, [onPeerPresence, peerPresent]);
  const tracks = useTracks([Track.Source.Camera, Track.Source.Microphone]);
  const remoteCameras = tracks.filter(
    (t) =>
      isTrackReference(t) &&
      t.participant.identity !== localParticipant?.identity &&
      t.source === Track.Source.Camera &&
      !t.publication.isMuted,
  );
  const localCamera = tracks.find(
    (t) =>
      isTrackReference(t) &&
      t.participant.identity === localParticipant?.identity &&
      t.source === Track.Source.Camera &&
      !t.publication.isMuted,
  );

  return (
    <View style={styles.room}>
      {isVideo ? (
        <View style={[styles.remoteStage, { minHeight: height * 0.55 }]}>
          {remoteCameras[0] && isTrackReference(remoteCameras[0]) ? (
            <CallVideo trackRef={remoteCameras[0]} />
          ) : (
            <View style={styles.placeholder}>
              <Ionicons name="person" size={64} color="#9CA3AF" />
              <Text style={styles.peerName}>{peerName}</Text>
            </View>
          )}
          {localCamera && isTrackReference(localCamera) ? (
            <View style={styles.localPip}>
              <CallVideo trackRef={localCamera} mine />
            </View>
          ) : null}
        </View>
      ) : (
        <View style={styles.voiceStage}>
          <View style={styles.voiceAvatar}>
            <Ionicons name="person" size={56} color="#fff" />
          </View>
          <Text style={styles.peerNameLight}>{peerName}</Text>
          <Text style={styles.voiceHint}>Voice call</Text>
        </View>
      )}

      <View style={styles.controls}>
        <Pressable
          style={styles.controlBtn}
          onPress={() => {
            localParticipant
              ?.setMicrophoneEnabled(!isMicrophoneEnabled)
              .catch(() => undefined);
          }}
          accessibilityLabel={isMicrophoneEnabled ? 'Mute' : 'Unmute'}
        >
          <Ionicons
            name={isMicrophoneEnabled ? 'mic' : 'mic-off'}
            size={26}
            color="#fff"
          />
        </Pressable>
        {isVideo ? (
          <Pressable
            style={styles.controlBtn}
            onPress={() => {
              localParticipant
                ?.setCameraEnabled(!isCameraEnabled)
                .catch(() => undefined);
            }}
            accessibilityLabel={isCameraEnabled ? 'Camera off' : 'Camera on'}
          >
            <Ionicons
              name={isCameraEnabled ? 'videocam' : 'videocam-off'}
              size={26}
              color="#fff"
            />
          </Pressable>
        ) : null}
        <Pressable
          style={[styles.controlBtn, styles.endBtn]}
          onPress={onEnd}
          accessibilityLabel="End call"
        >
          <Ionicons name="call" size={26} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

export function CallScreen(): React.JSX.Element {
  const deps = useDeps();
  const router = useRouter();
  const params = useLocalSearchParams<{
    id: string;
    media?: string;
    peer?: string;
    role?: string;
  }>();
  const callId = String(params.id);
  const isVideo = params.media === 'VIDEO';
  const peerName = params.peer
    ? decodeURIComponent(String(params.peer))
    : 'Peer';
  const role = params.role === 'caller' ? 'caller' : 'callee';
  const [room, setRoom] = useState<CallTokenPayload | null>(null);
  const [phase, setPhase] = useState<Phase>(
    role === 'caller' ? 'ringing' : 'connecting',
  );
  const [notice, setNotice] = useState('');
  const [peerPresent, setPeerPresent] = useState(false);
  const focused = useIsFocused();
  const overRef = useRef(false);
  // The browser can refuse this; the call goes on without it.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });

  /** Shows why the call is over; leaving the room stops camera and mic. */
  const showOver = useCallback((next: 'ended' | 'error', label: string) => {
    if (overRef.current) return;
    overRef.current = true;
    setNotice(label);
    setPhase(next);
  }, []);

  /** Ends the call from this side: hang up, time-out or lost connection. */
  const endCall = useCallback(
    (label = 'Call ended', next: 'ended' | 'error' = 'ended') => {
      if (overRef.current) return;
      showOver(next, label);
      void deps.endCall(callId);
    },
    [callId, deps, showOver],
  );

  useEffect(() => {
    let cancelled = false;
    void deps.joinCall(callId).then((result) => {
      if (cancelled) return;
      if (result.kind !== 'ok') {
        showOver(
          'error',
          result.kind === 'error'
            ? result.message
            : 'Could not join the call. Check your connection and try again.',
        );
        return;
      }
      setRoom(result.data);
      // On a page opened again the call can already be answered.
      if (result.data.call.status !== 'RINGING') {
        setPhase((cur) => (cur === 'ringing' ? 'connecting' : cur));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [callId, deps, showOver]);

  useEffect(() => {
    const stopAudio = startCallAudio();
    return () => {
      stopAudio();
      // Answered on a locked phone: lock the rest of the app again.
      deps.push.showOverLockScreen(false);
    };
  }, [deps]);

  useEffect(() => {
    return deps.subscribeChatSocket({
      // An answer or a refusal is lost while the socket is not connected.
      onConnect: () => {
        void deps.joinCall(callId).then((result) => {
          if (result.kind === 'ok' && result.data.call.status !== 'RINGING') {
            setPhase((cur) => (cur === 'ringing' ? 'connecting' : cur));
          }
          if (result.kind === 'error' && result.code === 'CALL_INVALID_STATE') {
            showOver('ended', callEndedLabel('ENDED', role));
          }
        });
      },
      onCallAccepted: (call) => {
        if (call.id !== callId) return;
        setPhase((cur) => (cur === 'ringing' ? 'connecting' : cur));
      },
      onCallRejected: (call) => {
        if (call.id === callId) {
          showOver('ended', callEndedLabel(call.status, role));
        }
      },
      onCallEnded: (call) => {
        if (call.id === callId) {
          showOver('ended', callEndedLabel(call.status, role));
        }
      },
    });
  }, [callId, deps, role, showOver]);

  const onPeerPresence = useCallback(
    (present: boolean) => {
      setPeerPresent(present);
      if (!present || overRef.current) return;
      setPhase('live');
      void deps.markCallConnected(callId);
    },
    [callId, deps],
  );

  // Covers lost socket events and a peer whose app was closed mid-call.
  useEffect(() => {
    const limit =
      phase === 'ringing'
        ? { ms: RING_GIVE_UP_MS, label: 'No answer' }
        : phase === 'connecting'
          ? { ms: JOIN_GIVE_UP_MS, label: 'Could not connect the call' }
          : phase === 'live' && !peerPresent
            ? { ms: PEER_LOST_MS, label: 'Call ended' }
            : null;
    if (!limit) return;
    const timer = setTimeout(() => endCall(limit.label), limit.ms);
    return () => clearTimeout(timer);
  }, [endCall, peerPresent, phase]);

  // Leaving with the back button also hangs up.
  const endOnLeave = useRef(endCall);
  useEffect(() => {
    endOnLeave.current = endCall;
  }, [endCall]);
  useEffect(() => () => endOnLeave.current(), []);

  const leave = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/messenger');
  }, [router]);

  // Only the visible screen may navigate: a new call can open on top of it.
  useEffect(() => {
    if (phase !== 'ended' || !focused) return;
    const timer = setTimeout(leave, ENDED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [focused, leave, phase]);

  const onDisconnected = useCallback(() => endCall(), [endCall]);
  const onError = useCallback(
    (err: Error) => {
      const denied = /permission|denied|not ?allowed|not authorized/i.test(
        `${err.name} ${err.message}`,
      );
      endCall(
        denied
          ? 'Camera or microphone permission was denied. Enable it in Settings and try again.'
          : err.name === 'NotFoundError'
            ? 'No microphone or camera was found.'
            : 'Could not connect the call. Check your connection and try again.',
        'error',
      );
    },
    [endCall],
  );

  const roomOptions = useMemo(
    () => ({
      adaptiveStream: { pixelDensity: 'screen' as const },
    }),
    [],
  );

  if (phase === 'ended') {
    return (
      <View style={styles.center}>
        <Text style={styles.peerName}>{peerName}</Text>
        <Text style={styles.voiceHint}>{notice}</Text>
      </View>
    );
  }

  if (phase === 'error') {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{notice || 'Call unavailable'}</Text>
        <Pressable onPress={leave} style={styles.backLink}>
          <Text style={styles.backLinkText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Text style={styles.statusLabel}>{statusText(phase, peerName)}</Text>
      </View>
      {room ? (
        <LiveKitRoom
          serverUrl={room.livekitUrl}
          token={room.token}
          connect
          audio
          video={isVideo}
          options={roomOptions}
          onDisconnected={onDisconnected}
          onError={onError}
        >
          <CallRoomBody
            isVideo={isVideo}
            peerName={peerName}
            onEnd={() => endCall()}
            onPeerPresence={onPeerPresence}
          />
        </LiveKitRoom>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B1220' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B1220',
    padding: space.lg,
  },
  topBar: {
    paddingTop: 54,
    paddingHorizontal: space.md,
    paddingBottom: space.sm,
  },
  statusLabel: {
    ...type.body,
    color: '#E5E7EB',
    textAlign: 'center',
  },
  room: { flex: 1, justifyContent: 'space-between' },
  remoteStage: {
    flex: 1,
    marginHorizontal: space.md,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  localPip: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 110,
    height: 160,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#fff',
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  peerName: { ...type.headline, color: '#E5E7EB' },
  peerNameLight: { ...type.headline, color: '#fff', marginTop: space.md },
  voiceStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceAvatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.messengerBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceHint: { ...type.caption, color: '#9CA3AF', marginTop: space.sm },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: space.lg,
    paddingVertical: space.xl,
    paddingBottom: 40,
  },
  controlBtn: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  endBtn: {
    backgroundColor: '#DC2626',
    transform: [{ rotate: '135deg' }],
  },
  errorText: { ...type.body, color: colors.fault, textAlign: 'center' },
  backLink: { marginTop: space.md },
  backLinkText: { ...type.body, color: colors.messengerBlue },
});
