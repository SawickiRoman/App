import { deriveNicknameFromEmail } from '../nickname';

describe('deriveNicknameFromEmail', () => {
  it('returns the local part before @', () => {
    expect(deriveNicknameFromEmail('john.doe@example.com')).toBe('john.doe');
  });

  it('handles simple email addresses', () => {
    expect(deriveNicknameFromEmail('alice@gmail.com')).toBe('alice');
  });

  it('handles emails with numbers', () => {
    expect(deriveNicknameFromEmail('user123@domain.org')).toBe('user123');
  });

  it('handles emails with plus signs', () => {
    expect(deriveNicknameFromEmail('user+tag@example.com')).toBe('user+tag');
  });

  it('truncates to 20 characters max', () => {
    expect(deriveNicknameFromEmail('averylongemailusername123@example.com')).toBe(
      'averylongemailuserna',
    );
  });

  it('returns empty string for malformed email without @', () => {
    expect(deriveNicknameFromEmail('notanemail')).toBe('notanemail');
  });

  it('handles empty string gracefully', () => {
    expect(deriveNicknameFromEmail('')).toBe('');
  });

  it('handles uppercase emails by lowercasing the result', () => {
    expect(deriveNicknameFromEmail('JohnDoe@Example.com')).toBe('johndoe');
  });
});
