import { getNextVerificationPollDelayMs } from '../verificationBackoff';

describe('getNextVerificationPollDelayMs', () => {
  it('starts at 1 second and doubles until the 30 second cap', () => {
    expect(getNextVerificationPollDelayMs(0)).toBe(1000);
    expect(getNextVerificationPollDelayMs(1000)).toBe(2000);
    expect(getNextVerificationPollDelayMs(16000)).toBe(30000);
    expect(getNextVerificationPollDelayMs(30000)).toBe(30000);
  });
});
