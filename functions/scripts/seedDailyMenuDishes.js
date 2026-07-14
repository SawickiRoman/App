const fs = require('fs');
const path = require('path');
const admin = require('firebase-admin');

const seedPath =
  process.env.DAILY_MENU_DISHES_SEED_PATH ||
  path.resolve(__dirname, '..', '..', 'firebase', 'dailyMenuDishes.seed.json');

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS && !process.env.FIREBASE_CONFIG) {
  throw new Error(
    'Set GOOGLE_APPLICATION_CREDENTIALS to a local service-account JSON path before seeding.',
  );
}

admin.initializeApp({
  credential: admin.credential.applicationDefault(),
  projectId: process.env.FIREBASE_PROJECT_ID,
});

const db = admin.firestore();

function assertSeedDish(value, index) {
  if (!value || typeof value !== 'object') {
    throw new Error(`Seed entry ${index} must be an object.`);
  }
  const requiredStrings = ['id', 'name', 'category', 'source', 'sourceRecipeId'];
  for (const field of requiredStrings) {
    if (typeof value[field] !== 'string' || value[field].trim().length === 0) {
      throw new Error(`Seed entry ${index} is missing ${field}.`);
    }
  }
  if (!Array.isArray(value.ingredients) || value.ingredients.length === 0) {
    throw new Error(`Seed entry ${index} must include ingredients.`);
  }
  for (const ingredient of value.ingredients) {
    if (!ingredient || typeof ingredient.name !== 'string' || ingredient.name.trim().length === 0) {
      throw new Error(`Seed entry ${index} has an invalid ingredient.`);
    }
    if (
      typeof ingredient.quantityText !== 'string' ||
      ingredient.quantityText.trim().length === 0
    ) {
      throw new Error(`Seed entry ${index} has an ingredient without quantityText.`);
    }
  }
  const nutrition = value.nutritionPer100g;
  for (const field of ['calories', 'proteinGrams', 'fatGrams', 'carbsGrams']) {
    if (!nutrition || typeof nutrition[field] !== 'number' || !Number.isFinite(nutrition[field])) {
      throw new Error(`Seed entry ${index} has invalid nutritionPer100g.${field}.`);
    }
  }
}

async function seed() {
  const raw = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
  if (!Array.isArray(raw)) {
    throw new Error('Daily Menu seed must be a JSON array.');
  }

  let batch = db.batch();
  let pending = 0;
  let written = 0;

  for (const [index, dish] of raw.entries()) {
    assertSeedDish(dish, index);
    const { id, ...doc } = dish;
    batch.set(
      db.collection('dailyMenuDishes').doc(id),
      {
        ...doc,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    pending += 1;
    written += 1;

    if (pending === 450) {
      await batch.commit();
      batch = db.batch();
      pending = 0;
    }
  }

  if (pending > 0) {
    await batch.commit();
  }

  console.log(`Seeded ${written} Daily Menu dishes from ${seedPath}`);
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(admin.apps.map((app) => app.delete()));
  });
