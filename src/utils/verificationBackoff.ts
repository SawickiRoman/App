const INITIAL_VERIFICATION_POLL_DELAY_MS = 1000;
const MAX_VERIFICATION_POLL_DELAY_MS = 30000;

export function getNextVerificationPollDelayMs(previousDelayMs: number): number {
  if (previousDelayMs <= 0) {
    return INITIAL_VERIFICATION_POLL_DELAY_MS;
  }

  return Math.min(previousDelayMs * 2, MAX_VERIFICATION_POLL_DELAY_MS);
}
