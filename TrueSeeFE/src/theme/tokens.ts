/**
 * TrueSee "Signal Clarity" — cool optical atmosphere for a deepfake-aware messenger.
 * Auth surfaces use glass + cyan signal; elsewhere brand stays the hero.
 */
export const colors = {
  mist: '#DCE6EC',
  mistDeep: '#C5D4DE',
  frost: '#F4F8FA',
  ink: '#0B1F2A',
  slate: '#4A5F6B',
  muted: '#7A8F9A',
  line: '#B8C9D2',
  signal: '#007A6E',
  signalPressed: '#006258',
  signalSoft: '#D4EDE9',
  fault: '#B42318',
  faultSoft: '#F8E4E2',
  white: '#FFFFFF',
  /** Messenger (mockup) */
  messengerBlue: '#2F80ED',
  messengerBlueDeep: '#1B6FD6',
  messengerBubble: '#2F80ED',
  messengerThreadBg: '#F5F7FA',
  messengerSearch: '#F0F3F7',
  messengerOnline: '#31A24C',
  messengerCheck: '#2F80ED',
  messengerCheckMuted: '#A0AEC0',
  /** Auth glass world */
  authSky: '#E8F2FA',
  authSkyDeep: '#D4E6F4',
  authGlow: '#F7FBFE',
  authCyan: '#00B4D8',
  authCyanDeep: '#0077A8',
  authTeal: '#0A5F73',
  authTealPressed: '#084B5C',
  authGlass: 'rgba(255,255,255,0.22)',
  authGlassBorder: 'rgba(255,255,255,0.65)',
  authField: 'rgba(255,255,255,0.78)',
  authFieldBorder: 'rgba(255,255,255,0.55)',
  authTabTrack: 'rgba(255,255,255,0.28)',
  authParticle: 'rgba(0,180,216,0.35)',
} as const;

export const type = {
  brand: {
    fontSize: 42,
    fontWeight: '700' as const,
    letterSpacing: -1.4,
    lineHeight: 46,
  },
  brandMark: {
    fontSize: 28,
    fontWeight: '800' as const,
    letterSpacing: 1.2,
    lineHeight: 32,
  },
  brandSub: {
    fontSize: 10,
    fontWeight: '600' as const,
    letterSpacing: 2.4,
    lineHeight: 14,
  },
  headline: {
    fontSize: 22,
    fontWeight: '600' as const,
    letterSpacing: -0.4,
    lineHeight: 28,
  },
  body: {
    fontSize: 16,
    fontWeight: '400' as const,
    letterSpacing: 0.1,
    lineHeight: 22,
  },
  label: {
    fontSize: 13,
    fontWeight: '500' as const,
    letterSpacing: 0.2,
    lineHeight: 18,
  },
  caption: {
    fontSize: 13,
    fontWeight: '400' as const,
    letterSpacing: 0.1,
    lineHeight: 18,
  },
  button: {
    fontSize: 16,
    fontWeight: '700' as const,
    letterSpacing: 0.3,
    lineHeight: 22,
  },
  tab: {
    fontSize: 14,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
    lineHeight: 18,
  },
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  field: 14,
  button: 14,
  card: 28,
  tab: 14,
  social: 12,
} as const;
