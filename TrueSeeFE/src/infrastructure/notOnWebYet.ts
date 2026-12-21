/**
 * Stands in for a part of the app that has no browser version yet. Using it
 * fails with a clear error instead of pretending to work.
 */
export function notOnWebYet<T extends object>(feature: string): T {
  return new Proxy({} as T, {
    get(_target, member) {
      return () => {
        throw new Error(
          `${feature} is not available on the web yet (${String(member)}).`,
        );
      };
    },
  });
}
