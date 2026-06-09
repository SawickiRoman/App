import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getProductWalkthroughStorageKey,
  useProductWalkthroughStore,
} from '../productWalkthroughStore';

describe('productWalkthroughStore', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    useProductWalkthroughStore.getState().reset();
  });

  it('loads completion per user and starts when the first target is ready', async () => {
    await useProductWalkthroughStore.getState().loadForUser('user-1');

    expect(useProductWalkthroughStore.getState().activeStep).toBeNull();

    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-add', { x: 10, y: 20, width: 56, height: 56 });

    expect(useProductWalkthroughStore.getState().activeStep).toBe(1);
  });

  it('starts when the dashboard target measured just before the initial account load completes', async () => {
    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-add', { x: 10, y: 20, width: 56, height: 56 });

    await useProductWalkthroughStore.getState().loadForUser('user-1');

    expect(useProductWalkthroughStore.getState().activeStep).toBe(1);
  });

  it('does not start for a user who completed the walkthrough', async () => {
    await AsyncStorage.setItem(getProductWalkthroughStorageKey('user-1'), 'true');

    await useProductWalkthroughStore.getState().loadForUser('user-1');
    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-add', { x: 10, y: 20, width: 56, height: 56 });

    expect(useProductWalkthroughStore.getState().activeStep).toBeNull();
    expect(useProductWalkthroughStore.getState().isComplete).toBe(true);
  });

  it('advances through steps and persists completion on finish', async () => {
    await useProductWalkthroughStore.getState().loadForUser('user-1');
    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-add', { x: 10, y: 20, width: 56, height: 56 });

    useProductWalkthroughStore.getState().advance();
    expect(useProductWalkthroughStore.getState().activeStep).toBe(2);

    useProductWalkthroughStore.getState().goToStep(5);
    await useProductWalkthroughStore.getState().finish();

    expect(useProductWalkthroughStore.getState().activeStep).toBeNull();
    expect(useProductWalkthroughStore.getState().isComplete).toBe(true);
    await expect(AsyncStorage.getItem(getProductWalkthroughStorageKey('user-1'))).resolves.toBe(
      'true',
    );
  });

  it('persists completion when skipped', async () => {
    await useProductWalkthroughStore.getState().loadForUser('user-1');

    await useProductWalkthroughStore.getState().skip();

    expect(useProductWalkthroughStore.getState().activeStep).toBeNull();
    await expect(AsyncStorage.getItem(getProductWalkthroughStorageKey('user-1'))).resolves.toBe(
      'true',
    );
  });

  it('clears transient state and loads the next account', async () => {
    await useProductWalkthroughStore.getState().loadForUser('user-1');
    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-add', { x: 10, y: 20, width: 56, height: 56 });

    await useProductWalkthroughStore.getState().loadForUser('user-2');

    expect(useProductWalkthroughStore.getState()).toMatchObject({
      userId: 'user-2',
      activeStep: null,
      targets: {},
      isComplete: false,
    });
  });
});
