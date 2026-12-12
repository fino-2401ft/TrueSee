export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** At least one ASCII letter and one digit. The password is never trimmed. */
export function hasLetterAndDigit(password: string): boolean {
  return /[A-Za-z]/.test(password) && /[0-9]/.test(password);
}

export function isPasswordPolicyCompliant(password: string): boolean {
  return (
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH &&
    hasLetterAndDigit(password)
  );
}
