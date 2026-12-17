import {
  createContext,
  useContext,
  type ComponentRef,
  type RefObject,
} from 'react';
import type { View } from 'react-native';

export type AuthBlurTargetRef = RefObject<ComponentRef<typeof View> | null>;

const AuthBlurContext = createContext<AuthBlurTargetRef | null>(null);

export function AuthBlurProvider({
  targetRef,
  children,
}: {
  targetRef: AuthBlurTargetRef;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <AuthBlurContext.Provider value={targetRef}>
      {children}
    </AuthBlurContext.Provider>
  );
}

export function useAuthBlurTarget(): AuthBlurTargetRef | null {
  return useContext(AuthBlurContext);
}
