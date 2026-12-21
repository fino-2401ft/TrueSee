import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  StyleSheet,
  View,
  type ImageLoadEvent,
} from 'react-native';
import { useEventListener } from 'expo';
import { VideoView, useVideoPlayer, type VideoPlayer } from 'expo-video';
import { STORY_IMAGE_MS, type StoryMediaType } from '../domain/story';

interface StoryMediaProps {
  mediaType: StoryMediaType;
  uri: string;
  paused?: boolean;
  muted?: boolean;
  /** Goes from 0 to 1 while the story plays. Without it, the media loops. */
  progress?: Animated.Value;
  onReady?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

/** Wider pictures would lose too much when cropped to a tall screen. */
const CROP_MAX_RATIO = 0.8;

/** Width by height of a loaded photo; the browser reports it on the target. */
function ratioOf(event: ImageLoadEvent['nativeEvent']): number {
  const loaded = event as {
    source?: { width: number; height: number };
    target?: { naturalWidth: number; naturalHeight: number };
  };
  if (loaded.source) return loaded.source.width / loaded.source.height;
  if (loaded.target) {
    return loaded.target.naturalWidth / loaded.target.naturalHeight;
  }
  return 0;
}

function StoryPhoto({
  uri,
  paused = false,
  progress,
  onReady,
  onEnd,
  onError,
}: StoryMediaProps): React.JSX.Element {
  const [loaded, setLoaded] = useState(false);
  const [crop, setCrop] = useState(true);
  const elapsed = useRef(0);

  useEffect(() => {
    if (!progress || !loaded || paused) return;
    const startedAt = Date.now();
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: Math.max(0, STORY_IMAGE_MS - elapsed.current),
      easing: (t) => t,
      useNativeDriver: false,
    });
    animation.start((result) => {
      if (result.finished) onEnd?.();
    });
    return () => {
      animation.stop();
      elapsed.current += Date.now() - startedAt;
    };
  }, [loaded, onEnd, paused, progress]);

  return (
    <View style={StyleSheet.absoluteFill}>
      {crop ? null : (
        <Image
          source={{ uri }}
          style={styles.backdrop}
          resizeMode="cover"
          blurRadius={24}
        />
      )}
      <Image
        source={{ uri }}
        style={styles.fill}
        resizeMode={crop ? 'cover' : 'contain'}
        onLoad={(event) => {
          setCrop(ratioOf(event.nativeEvent) <= CROP_MAX_RATIO);
          setLoaded(true);
          onReady?.();
        }}
        onError={onError}
      />
    </View>
  );
}

function setPlayerMuted(player: VideoPlayer, muted: boolean): void {
  player.muted = muted;
}

function StoryVideo({
  uri,
  paused = false,
  muted = false,
  progress,
  onReady,
  onEnd,
  onError,
}: StoryMediaProps): React.JSX.Element {
  const player = useVideoPlayer(uri, (created) => {
    created.loop = !progress;
    created.muted = muted;
    created.timeUpdateEventInterval = 0.1;
  });

  useEffect(() => {
    setPlayerMuted(player, muted);
  }, [muted, player]);

  useEffect(() => {
    if (paused) player.pause();
    else player.play();
  }, [paused, player]);

  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'readyToPlay') onReady?.();
    if (status === 'error') onError?.();
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (player.duration > 0) {
      progress?.setValue(Math.min(1, currentTime / player.duration));
    }
  });
  useEventListener(player, 'playToEnd', () => {
    if (progress) onEnd?.();
  });

  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="contain"
      nativeControls={false}
      // Draws in view order, so the controls stay above the video on Android.
      surfaceType="textureView"
    />
  );
}

/** Plays one photo or video. Give it a new `key` for every story. */
export function StoryMedia(props: StoryMediaProps): React.JSX.Element {
  const { progress } = props;
  useEffect(() => {
    progress?.setValue(0);
  }, [progress]);
  return props.mediaType === 'VIDEO' ? (
    <StoryVideo {...props} />
  ) : (
    <StoryPhoto {...props} />
  );
}

const styles = StyleSheet.create({
  fill: { width: '100%', height: '100%' },
  backdrop: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
    opacity: 0.55,
  },
});
