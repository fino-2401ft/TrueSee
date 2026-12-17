import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from 'zustand';
import truseeEye from '../../assets/truesee_eye.png';
import {
  canRetryPostCheck,
  type PostCheckProblem,
} from '../application/postDeepfakeChecks';
import type { PostMedia } from '../domain/post';
import type { Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { useDeps } from './deps';
import { fakePercent, VERDICT_LABEL, verdictTone } from './verdict';

const PROBLEM_LABEL: Record<PostCheckProblem, string> = {
  noFace: 'No clear face to check',
  tooLong: 'Video is over 10 s',
  unknownLength: 'Video length unknown',
  loadFailed: 'Could not load · Retry',
  error: 'Check failed · Retry',
};

/**
 * "DF Detect" button on a post's photo or video. Once checked, the button
 * becomes a tag with the verdict and the fake score. Place it inside the
 * post's media box.
 */
export function PostDeepfakeCheck({
  media,
}: {
  media: PostMedia;
}): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { postDeepfakeChecks } = useDeps();
  const check = useStore(postDeepfakeChecks.store, (s) => s.checks[media.url]);

  if (check?.kind === 'working') {
    return (
      <View style={styles.pill} accessibilityLiveRegion="polite">
        <ActivityIndicator size="small" color={colors.brandNavyText} />
        <Text style={styles.text}>Checking…</Text>
      </View>
    );
  }

  if (check?.kind === 'result') {
    const { label, icon } = VERDICT_LABEL[check.verdict];
    const tone = verdictTone(check.verdict, colors);
    return (
      <View
        style={[styles.pill, { backgroundColor: tone.bg }]}
        accessibilityLiveRegion="polite"
      >
        <Ionicons name={icon} size={16} color={tone.fg} />
        <Text style={[styles.text, { color: tone.fg }]}>
          {label} · {fakePercent(check.score)}
        </Text>
      </View>
    );
  }

  if (check && !canRetryPostCheck(check.problem)) {
    return (
      <View style={styles.pill} accessibilityLiveRegion="polite">
        <Ionicons name="alert-circle" size={16} color={colors.slate} />
        <Text style={styles.text}>{PROBLEM_LABEL[check.problem]}</Text>
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => void postDeepfakeChecks.check(media)}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={
        check ? PROBLEM_LABEL[check.problem] : 'DF Detect: check for deepfakes'
      }
    >
      <Image source={truseeEye} style={styles.eye} resizeMode="contain" />
      <Text style={styles.text}>
        {check ? PROBLEM_LABEL[check.problem] : 'DF Detect'}
      </Text>
    </Pressable>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    pill: {
      position: 'absolute',
      left: 10,
      top: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 34,
      paddingHorizontal: 12,
      borderRadius: 17,
      backgroundColor: colors.surface,
    },
    pressed: { opacity: 0.7 },
    eye: { width: 22, height: 22 },
    text: { fontSize: 13, fontWeight: '700', color: colors.brandNavyText },
  });
