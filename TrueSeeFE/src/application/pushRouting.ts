/** Screen a tapped notification leads to; null when it names none. */
export function pushHref(data: Record<string, unknown>): string | null {
  const { kind, conversationId, postId } = data;
  if (
    (kind === 'MESSAGE' || kind === 'CALL_MISSED') &&
    typeof conversationId === 'string'
  ) {
    return `/messenger/${conversationId}`;
  }
  if ((kind === 'LIKE' || kind === 'COMMENT') && typeof postId === 'string') {
    return `/posts/${postId}`;
  }
  return null;
}
