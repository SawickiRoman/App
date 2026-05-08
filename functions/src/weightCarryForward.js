const CARRY_FORWARD_WEIGHT_SOURCE = 'carryForward';
const DEFAULT_TIME_ZONE = 'Europe/Warsaw';
const USERS_BATCH_SIZE = 25;

function roundWeightKg(value) {
  return Math.round(Number(value) * 10) / 10;
}

function getDateKeyInTimeZone(now = new Date(), timeZone = DEFAULT_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const byType = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return `${byType.year}-${byType.month}-${byType.day}`;
}

function buildCarryForwardWeightWrite({
  todayDateKey,
  todayExists,
  previousEntry,
  serverTimestamp,
}) {
  if (todayExists) {
    return { status: 'skipped-existing' };
  }

  if (!previousEntry) {
    return { status: 'skipped-no-previous' };
  }

  const weightKg = roundWeightKg(previousEntry.data?.weightKg);
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    return { status: 'skipped-invalid-previous' };
  }

  return {
    status: 'carried-forward',
    weightDoc: {
      weightKg,
      source: CARRY_FORWARD_WEIGHT_SOURCE,
      carriedFromDate: previousEntry.date,
      createdAt: serverTimestamp,
    },
    profilePatch: {
      weightKg,
      lastWeightCarryForwardAt: todayDateKey,
      updatedAt: serverTimestamp,
    },
  };
}

async function carryForwardMissingWeightForUser({ userRef, todayDateKey, firestore }) {
  const weightsRef = userRef.collection('weights');
  const todayRef = weightsRef.doc(todayDateKey);
  const profileRef = userRef.collection('profile').doc('current');

  return userRef.firestore.runTransaction(async (transaction) => {
    const todaySnapshot = await transaction.get(todayRef);
    const previousSnapshot = await transaction.get(
      weightsRef
        .orderBy(firestore.FieldPath.documentId(), 'desc')
        .startAfter(todayDateKey)
        .limit(1),
    );
    const previousDocument = previousSnapshot.docs[0];
    const serverTimestamp = firestore.FieldValue.serverTimestamp();
    const write = buildCarryForwardWeightWrite({
      todayDateKey,
      todayExists: todaySnapshot.exists,
      previousEntry: previousDocument
        ? {
            date: previousDocument.id,
            data: previousDocument.data(),
          }
        : null,
      serverTimestamp,
    });

    if (write.status !== 'carried-forward') {
      return write.status;
    }

    transaction.set(todayRef, write.weightDoc, { merge: false });
    transaction.set(profileRef, write.profilePatch, { merge: true });
    return write.status;
  });
}

async function carryForwardMissingWeightsForAllUsers({
  db,
  firestore,
  now = new Date(),
  timeZone = DEFAULT_TIME_ZONE,
}) {
  const todayDateKey = getDateKeyInTimeZone(now, timeZone);
  const usersSnapshot = await db.collection('users').get();
  const userRefs = usersSnapshot.docs.map((documentSnapshot) => documentSnapshot.ref);
  const totals = {
    carriedForward: 0,
    skippedExisting: 0,
    skippedNoPrevious: 0,
    skippedInvalidPrevious: 0,
    failed: 0,
  };

  for (let index = 0; index < userRefs.length; index += USERS_BATCH_SIZE) {
    const batch = userRefs.slice(index, index + USERS_BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map((userRef) =>
        carryForwardMissingWeightForUser({
          userRef,
          todayDateKey,
          firestore,
        }),
      ),
    );

    results.forEach((result) => {
      if (result.status === 'rejected') {
        totals.failed += 1;
        return;
      }

      if (result.value === 'carried-forward') {
        totals.carriedForward += 1;
      } else if (result.value === 'skipped-existing') {
        totals.skippedExisting += 1;
      } else if (result.value === 'skipped-no-previous') {
        totals.skippedNoPrevious += 1;
      } else if (result.value === 'skipped-invalid-previous') {
        totals.skippedInvalidPrevious += 1;
      }
    });
  }

  return {
    todayDateKey,
    totalUsers: userRefs.length,
    ...totals,
  };
}

module.exports = {
  CARRY_FORWARD_WEIGHT_SOURCE,
  DEFAULT_TIME_ZONE,
  buildCarryForwardWeightWrite,
  carryForwardMissingWeightForUser,
  carryForwardMissingWeightsForAllUsers,
  getDateKeyInTimeZone,
};
