import { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  View,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VideoView, useVideoPlayer } from 'expo-video';
import { videoCoverUrl } from '../domain/media';
import type { PostMedia } from '../domain/post';

function PlayingVideo({ uri }: { uri: string }): React.JSX.Element {
  const player = useVideoPlayer(uri);
  useEffect(() => {
    player.play();
  }, [player]);
  return (
    <VideoView
      player={player}
      style={[StyleSheet.absoluteFill, styles.video]}
      contentFit="contain"
      nativeControls
      // Draws in view order, so the post's tag stays above the video.
      surfaceType="textureView"
    />
  );
}

/** A post's photo, or its video: a still picture that plays when pressed. */
export function PostMediaView({
  media,
  style,
}: {
  media: PostMedia;
  style: StyleProp<ImageStyle>;
}): React.JSX.Element {
  const [playing, setPlaying] = useState(false);
  if (media.mediaType === 'IMAGE') {
    return <Image source={{ uri: media.url }} style={style} />;
  }
  return (
    <View>
      <Image
        // A video still on this phone shows its own first frame.
        source={{ uri: videoCoverUrl(media.url) ?? media.url }}
        style={style}
      />
      {playing ? (
        <PlayingVideo uri={media.url} />
      ) : (
        <Pressable
          style={styles.play}
          onPress={() => setPlaying(true)}
          accessibilityRole="button"
          accessibilityLabel="Play video"
        >
          <Ionicons
            name="play-circle"
            size={48}
            color="rgba(255,255,255,0.9)"
          />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  video: { backgroundColor: '#000' },
  play: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
