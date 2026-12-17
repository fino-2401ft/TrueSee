export function normalizeDisplayName(raw: string): string {
  return raw.trim();
}

export function isValidDisplayName(raw: string): boolean {
  const value = normalizeDisplayName(raw);
  return value.length >= 1 && value.length <= 50;
}
