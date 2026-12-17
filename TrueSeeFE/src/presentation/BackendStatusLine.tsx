import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { ReachabilityState } from '../domain/connectionState';
import { type, type Palette } from '../theme/tokens';
import { useThemedStyles } from '../theme/useTheme';

interface BackendStatusLineProps {
  checkBackendStatus: () => Promise<ReachabilityState>;
}

function labelFor(state: ReachabilityState | 'checking'): string {
  switch (state) {
    case 'checking':
      return 'Server: checking…';
    case 'reachable':
      return 'Server: connected';
    case 'databaseUnavailable':
      return 'Server: unhealthy';
    case 'unreachable':
      return 'Server: unreachable';
  }
}

export function BackendStatusLine({
  checkBackendStatus,
}: BackendStatusLineProps): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const [state, setState] = useState<ReachabilityState | 'checking'>(
    'checking',
  );
  const mounted = useRef(true);

  const run = useCallback(() => {
    void checkBackendStatus().then((next) => {
      if (mounted.current) setState(next);
    });
  }, [checkBackendStatus]);

  useEffect(() => {
    mounted.current = true;
    run();
    return () => {
      mounted.current = false;
    };
  }, [run]);

  return (
    <Text
      testID="backend-status"
      style={[styles.text, state === 'reachable' ? styles.ok : styles.warn]}
    >
      {labelFor(state)}
    </Text>
  );
}

const createStyles = (colors: Palette) =>
  StyleSheet.create({
    text: {
      ...type.caption,
      textAlign: 'center',
    },
    ok: {
      color: colors.signal,
    },
    warn: {
      color: colors.muted,
    },
  });
