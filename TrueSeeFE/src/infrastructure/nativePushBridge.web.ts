import type { PushBridge } from '../application/pushPorts';
import { RING_GIVE_UP_MS } from '../domain/call';

/** Two short tones every three seconds. */
function ring(): () => void {
  const audio = new AudioContext();
  const volume = audio.createGain();
  volume.gain.value = 0;
  volume.connect(audio.destination);
  for (let at = 0; at < RING_GIVE_UP_MS / 1000; at += 3) {
    for (const start of [at, at + 0.6]) {
      volume.gain.setValueAtTime(0.12, audio.currentTime + start);
      volume.gain.setValueAtTime(0, audio.currentTime + start + 0.4);
    }
  }
  for (const frequency of [440, 554]) {
    const tone = audio.createOscillator();
    tone.frequency.value = frequency;
    tone.connect(volume);
    tone.start();
  }
  return () => void audio.close();
}

/**
 * The browser gets no pushes. A call rings through the open page, also in a
 * hidden tab; browsers keep a page silent until the member has clicked in it.
 */
export function createNativePushBridge(): PushBridge {
  let stop: (() => void) | null = null;
  const nothing = (): void => undefined;

  function stopRingtone(): void {
    stop?.();
    stop = null;
  }

  return {
    notifiesCalls: false,
    startRingtone() {
      stopRingtone();
      const title = document.title;
      const stopTones = ring();
      document.title = 'Incoming call';
      stop = () => {
        stopTones();
        document.title = title;
      };
    },
    stopRingtone,
    takeAction: () => null,
    ringingCall: () => null,
    isLocked: () => false,
    subscribe: () => nothing,
    setAccount: nothing,
    setActiveConversation: nothing,
    cancelCallNotification: nothing,
    showOverLockScreen: nothing,
  };
}
