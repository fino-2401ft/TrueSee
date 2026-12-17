export function normalizeBio(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export function isValidBio(raw: string | null | undefined): boolean {
  if (raw === null || raw === undefined) return true;
  return raw.trim().length <= 160;
}
