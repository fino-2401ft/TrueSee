import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';
import { AudioSession, VideoTrack } from '@livekit/react-native';

export {
  LiveKitRoom,
  isTrackReference,
  useLocalParticipant,
  useRemoteParticipants,
  useTracks,
} from '@livekit/react-native';

interface CallVideoProps {
  trackRef: ComponentProps<typeof VideoTrack>['trackRef'];
  /** The member's own camera, drawn mirrored on top of the other one. */
  mine?: boolean;
}

export function CallVideo({
  trackRef,
  mine = false,
}: CallVideoProps): React.JSX.Element {
  return (
    <VideoTrack
      trackRef={trackRef}
      style={styles.video}
      // Android draws video surfaces in zOrder, not in view order.
      zOrder={mine ? 1 : 0}
      mirror={mine}
    />
  );
}

/** Routes sound for a call; returns what undoes it. */
export function startCallAudio(): () => void {
  void AudioSession.startAudioSession();
  return () => void AudioSession.stopAudioSession();
}

const styles = StyleSheet.create({ video: { width: '100%', height: '100%' } });
