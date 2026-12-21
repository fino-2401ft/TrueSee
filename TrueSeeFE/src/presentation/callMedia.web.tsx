import type { ComponentProps } from 'react';
import {
  LiveKitRoom as WebRoom,
  RoomAudioRenderer,
  VideoTrack,
  type TrackReference,
} from '@livekit/components-react';

export {
  isTrackReference,
  useLocalParticipant,
  useRemoteParticipants,
  useTracks,
} from '@livekit/components-react';

/** The browser needs an audio element to play the other side. */
export function LiveKitRoom({
  children,
  ...props
}: ComponentProps<typeof WebRoom>): React.JSX.Element {
  return (
    <WebRoom
      {...props}
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
      }}
    >
      {children}
      <RoomAudioRenderer />
    </WebRoom>
  );
}

export function CallVideo({
  trackRef,
  mine = false,
}: {
  trackRef: TrackReference;
  mine?: boolean;
}): React.JSX.Element {
  return (
    <VideoTrack
      trackRef={trackRef}
      style={{
        width: '100%',
        height: '100%',
        // A phone's upright picture must not be cut to a wide window.
        objectFit: mine ? 'cover' : 'contain',
        transform: mine ? 'scaleX(-1)' : undefined,
      }}
    />
  );
}

/** The browser chooses the speaker itself. */
export function startCallAudio(): () => void {
  return () => undefined;
}
