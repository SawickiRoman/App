const MAX_LENGTH = 20;

/**
 * Derives a default nickname from the local part of an email address.
 * Result is lowercased and truncated to 20 characters.
 */
export function deriveNicknameFromEmail(email: string): string {
  if (!email) return '';
  const atIndex = email.indexOf('@');
  const local = atIndex >= 0 ? email.slice(0, atIndex) : email;
  return local.toLowerCase().slice(0, MAX_LENGTH);
}
