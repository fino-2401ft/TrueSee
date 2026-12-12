import { useStore } from 'zustand';
import type { AuthState, AuthStore } from '../application/authStore';

export function useAuthStore<T>(
  store: AuthStore,
  selector: (state: AuthState) => T,
): T {
  return useStore(store, selector);
}
