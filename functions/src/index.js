const crypto = require('node:crypto');
const admin = require('firebase-admin');
const { HttpsError, onCall } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret, defineString } = require('firebase-functions/params');
const {
  DEFAULT_TIME_ZONE,
  carryForwardMissingWeightsForAllUsers,
} = require('./weightCarryForward');

admin.initializeApp();

const db = admin.firestore();
const owmApiKey = defineSecret('OWM_API_KEY');
const feedbackRecipientEmail = defineString('FEEDBACK_RECIPIENT_EMAIL', {
  default: 'contact@gofit.app',
});

const REGION = 'europe-west3';
const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const THIRTY_DAYS_MS = 30 * ONE_DAY_MS;
const UNVERIFIED_ACCOUNT_MAX_AGE_MS = 7 * ONE_DAY_MS;
const FEEDBACK_MAX_LENGTH = 500;
const FEEDBACK_MAIL_COLLECTION = 'mail';
const FEEDBACK_EMAIL_SUBJECT = 'GoFit feedback';

function requireAuth(request) {
  if (!request.auth?.uid) {
    throw new HttpsError('unauthenticated', 'Authentication is required.');
  }
}

function requireAppCheck(request) {
  if (!request.app) {
    throw new HttpsError('failed-precondition', 'A valid App Check token is required.');
  }
}

function hashValue(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function normalizeEmail(email) {
  if (typeof email !== 'string' || !email.includes('@')) {
    throw new HttpsError('invalid-argument', 'A valid email is required.');
  }

  return email.trim().toLowerCase();
}

function normalizeFeedbackMessage(message) {
  if (typeof message !== 'string') {
    throw new HttpsError('invalid-argument', 'Feedback message is required.');
  }

  const trimmed = message.trim();
  if (!trimmed) {
    throw new HttpsError('invalid-argument', 'Feedback message is required.');
  }
  if (trimmed.length > FEEDBACK_MAX_LENGTH) {
    throw new HttpsError(
      'invalid-argument',
      `Feedback message must be ${FEEDBACK_MAX_LENGTH} characters or fewer.`,
    );
  }

  return trimmed;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildFeedbackHtml(message) {
  return `<p>${escapeHtml(message).replace(/\r?\n/g, '<br>')}</p>`;
}

function getAttemptDecision(failures, now) {
  const failCount15m = failures.filter((failure) => now - failure.at <= FIFTEEN_MINUTES_MS).length;
  const failCount1h = failures.filter((failure) => now - failure.at <= ONE_HOUR_MS).length;
  const lockedUntil =
    failCount1h >= 10
      ? new Date(Math.max(...failures.slice(-10).map((failure) => failure.at)) + ONE_HOUR_MS)
      : null;

  return {
    allowed: !lockedUntil && failCount15m < 5,
    failCount15m,
    failCount1h,
    verifyRequired: !lockedUntil && failCount15m >= 5,
    lockedUntil: lockedUntil ? lockedUntil.toISOString() : undefined,
  };
}

exports.getWeather = onCall(
  { region: REGION, secrets: [owmApiKey], enforceAppCheck: false },
  async (request) => {
    requireAuth(request);

    const lat = Number(request.data?.lat);
    const lon = Number(request.data?.lon);

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new HttpsError('invalid-argument', 'lat and lon are required.');
    }

    const response = await fetch(
      `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${owmApiKey.value()}&units=metric`,
    );

    if (!response.ok) {
      throw new HttpsError('unavailable', 'Weather provider request failed.');
    }

    const payload = await response.json();
    const tempC = Number(payload?.main?.temp ?? 0);
    const locationName =
      typeof payload?.name === 'string' && payload.name.trim().length > 0
        ? payload.name.trim()
        : 'Current area';

    return {
      tempC,
      isHot: tempC >= 30,
      locationName,
    };
  },
);

exports.recordLoginAttempt = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAppCheck(request);

  const email = normalizeEmail(request.data?.email);
  const deviceId =
    typeof request.data?.deviceId === 'string' && request.data.deviceId.trim()
      ? request.data.deviceId.trim().slice(0, 120)
      : 'unknown-device';
  const outcome = request.data?.outcome;

  if (!['precheck', 'failure', 'success'].includes(outcome)) {
    throw new HttpsError('invalid-argument', 'A valid login attempt outcome is required.');
  }

  const now = Date.now();
  const attemptRef = db
    .collection('authAttempts')
    .doc(`${hashValue(email)}_${hashValue(deviceId)}`);
  const snapshot = await attemptRef.get();
  const current = snapshot.exists ? snapshot.data() : {};
  const currentFailures = Array.isArray(current.failures) ? current.failures : [];
  const recentFailures = currentFailures
    .map((failure) => ({ at: Number(failure.at) }))
    .filter((failure) => Number.isFinite(failure.at) && now - failure.at <= ONE_DAY_MS);

  if (outcome === 'success') {
    await attemptRef.delete();
    return { allowed: true, failCount15m: 0, failCount1h: 0 };
  }

  if (outcome === 'failure') {
    recentFailures.push({ at: now });
    await attemptRef.set(
      {
        emailHash: hashValue(email),
        deviceHash: hashValue(deviceId),
        failures: recentFailures,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        expiresAt: admin.firestore.Timestamp.fromMillis(now + ONE_DAY_MS),
      },
      { merge: true },
    );
  }

  return getAttemptDecision(recentFailures, now);
});

exports.submitFeedback = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAppCheck(request);

  const message = normalizeFeedbackMessage(request.data?.message);

  await db.collection(FEEDBACK_MAIL_COLLECTION).add({
    to: [feedbackRecipientEmail.value()],
    message: {
      subject: FEEDBACK_EMAIL_SUBJECT,
      text: message,
      html: buildFeedbackHtml(message),
    },
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    expiresAt: admin.firestore.Timestamp.fromMillis(Date.now() + THIRTY_DAYS_MS),
  });

  return { ok: true };
});

exports.recordSessionHeartbeat = onCall(
  { region: REGION, enforceAppCheck: true },
  async (request) => {
    requireAuth(request);
    requireAppCheck(request);

    const sessionId =
      typeof request.data?.sessionId === 'string' && request.data.sessionId.trim()
        ? request.data.sessionId.trim().slice(0, 160)
        : null;

    if (!sessionId) {
      throw new HttpsError('invalid-argument', 'sessionId is required.');
    }

    const deviceName =
      typeof request.data?.deviceName === 'string' && request.data.deviceName.trim()
        ? request.data.deviceName.trim().slice(0, 120)
        : 'Unknown device';

    await db
      .collection('users')
      .doc(request.auth.uid)
      .collection('sessions')
      .doc(hashValue(sessionId))
      .set(
        {
          deviceName,
          lastSeenAt: admin.firestore.FieldValue.serverTimestamp(),
          appCheckVerdict: 'present',
        },
        { merge: true },
      );

    return { ok: true };
  },
);

exports.signOutAllDevices = onCall({ region: REGION, enforceAppCheck: true }, async (request) => {
  requireAuth(request);
  requireAppCheck(request);

  await admin.auth().revokeRefreshTokens(request.auth.uid);
  await db.collection('users').doc(request.auth.uid).collection('securityEvents').add({
    type: 'SIGN_OUT_ALL_DEVICES',
    timestamp: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { ok: true };
});

exports.deleteExpiredUnverifiedAccounts = onSchedule(
  { region: REGION, schedule: 'every 24 hours' },
  async () => {
    let nextPageToken;
    const cutoff = Date.now() - UNVERIFIED_ACCOUNT_MAX_AGE_MS;

    do {
      const page = await admin.auth().listUsers(1000, nextPageToken);
      const expiredUnverifiedUsers = page.users.filter((user) => {
        if (user.emailVerified) {
          return false;
        }

        const createdAt = new Date(user.metadata.creationTime).getTime();
        return Number.isFinite(createdAt) && createdAt < cutoff;
      });

      await Promise.all(expiredUnverifiedUsers.map((user) => admin.auth().deleteUser(user.uid)));
      nextPageToken = page.pageToken;
    } while (nextPageToken);
  },
);

exports.carryForwardMissingDailyWeights = onSchedule(
  {
    region: REGION,
    schedule: '0 23 * * *',
    timeZone: DEFAULT_TIME_ZONE,
  },
  async () => {
    const result = await carryForwardMissingWeightsForAllUsers({
      db,
      firestore: admin.firestore,
      timeZone: DEFAULT_TIME_ZONE,
    });

    console.info('[carryForwardMissingDailyWeights] Completed', result);
  },
);
