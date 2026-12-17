export interface FirebaseServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

/**
 * Reads the service account key file of a Firebase project, given as its JSON
 * text or as that text in base64 (handy for a one-line `.env` value).
 * Returns null when the value is something else.
 */
export function parseServiceAccount(
  value: string,
): FirebaseServiceAccount | null {
  const text = value.trim().startsWith('{')
    ? value
    : Buffer.from(value, 'base64').toString('utf8');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof json !== 'object' || json === null) return null;
  const { project_id, client_email, private_key } = json as Record<
    string,
    unknown
  >;
  if (
    typeof project_id !== 'string' ||
    typeof client_email !== 'string' ||
    typeof private_key !== 'string' ||
    !private_key.includes('PRIVATE KEY')
  ) {
    return null;
  }
  return {
    projectId: project_id,
    clientEmail: client_email,
    privateKey: private_key,
  };
}
