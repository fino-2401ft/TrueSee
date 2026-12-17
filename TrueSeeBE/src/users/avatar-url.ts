/**
 * Allowlist Cloudinary HTTPS URLs under truesee/avatars/{userId}.
 * Accepts either folder path or public_id style in the delivery URL.
 */
export function assertAllowedAvatarUrl(
  userId: string,
  url: string,
  cloudName: string,
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  if (parsed.hostname !== 'res.cloudinary.com') return false;

  const prefix = `/${cloudName}/image/upload/`;
  if (!parsed.pathname.startsWith(prefix)) return false;

  const afterUpload = parsed.pathname.slice(prefix.length);
  // Strip optional transformation segments (v123 / w_100,...) until folder or public_id.
  const marker = `truesee/avatars/${userId}`;
  return afterUpload.includes(marker);
}
