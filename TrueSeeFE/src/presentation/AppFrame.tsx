import type { ReactNode } from 'react';

/** Phones show every screen at full width, with the bar at the bottom. */
export function useSideNav(): boolean {
  return false;
}

export function AppFrame({ children }: { children: ReactNode }): ReactNode {
  return children;
}
