import { getFunctions, httpsCallable } from 'firebase/functions';
import Constants from 'expo-constants';
import app, { firestoreRegion } from './firebase';

export interface LoginAttemptDecision {
  allowed: boolean;
  failCount15m: number;
  failCount1h: number;
  verifyRequired?: boolean;
  lockedUntil?: string;
}

type LoginAttemptOutcome = 'precheck' | 'failure' | 'success';

interface LoginAttemptRequest {
  email: string;
  deviceId: string;
  outcome: LoginAttemptOutcome;
}

const functions = getFunctions(app, firestoreRegion);
const recordLoginAttemptCallable = httpsCallable<LoginAttemptRequest, LoginAttemptDecision>(
  functions,
  'recordLoginAttempt',
);
const ALLOW_LOGIN_DECISION: LoginAttemptDecision = {
  allowed: true,
  failCount15m: 0,
  failCount1h: 0,
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function getDeviceId(): string {
  const installationId = Constants.sessionId ?? Constants.installationId ?? 'unknown-device';
  return String(installationId);
}

async function recordLoginAttempt(
  email: string,
  outcome: LoginAttemptOutcome,
): Promise<LoginAttemptDecision> {
  try {
    const response = await recordLoginAttemptCallable({
      email: normalizeEmail(email),
      deviceId: getDeviceId(),
      outcome,
    });

    return response.data;
  } catch (error) {
    if (isLoginAttemptTelemetryUnavailable(error)) {
      return ALLOW_LOGIN_DECISION;
    }

    throw error;
  }
}

function isLoginAttemptTelemetryUnavailable(error: unknown): boolean {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';

  return [
    'functions/not-found',
    'functions/unavailable',
    'functions/deadline-exceeded',
    'functions/internal',
    'functions/failed-precondition',
  ].includes(code);
}

export function getLoginAttemptMessage(decision: LoginAttemptDecision): string | null {
  if (decision.lockedUntil) {
    const lockDate = new Date(decision.lockedUntil);
    const lockTime = Number.isNaN(lockDate.getTime())
      ? decision.lockedUntil
      : lockDate.toLocaleTimeString();
    return `Too many failed login attempts. Try again after ${lockTime}.`;
  }

  if (decision.verifyRequired) {
    return 'Too many failed login attempts. Check your email to verify it is you before trying again.';
  }

  return null;
}

export async function checkLoginAllowed(email: string): Promise<LoginAttemptDecision> {
  return recordLoginAttempt(email, 'precheck');
}

export async function recordLoginFailure(email: string): Promise<LoginAttemptDecision> {
  return recordLoginAttempt(email, 'failure');
}

export async function recordLoginSuccess(email: string): Promise<LoginAttemptDecision> {
  return recordLoginAttempt(email, 'success');
}
