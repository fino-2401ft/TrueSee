import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type {
  DeepfakeOutcome,
  DeepfakeProgress,
  DeepfakeResult,
} from '../application/deepfakeDetection';
import type { MediaPickResult, PickedMedia } from '../application/mediaPorts';
import type { DeepfakeVerdict } from '../domain/deepfake';
import type { AuthUser } from '../domain/auth';
import { radius, space, type, type Palette } from '../theme/tokens';
import { useColors, useThemedStyles } from '../theme/useTheme';
import { AuthBrandMark } from './AuthBrandMark';
import { AvatarCircle } from './AvatarCircle';
import { BottomNav } from './BottomNav';

interface DeepfakeScreenProps {
  user: AuthUser | null;
  pickVideo: () => Promise<MediaPickResult>;
  analyzeVideo: (
    media: PickedMedia,
    onProgress?: (progress: DeepfakeProgress) => void,
  ) => Promise<DeepfakeOutcome>;
}

type ScreenState =
  | { kind: 'idle' }
  | { kind: 'working'; media: PickedMedia; progress: DeepfakeProgress | null }
  | { kind: 'result'; media: PickedMedia; result: DeepfakeResult }
  | { kind: 'problem'; title: string; message: string };

const VERDICT_COPY: Record<
  DeepfakeVerdict,
  { label: string; icon: keyof typeof Ionicons.glyphMap; summary: string }
> = {
  real: {
    label: 'Likely real',
    icon: 'shield-checkmark',
    summary: 'No sign of face manipulation was found in this clip.',
  },
  uncertain: {
    label: 'Uncertain',
    icon: 'help-circle',
    summary:
      'The model could not decide. Treat this clip with care and check its source.',
  },
  fake: {
    label: 'Likely deepfake',
    icon: 'warning',
    summary: 'The faces in this clip show signs of manipulation.',
  },
};

function problemFor(outcome: Exclude<DeepfakeOutcome, { kind: 'result' }>): {
  title: string;
  message: string;
} {
  switch (outcome.kind) {
    case 'tooLong':
      return {
        title: 'Video is too long',
        message: `This clip is ${outcome.durationSeconds.toFixed(1)} s. Pick one of ${outcome.maxSeconds} seconds or less.`,
      };
    case 'unknownLength':
      return {
        title: 'Could not read the video',
        message: 'Its length is unknown. Try another clip saved on this phone.',
      };
    case 'noFace':
      return {
        title: 'No clear face found',
        message: `A face was found in ${outcome.facesFound} of ${outcome.framesSampled} frames. Pick a clip where one face is visible and well lit.`,
      };
    case 'error':
      return { title: 'Check failed', message: outcome.message };
  }
}

function progressLabel(progress: DeepfakeProgress | null): string {
  if (!progress) return 'Opening the video…';
  if (progress.stage === 'frames') {
    return `Finding faces · frame ${Math.min(progress.done + 1, progress.total)} of ${progress.total}`;
  }
  return 'Running the on-device model…';
}

function progressRatio(progress: DeepfakeProgress | null): number {
  if (!progress || progress.total === 0) return 0.04;
  // Frames take most of the time; scoring is the last 15%.
  if (progress.stage === 'frames') {
    return 0.04 + 0.81 * (progress.done / progress.total);
  }
  return progress.done === progress.total ? 1 : 0.9;
}

export function DeepfakeScreen({
  user,
  pickVideo,
  analyzeVideo,
}: DeepfakeScreenProps): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const [state, setState] = useState<ScreenState>({ kind: 'idle' });
  const run = useRef(0);

  const verdictTone = (verdict: DeepfakeVerdict) =>
    verdict === 'real'
      ? { fg: colors.signal, bg: colors.signalSoft }
      : verdict === 'fake'
        ? { fg: colors.fault, bg: colors.faultSoft }
        : { fg: colors.slate, bg: colors.chip };

  const importVideo = useCallback(async () => {
    const picked = await pickVideo();
    if (picked.kind === 'cancelled') return;
    if (picked.kind === 'denied') {
      setState({
        kind: 'problem',
        title: 'Photos access is off',
        message:
          'Allow TrueSee to read your videos in Settings, then try again.',
      });
      return;
    }
    const media = picked.media;
    const id = ++run.current;
    setState({ kind: 'working', media, progress: null });
    const outcome = await analyzeVideo(media, (progress) => {
      if (run.current === id) {
        setState({ kind: 'working', media, progress });
      }
    });
    if (run.current !== id) return;
    if (outcome.kind === 'result') {
      setState({ kind: 'result', media, result: outcome.result });
    } else {
      setState({ kind: 'problem', ...problemFor(outcome) });
    }
  }, [analyzeVideo, pickVideo]);

  const busy = state.kind === 'working';

  return (
    <View style={styles.screen}>
      <View style={styles.topBar}>
        <AuthBrandMark size="header" />
        <AvatarCircle
          url={user?.avatarUrl}
          label={user?.displayName ?? user?.username ?? 'You'}
          size={34}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Deepfake check</Text>
        <View style={styles.badgeRow}>
          <View style={styles.badge}>
            <Ionicons
              name="phone-portrait-outline"
              size={12}
              color={colors.brandDeep}
            />
            <Text style={styles.badgeText}>On device</Text>
          </View>
          <View style={styles.badge}>
            <Ionicons name="time-outline" size={12} color={colors.brandDeep} />
            <Text style={styles.badgeText}>Video up to 10 s</Text>
          </View>
        </View>

        {state.kind === 'idle' ? (
          <View style={styles.card}>
            <View style={styles.heroIcon}>
              <Ionicons name="scan" size={34} color={colors.brandDeep} />
            </View>
            <Text style={styles.cardTitle}>Check a video</Text>
            <Text style={styles.cardBody}>
              Pick a short clip with a clear face. TrueSee looks at the faces in
              16 frames and tells you if they look manipulated. The video stays
              on this phone.
            </Text>
          </View>
        ) : null}

        {state.kind === 'working' ? (
          <View style={styles.card}>
            <ActivityIndicator color={colors.brandDeep} size="large" />
            <Text style={styles.cardTitle}>Analysing video</Text>
            <Text style={styles.cardBody}>{progressLabel(state.progress)}</Text>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${Math.round(progressRatio(state.progress) * 100)}%`,
                  },
                ]}
              />
            </View>
            {state.media.fileName ? (
              <Text style={styles.fileName} numberOfLines={1}>
                {state.media.fileName}
              </Text>
            ) : null}
          </View>
        ) : null}

        {state.kind === 'result' ? (
          <ResultCard
            result={state.result}
            media={state.media}
            tone={verdictTone(state.result.verdict)}
          />
        ) : null}

        {state.kind === 'problem' ? (
          <View style={styles.card}>
            <View
              style={[styles.heroIcon, { backgroundColor: colors.faultSoft }]}
            >
              <Ionicons name="alert-circle" size={34} color={colors.fault} />
            </View>
            <Text style={styles.cardTitle}>{state.title}</Text>
            <Text style={styles.cardBody}>{state.message}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => {
            void importVideo();
          }}
          disabled={busy}
          style={({ pressed }) => [
            styles.primaryBtn,
            (pressed || busy) && styles.primaryBtnPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Import video"
        >
          <Ionicons name="videocam" size={20} color={colors.white} />
          <Text style={styles.primaryBtnText}>
            {state.kind === 'idle' ? 'Import video' : 'Check another video'}
          </Text>
        </Pressable>

        <View style={styles.howCard}>
          <Text style={styles.sectionTitle}>HOW IT WORKS</Text>
          <HowRow
            icon="film-outline"
            text="16 frames are taken evenly across the clip."
          />
          <HowRow
            icon="person-circle-outline"
            text="The largest face in each frame is found and cropped."
          />
          <HowRow
            icon="hardware-chip-outline"
            text="A model trained on face-swap and AI-generated faces scores each face; the scores are averaged."
          />
        </View>

        <Text style={styles.disclaimer}>
          This is a research signal, not proof. It can be wrong, does not check
          voices or AI-generated scenes without faces, and must not be used to
          accuse a person.
        </Text>
      </ScrollView>

      <BottomNav active="deepfake" />
    </View>
  );
}

function HowRow({
  icon,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}): React.JSX.Element {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.howRow}>
      <Ionicons name={icon} size={18} color={colors.slate} />
      <Text style={styles.howText}>{text}</Text>
    </View>
  );
}

function ResultCard({
  result,
  media,
  tone,
}: {
  result: DeepfakeResult;
  media: PickedMedia;
  tone: { fg: string; bg: string };
}): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const copy = VERDICT_COPY[result.verdict];
  const percent = Math.round(result.score * 100);
  const lowPct = result.thresholds.low * 100;
  const highPct = result.thresholds.high * 100;

  return (
    <View style={styles.card}>
      {result.previewUri ? (
        <Image
          source={{ uri: result.previewUri }}
          style={styles.preview}
          resizeMode="cover"
        />
      ) : null}
      <View style={[styles.verdictPill, { backgroundColor: tone.bg }]}>
        <Ionicons name={copy.icon} size={20} color={tone.fg} />
        <Text style={[styles.verdictText, { color: tone.fg }]}>
          {copy.label}
        </Text>
      </View>
      <Text style={styles.cardBody}>{copy.summary}</Text>

      <View style={styles.meter}>
        <View style={styles.meterHeader}>
          <Text style={styles.meterLabel}>Fake score</Text>
          <Text style={[styles.meterValue, { color: tone.fg }]}>
            {percent}%
          </Text>
        </View>
        <View style={styles.meterTrack}>
          <View style={[styles.meterZone, { left: 0, width: `${lowPct}%` }]} />
          <View
            style={[
              styles.meterZoneFake,
              { left: `${highPct}%`, width: `${100 - highPct}%` },
            ]}
          />
          <View
            style={[
              styles.meterMarker,
              { left: `${Math.min(98, Math.max(0, percent))}%` },
              { backgroundColor: tone.fg },
            ]}
          />
        </View>
        <View style={styles.meterScale}>
          <Text style={styles.meterScaleText}>Real</Text>
          <Text style={styles.meterScaleText}>Uncertain</Text>
          <Text style={styles.meterScaleText}>Fake</Text>
        </View>
      </View>

      <View style={styles.stats}>
        <Stat
          label="Faces"
          value={`${result.facesFound}/${result.framesSampled}`}
        />
        <Stat label="Length" value={`${result.durationSeconds.toFixed(1)} s`} />
        <Stat
          label="Time"
          value={`${(result.elapsedMs / 1000).toFixed(1)} s`}
        />
      </View>
      {media.fileName ? (
        <Text style={styles.fileName} numberOfLines={1}>
          {media.fileName}
        </Text>
      ) : null}
    </View>
  );
}

function Stat({
  label,
  value,
}: {
  label: string;
  value: string;
}): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.canvas, paddingTop: 48 },
    topBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: space.md,
      paddingBottom: 8,
    },
    content: {
      paddingHorizontal: space.md,
      paddingBottom: 40,
      gap: 14,
    },
    title: {
      fontSize: 28,
      fontWeight: '800',
      color: colors.ink,
      letterSpacing: -0.4,
    },
    badgeRow: { flexDirection: 'row', gap: 8, marginTop: -4 },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 12,
      backgroundColor: colors.buttonSoft,
    },
    badgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.brandNavyText,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 20,
      alignItems: 'center',
      gap: 10,
      shadowColor: colors.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 1,
    },
    heroIcon: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.buttonSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    cardTitle: { ...type.headline, color: colors.ink, textAlign: 'center' },
    cardBody: {
      ...type.body,
      fontSize: 14,
      lineHeight: 20,
      color: colors.slate,
      textAlign: 'center',
    },
    fileName: { ...type.caption, color: colors.muted, maxWidth: '100%' },
    progressTrack: {
      alignSelf: 'stretch',
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surfaceMuted,
      overflow: 'hidden',
      marginTop: 4,
    },
    progressFill: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.brandDeep,
    },
    preview: {
      alignSelf: 'stretch',
      height: 180,
      borderRadius: 14,
      backgroundColor: colors.thumbFill,
    },
    verdictPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 22,
      marginTop: 4,
    },
    verdictText: { fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
    meter: { alignSelf: 'stretch', gap: 6, marginTop: 4 },
    meterHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
    },
    meterLabel: { ...type.label, color: colors.slate },
    meterValue: { fontSize: 20, fontWeight: '800' },
    meterTrack: {
      height: 10,
      borderRadius: 5,
      backgroundColor: colors.chip,
      overflow: 'hidden',
    },
    meterZone: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      backgroundColor: colors.signalSoft,
    },
    meterZoneFake: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      backgroundColor: colors.faultSoft,
    },
    meterMarker: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 4,
      borderRadius: 2,
    },
    meterScale: { flexDirection: 'row', justifyContent: 'space-between' },
    meterScaleText: { fontSize: 11, fontWeight: '600', color: colors.muted },
    stats: {
      flexDirection: 'row',
      alignSelf: 'stretch',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderColor: colors.hairline,
      paddingTop: 12,
      marginTop: 4,
    },
    stat: { flex: 1, alignItems: 'center', gap: 2 },
    statValue: { fontSize: 16, fontWeight: '800', color: colors.ink },
    statLabel: { fontSize: 11, fontWeight: '600', color: colors.muted },
    primaryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: colors.brandDeep,
      borderRadius: radius.button,
      paddingVertical: 15,
    },
    primaryBtnPressed: { opacity: 0.7 },
    primaryBtnText: { ...type.button, color: colors.white },
    howCard: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      gap: 12,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 1,
      color: colors.ink,
    },
    howRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    howText: {
      ...type.caption,
      flex: 1,
      color: colors.slate,
    },
    disclaimer: {
      ...type.caption,
      fontSize: 12,
      lineHeight: 17,
      color: colors.muted,
      textAlign: 'center',
      paddingHorizontal: space.sm,
    },
  });
