import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { darkColors, lightColors, type Palette } from './tokens';

/** True while the system is in dark mode. */
export function useIsDarkMode(): boolean {
  return useColorScheme() === 'dark';
}

/** The palette for the current system appearance. */
export function useColors(): Palette {
  return useIsDarkMode() ? darkColors : lightColors;
}

/**
 * Builds a StyleSheet from the current palette, rebuilt only when the
 * appearance changes. `factory` must be defined outside the component.
 */
export function useThemedStyles<T>(factory: (colors: Palette) => T): T {
  const colors = useColors();
  return useMemo(() => factory(colors), [factory, colors]);
}
