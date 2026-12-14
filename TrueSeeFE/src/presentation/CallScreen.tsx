import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AudioSession,
  LiveKitRoom,
  VideoTrack,
  isTrackReference,
  useLocalParticipant,
  useTracks,
} from '@livekit/react-native';
import { Track } from 'livekit-client';
import { useDeps } from './deps';
import { lightColors as colors, space, type } from '../theme/tokens';

function participantLabel(params: {
  peerName?: string;
  status: string;
}): string {
  if (params.status === 'ringing') return 'Ringing…';
  if (params.status === 'connecting') return 'Connecting…';
  return params.peerName || 'On call';
}

function CallRoomBody({
  isVideo,
  peerName,
  onEnd,
}: {
  isVideo: boolean;
  peerName: string;
  onEnd: () => void;
}): React.JSX.Element {
  const { height } = useWindowDimensions();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } =
    useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera, Track.Source.Microphone]);
  const remoteCameras = tracks.filter(
    (t) =>
      isTrackReference(t) &&
      t.participant.identity !== localParticipant?.identity &&
      t.source === Track.Source.Camera,
  );
  const localCamera = tracks.find(
    (t) =>
      isTrackReference(t) &&
      t.participant.identity === localParticipant?.identity &&
      t.source === Track.Source.Camera,
  );

  return (
    <View style={styles.room}>
      {isVideo ? (
        <View style={[styles.remoteStage, { minHeight: height * 0.55 }]}>
          {remoteCameras[0] && isTrackReference(remoteCameras[0]) ? (
            <VideoTrack
              trackRef={remoteCameras[0]}
              style={styles.remoteVideo}
            />
          ) : (
            <View style={styles.placeholder}>
              <Ionicons name="person" size={64} color="#9CA3AF" />
              <Text style={styles.peerName}>{peerName}</Text>
            </View>
          )}
          {localCamera && isTrackReference(localCamera) ? (
            <View style={styles.localPip}>
              <VideoTrack trackRef={localCamera} style={styles.localVideo} />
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
            void localParticipant?.setMicrophoneEnabled(!isMicrophoneEnabled);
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
              void localParticipant?.setCameraEnabled(!isCameraEnabled);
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
    token?: string;
    url?: string;
    media?: string;
    peer?: string;
    role?: string;
  }>();
  const callId = String(params.id);
  const isVideo = params.media === 'VIDEO';
  const peerName = params.peer
    ? decodeURIComponent(String(params.peer))
    : 'Peer';
  const [token] = useState(params.token ? String(params.token) : '');
  const [livekitUrl] = useState(params.url ? String(params.url) : '');
  const [phase, setPhase] = useState<'loading' | 'ringing' | 'live' | 'error'>(
    params.token && params.url ? 'live' : 'loading',
  );
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await AudioSession.startAudioSession();
      if (!token || !livekitUrl) {
        setPhase('error');
        setError('Missing LiveKit credentials for this call.');
      } else if (!cancelled) {
        setPhase(params.role === 'caller' ? 'ringing' : 'live');
      }
    })();
    return () => {
      cancelled = true;
      void AudioSession.stopAudioSession();
    };
  }, [token, livekitUrl, params.role]);

  const endCall = useCallback(async () => {
    if (ending) return;
    setEnding(true);
    await deps.endCall(callId);
    if (router.canGoBack()) router.back();
    else router.replace('/messenger');
  }, [callId, deps, ending, router]);

  const onConnected = useCallback(() => {
    setPhase('live');
    void deps.markCallConnected(callId);
  }, [callId, deps]);

  const roomOptions = useMemo(
    () => ({
      adaptiveStream: { pixelDensity: 'screen' as const },
    }),
    [],
  );

  if (phase === 'loading') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.messengerBlue} />
      </View>
    );
  }

  if (phase === 'error' || !token || !livekitUrl) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error ?? 'Call unavailable'}</Text>
        <Pressable onPress={() => router.back()} style={styles.backLink}>
          <Text style={styles.backLinkText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <Text style={styles.statusLabel}>
          {participantLabel({
            peerName,
            status: phase === 'ringing' ? 'ringing' : 'live',
          })}
        </Text>
      </View>
      <LiveKitRoom
        serverUrl={livekitUrl}
        token={token}
        connect
        audio
        video={isVideo}
        options={roomOptions}
        onConnected={onConnected}
        onDisconnected={() => {
          void endCall();
        }}
        onError={(err) => {
          const msg = err.message || 'Call media error';
          const permissionish = /permission|denied|not authorized/i.test(msg);
          setError(
            permissionish
              ? 'Camera or microphone permission was denied. Enable it in Settings and try again.'
              : msg,
          );
          setPhase('error');
        }}
      >
        <CallRoomBody
          isVideo={isVideo}
          peerName={peerName}
          onEnd={() => void endCall()}
        />
      </LiveKitRoom>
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
  remoteVideo: { width: '100%', height: '100%' },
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
  localVideo: { width: '100%', height: '100%' },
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
