import type { Href, useRouter } from 'expo-router';

/** A screen opened from a link or a page reload has nothing to go back to. */
export function goBack(
  router: Pick<ReturnType<typeof useRouter>, 'canGoBack' | 'back' | 'replace'>,
  fallback: Href,
): void {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
