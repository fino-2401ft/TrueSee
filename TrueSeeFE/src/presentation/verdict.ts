import type { Ionicons } from '@expo/vector-icons';
import type { DeepfakeVerdict } from '../domain/deepfake';
import type { Palette } from '../theme/tokens';

export const VERDICT_LABEL: Record<
  DeepfakeVerdict,
  { label: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  real: { label: 'Likely real', icon: 'shield-checkmark' },
  uncertain: { label: 'Uncertain', icon: 'help-circle' },
  fake: { label: 'Likely deepfake', icon: 'warning' },
};

export function verdictTone(
  verdict: DeepfakeVerdict,
  colors: Palette,
): { fg: string; bg: string } {
  if (verdict === 'real') return { fg: colors.signal, bg: colors.signalSoft };
  if (verdict === 'fake') return { fg: colors.fault, bg: colors.faultSoft };
  return { fg: colors.slate, bg: colors.chip };
}

/** Says what the score measures: "5%" alone could be read as "5% real". */
export function fakePercent(score: number): string {
  return `${Math.round(score * 100)}% fake`;
}
