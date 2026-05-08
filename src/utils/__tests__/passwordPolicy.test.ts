import { getPasswordStrengthScore, validatePasswordPolicy } from '../passwordPolicy';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA1: 'SHA1' },
  digestStringAsync: jest.fn(async () => 'ABCDE1234567890FEDCBA1234567890FEDCBA1'),
}));

describe('validatePasswordPolicy', () => {
  it('exposes the zxcvbn score for real-time UI feedback', () => {
    expect(getPasswordStrengthScore('correct horse battery staple 2026')).toBeGreaterThanOrEqual(3);
  });

  it('rejects passwords shorter than 12 characters', async () => {
    const result = await validatePasswordPolicy('Short7!', 'person@example.com', {
      checkPwnedPassword: false,
    });

    expect(result.isValid).toBe(false);
    expect(result.reasons).toContain('minLength');
  });

  it('rejects passwords containing the email local part', async () => {
    const result = await validatePasswordPolicy('PersonExample2026!', 'person@example.com', {
      checkPwnedPassword: false,
    });

    expect(result.isValid).toBe(false);
    expect(result.reasons).toContain('containsEmail');
  });

  it('rejects passwords found in the haveibeenpwned k-anonymity range', async () => {
    const lookup = jest.fn(async () => '1234567890FEDCBA1234567890FEDCBA1:42\r\n');

    const result = await validatePasswordPolicy('UniqueEnough2026!', 'person@example.com', {
      pwnedRangeLookup: lookup,
    });

    expect(lookup).toHaveBeenCalledWith('ABCDE');
    expect(result.isValid).toBe(false);
    expect(result.reasons).toContain('pwned');
  });
});
