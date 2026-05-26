#!/usr/bin/env node

'use strict';

function loadFirebaseAdmin() {
  try {
    return require('firebase-admin');
  } catch {
    return require('../functions/node_modules/firebase-admin');
  }
}

async function main() {
  const admin = loadFirebaseAdmin();

  if (!admin.apps.length) {
    admin.initializeApp();
  }

  const db = admin.firestore();
  const snapshot = await db.collectionGroup('settings').where('reminders', '!=', null).get();

  if (snapshot.empty) {
    console.log('No legacy reminder settings found.');
    return;
  }

  let batch = db.batch();
  let pendingWrites = 0;
  let removedCount = 0;

  for (const doc of snapshot.docs) {
    if (doc.id !== 'prefs') {
      continue;
    }

    batch.set(doc.ref, { reminders: admin.firestore.FieldValue.delete() }, { merge: true });
    pendingWrites += 1;
    removedCount += 1;

    if (pendingWrites === 450) {
      await batch.commit();
      batch = db.batch();
      pendingWrites = 0;
    }
  }

  if (pendingWrites > 0) {
    await batch.commit();
  }

  console.log(`Removed legacy reminder settings from ${removedCount} user settings document(s).`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
