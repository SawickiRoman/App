const assert = require('node:assert/strict');
const test = require('node:test');

const { deleteAccountData } = require('../accountDeletion');

function createDependencies({ subscriptions = ['sub-1'], recursiveDeleteError, authError } = {}) {
  const events = [];

  const db = {
    collection(name) {
      return {
        doc(id) {
          const ref = { path: `${name}/${id}` };
          return {
            ...ref,
            async delete() {
              events.push(`delete:${ref.path}`);
            },
          };
        },
        where(field, operator, value) {
          return {
            async get() {
              events.push(`query:${name}:${field}:${operator}:${value}`);
              const docs = subscriptions.map((id) => ({ ref: { path: `${name}/${id}` } }));
              return { docs, empty: docs.length === 0 };
            },
          };
        },
      };
    },
    async recursiveDelete(ref) {
      events.push(`recursiveDelete:${ref.path}`);
      if (recursiveDeleteError) throw recursiveDeleteError;
    },
    bulkWriter() {
      return {
        delete(ref) {
          events.push(`bulkDelete:${ref.path}`);
        },
        async close() {
          events.push('bulkClose');
        },
      };
    },
  };

  const auth = {
    async deleteUser(uid) {
      events.push(`authDelete:${uid}`);
      if (authError) throw authError;
    },
  };

  return { auth, db, events };
}

test('deletes the complete user tree and owned backend records before Firebase Auth', async () => {
  const { auth, db, events } = createDependencies();

  await deleteAccountData({ auth, db, uid: 'user-1' });

  assert.deepEqual(events, [
    'recursiveDelete:users/user-1',
    'delete:userEntitlements/user-1',
    'delete:testerAccess/user-1',
    'query:googlePlaySubscriptions:uid:==:user-1',
    'bulkDelete:googlePlaySubscriptions/sub-1',
    'bulkClose',
    'authDelete:user-1',
  ]);
});

test('treats missing legacy subscription records as already deleted', async () => {
  const { auth, db, events } = createDependencies({ subscriptions: [] });

  await deleteAccountData({ auth, db, uid: 'user-1' });

  assert.equal(events.includes('bulkClose'), false);
  assert.equal(events.at(-1), 'authDelete:user-1');
});

test('does not delete Firebase Auth when Firestore cleanup fails', async () => {
  const firestoreError = new Error('firestore unavailable');
  const { auth, db, events } = createDependencies({ recursiveDeleteError: firestoreError });

  await assert.rejects(() => deleteAccountData({ auth, db, uid: 'user-1' }), firestoreError);

  assert.equal(events.includes('authDelete:user-1'), false);
});

test('propagates Firebase Auth deletion failure after data cleanup', async () => {
  const authError = new Error('auth unavailable');
  const { auth, db, events } = createDependencies({ authError });

  await assert.rejects(() => deleteAccountData({ auth, db, uid: 'user-1' }), authError);

  assert.equal(events.includes('recursiveDelete:users/user-1'), true);
  assert.equal(events.at(-1), 'authDelete:user-1');
});
