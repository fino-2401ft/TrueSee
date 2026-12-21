import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  STORY_CAPTION_MAX,
  STORY_LOCATION_MAX,
  STORY_MAX_VIDEO_SECONDS,
  type StoryDraft,
  type StoryMediaType,
} from '../domain/story';
import { lightColors as colors, type } from '../theme/tokens';
import { StoryMedia } from './StoryMedia';
import { useDeps } from './deps';
import { showNotice } from './dialogs';

export function CreateStoryScreen(): React.JSX.Element {
  const deps = useDeps();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<StoryDraft | null>(null);
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close(): void {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  }

  async function pick(mediaType: StoryMediaType): Promise<void> {
    setError(null);
    const result = await deps.stories.pick(mediaType);
    if (result.kind === 'error') setError(result.message);
    if (result.kind === 'ok' && result.data) setDraft(result.data);
  }

  async function share(): Promise<void> {
    if (!draft || sharing) return;
    setSharing(true);
    setError(null);
    const result = await deps.stories.share(draft, { caption, location });
    setSharing(false);
    if (result.kind === 'ok') {
      if (result.data.syncStatus) {
        const later = 'Your story will be shared once you are back online.';
        if (Platform.OS === 'android') {
          ToastAndroid.show(`You are offline. ${later}`, ToastAndroid.LONG);
        } else showNotice('You are offline', later);
      }
      close();
    } else if (result.kind === 'rejected') router.replace('/login');
    else if (result.kind === 'offline') {
      setError('You are offline. Check your connection and try again.');
    } else setError(result.message);
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {draft ? (
        <>
          <StoryMedia
            key={draft.clientStoryId}
            mediaType={draft.mediaType}
            uri={draft.previewUri}
            muted
            paused={sharing}
            onError={() => setError('This file cannot be shown.')}
          />
          <LinearGradient
            colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.75)']}
            style={styles.shade}
            pointerEvents="none"
          />
        </>
      ) : null}

      <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <Text style={styles.title}>Create story</Text>
          <Pressable
            style={styles.roundBtn}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close"
          >
            <Ionicons name="close" size={20} color="#fff" />
          </Pressable>
        </View>

        {draft ? (
          <View style={[styles.form, { paddingBottom: insets.bottom + 16 }]}>
            <TextInput
              style={styles.input}
              value={caption}
              onChangeText={setCaption}
              placeholder="Add a caption..."
              placeholderTextColor="rgba(255,255,255,0.7)"
              maxLength={STORY_CAPTION_MAX}
              editable={!sharing}
            />
            <View style={styles.field}>
              <Ionicons name="location-outline" size={17} color="#E5E7EB" />
              <TextInput
                style={styles.fieldInput}
                value={location}
                onChangeText={setLocation}
                placeholder="Add a location"
                placeholderTextColor="rgba(255,255,255,0.7)"
                maxLength={STORY_LOCATION_MAX}
                editable={!sharing}
              />
            </View>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.actions}>
              <Pressable
                style={styles.changeBtn}
                onPress={() => setDraft(null)}
                disabled={sharing}
                accessibilityRole="button"
              >
                <Text style={styles.btnText}>Change</Text>
              </Pressable>
              <Pressable
                style={styles.shareBtn}
                onPress={() => void share()}
                disabled={sharing}
                accessibilityRole="button"
                accessibilityLabel="Share story"
              >
                {sharing ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>Share story</Text>
                )}
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.choices}>
            <View style={styles.choiceRow}>
              <Pressable
                style={styles.choice}
                onPress={() => void pick('IMAGE')}
                accessibilityRole="button"
                accessibilityLabel="Choose a photo"
              >
                <Ionicons name="image-outline" size={34} color="#fff" />
                <Text style={styles.btnText}>Photo</Text>
              </Pressable>
              <Pressable
                style={styles.choice}
                onPress={() => void pick('VIDEO')}
                accessibilityRole="button"
                accessibilityLabel="Choose a video"
              >
                <Ionicons name="videocam-outline" size={34} color="#fff" />
                <Text style={styles.btnText}>Video</Text>
              </Pressable>
            </View>
            <Text style={styles.hint}>
              Your followers can see it for 24 hours. Videos can be up to{' '}
              {STORY_MAX_VIDEO_SECONDS} seconds.
            </Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}

const PANEL = 'rgba(38,38,38,0.78)';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B1220' },
  shade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 320 },
  overlay: { flex: 1, justifyContent: 'space-between' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  title: {
    ...type.button,
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowRadius: 4,
  },
  roundBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: PANEL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  form: { paddingHorizontal: 18, gap: 10 },
  input: {
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: PANEL,
    color: '#fff',
    fontSize: 14,
    paddingHorizontal: 16,
  },
  field: {
    minHeight: 44,
    borderRadius: 22,
    backgroundColor: PANEL,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  fieldInput: { flex: 1, color: '#fff', fontSize: 14, paddingVertical: 0 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  changeBtn: {
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 22,
    backgroundColor: PANEL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.brandDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  choices: { flex: 1, justifyContent: 'center', padding: 24, gap: 18 },
  choiceRow: { flexDirection: 'row', gap: 14 },
  choice: {
    flex: 1,
    height: 150,
    borderRadius: 20,
    backgroundColor: '#1F2937',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  hint: { ...type.caption, color: '#9CA3AF', textAlign: 'center' },
  error: { ...type.caption, color: '#FCA5A5', textAlign: 'center' },
});
