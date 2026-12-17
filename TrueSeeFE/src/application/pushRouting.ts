/** Route notification taps: message → conversation; social → post detail. */
export function routePushPayload(
  push: (href: string) => void,
  data: Record<string, unknown>,
): void {
  const kind = typeof data.kind === 'string' ? data.kind : '';
  if (kind === 'MESSAGE' && typeof data.conversationId === 'string') {
    push(`/messenger/${data.conversationId}`);
    return;
  }
  if (
    (kind === 'LIKE' || kind === 'COMMENT') &&
    typeof data.postId === 'string'
  ) {
    push(`/posts/${data.postId}`);
  }
}
