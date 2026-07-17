async function deleteQueryDocuments(db, query) {
  const snapshot = await query.get();
  if (snapshot.empty) {
    return;
  }

  const writer = db.bulkWriter();
  snapshot.docs.forEach((document) => writer.delete(document.ref));
  await writer.close();
}

async function deleteAccountData({ auth, db, uid }) {
  const userRef = db.collection('users').doc(uid);
  await db.recursiveDelete(userRef);

  await Promise.all([
    db.collection('userEntitlements').doc(uid).delete(),
    db.collection('testerAccess').doc(uid).delete(),
    deleteQueryDocuments(db, db.collection('googlePlaySubscriptions').where('uid', '==', uid)),
  ]);

  await auth.deleteUser(uid);
}

module.exports = { deleteAccountData, deleteQueryDocuments };
