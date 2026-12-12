import { createStore } from 'zustand/vanilla';
import type { AuthUser } from '../domain/auth';

export type AuthStatus = 'restoring' | 'signedOut' | 'signedIn';

export interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  setSignedIn: (user: AuthUser) => void;
  setSignedOut: () => void;
  setRestoring: () => void;
  updateUser: (user: AuthUser) => void;
}

export function createAuthStore() {
  return createStore<AuthState>((set) => ({
    status: 'restoring',
    user: null,
    setSignedIn: (user) => set({ status: 'signedIn', user }),
    setSignedOut: () => set({ status: 'signedOut', user: null }),
    setRestoring: () => set({ status: 'restoring' }),
    updateUser: (user) => set({ user }),
  }));
}

export type AuthStore = ReturnType<typeof createAuthStore>;
