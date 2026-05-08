import { zxcvbn } from '@zxcvbn-ts/core';
import * as Crypto from 'expo-crypto';

export type PasswordPolicyReason = 'minLength' | 'lowEntropy' | 'containsEmail' | 'pwned';

export interface PasswordPolicyResult {
  isValid: boolean;
  score: number;
  reasons: PasswordPolicyReason[];
}

export interface PasswordPolicyOptions {
  checkPwnedPassword?: boolean;
  pwnedRangeLookup?: (sha1Prefix: string) => Promise<string>;
}

const MIN_PASSWORD_LENGTH = 12;
const MIN_ZXCVBN_SCORE = 3;

export function getPasswordStrengthScore(password: string, userInputs: string[] = []): number {
  if (!password) {
    return 0;
  }

  return zxcvbn(password, userInputs).score;
}

async function defaultPwnedRangeLookup(sha1Prefix: string): Promise<string> {
  let response: Response;

  try {
    response = await fetch(`https://api.pwnedpasswords.com/range/${sha1Prefix}`, {
      headers: { 'Add-Padding': 'true' },
    });
  } catch {
    return '';
  }

  return response.ok ? response.text() : '';
}

function containsEmailIdentifier(password: string, email: string): boolean {
  const localPart = email.split('@')[0]?.trim().toLowerCase();

  if (!localPart || localPart.length < 3) {
    return false;
  }

  return password.toLowerCase().includes(localPart);
}

async function isPwnedPassword(
  password: string,
  pwnedRangeLookup: (sha1Prefix: string) => Promise<string>,
): Promise<boolean> {
  const sha1 = (
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA1, password)
  ).toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);
  const range = await pwnedRangeLookup(prefix);

  return range.split(/\r?\n/).some((line) => line.split(':')[0]?.trim().toUpperCase() === suffix);
}

export async function validatePasswordPolicy(
  password: string,
  email: string,
  options: PasswordPolicyOptions = {},
): Promise<PasswordPolicyResult> {
  const reasons: PasswordPolicyReason[] = [];
  const score = getPasswordStrengthScore(password, [email]);

  if (password.length < MIN_PASSWORD_LENGTH) {
    reasons.push('minLength');
  }

  if (score < MIN_ZXCVBN_SCORE) {
    reasons.push('lowEntropy');
  }

  if (containsEmailIdentifier(password, email)) {
    reasons.push('containsEmail');
  }

  if (options.checkPwnedPassword !== false) {
    const pwned = await isPwnedPassword(
      password,
      options.pwnedRangeLookup ?? defaultPwnedRangeLookup,
    );

    if (pwned) {
      reasons.push('pwned');
    }
  }

  return {
    isValid: reasons.length === 0,
    score,
    reasons,
  };
}
