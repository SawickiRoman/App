import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getProductWalkthroughStorageKey,
  PRODUCT_WALKTHROUGH_STEPS,
  PRODUCT_WALKTHROUGH_STEP_TARGETS,
  useProductWalkthroughStore,
} from '../productWalkthroughStore';
import { rootNavigationRef } from '../../../navigation/navigationRef';

describe('productWalkthroughStore', () => {
  beforeEach(async () => {
    jest.restoreAllMocks();
    await AsyncStorage.clear();
    useProductWalkthroughStore.getState().reset();
  });

  it('loads completion per user and starts when the first target is ready', async () => {
    await useProductWalkthroughStore.getState().loadForUser('user-1');

    expect(useProductWalkthroughStore.getState().activeStep).toBeNull();

    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-overview', 'dashboard-owner', 1, 0, { x: 10, y: 20, width: 350, height: 420 });

    expect(useProductWalkthroughStore.getState().activeStep).toBe(1);
  });

  it('starts when the dashboard target measured just before the initial account load completes', async () => {
    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-overview', 'dashboard-owner', 1, 0, { x: 10, y: 20, width: 350, height: 420 });

    await useProductWalkthroughStore.getState().loadForUser('user-1');

    expect(useProductWalkthroughStore.getState()).toMatchObject({
      activeStep: 1,
      isPreparingStep: true,
      measurementGeneration: 1,
      targets: {},
    });

    useProductWalkthroughStore.getState().registerTarget(
      'dashboard-overview',
      'bootstrap-owner',
      1,
      0,
      { x: 10, y: 20, width: 350, height: 80 },
    );
    expect(useProductWalkthroughStore.getState().targets['dashboard-overview']).toBeUndefined();

    useProductWalkthroughStore.getState().markStepPrepared(1);
    const generation = useProductWalkthroughStore.getState().measurementGeneration;
    useProductWalkthroughStore.getState().registerTarget(
      'dashboard-overview',
      'fresh-owner',
      2,
      generation,
      { x: 10, y: 20, width: 350, height: 80 },
    );

    expect(useProductWalkthroughStore.getState().targets['dashboard-overview']).toMatchObject({
      ownerId: 'fresh-owner',
      generation,
    });
  });

  it('does not start for a user who completed the walkthrough', async () => {
    await AsyncStorage.setItem(getProductWalkthroughStorageKey('user-1'), 'true');

    await useProductWalkthroughStore.getState().loadForUser('user-1');
    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-overview', 'dashboard-owner', 1, 0, { x: 10, y: 20, width: 350, height: 420 });

    expect(useProductWalkthroughStore.getState().activeStep).toBeNull();
    expect(useProductWalkthroughStore.getState().isComplete).toBe(true);
  });

  it('replays from step one for a completed user without clearing completion', async () => {
    await AsyncStorage.setItem(getProductWalkthroughStorageKey('user-1'), 'true');
    await useProductWalkthroughStore.getState().loadForUser('user-1');

    useProductWalkthroughStore.getState().replay();

    expect(useProductWalkthroughStore.getState()).toMatchObject({
      activeStep: 1,
      isComplete: true,
      isPreparingStep: true,
    });
    await expect(AsyncStorage.getItem(getProductWalkthroughStorageKey('user-1'))).resolves.toBe(
      'true',
    );
  });

  it('clears stale targets and navigates to Dashboard when replaying', async () => {
    jest.spyOn(rootNavigationRef, 'isReady').mockReturnValue(true);
    const navigate = jest.spyOn(rootNavigationRef, 'navigate').mockImplementation(jest.fn());
    await useProductWalkthroughStore.getState().loadForUser('user-1');
    useProductWalkthroughStore.setState({
      targets: {
        'tab-stats': {
          ownerId: 'stale-owner',
          ownerEpoch: 1,
          generation: 0,
          layout: { x: 10, y: 20, width: 30, height: 40 },
        },
      },
    });

    useProductWalkthroughStore.getState().replay();

    expect(useProductWalkthroughStore.getState().targets).toEqual({});
    expect(navigate).toHaveBeenCalledWith('App', { screen: 'Dashboard' });
  });

  it('ignores replay before an authenticated user has loaded', () => {
    useProductWalkthroughStore.getState().replay();

    expect(useProductWalkthroughStore.getState()).toMatchObject({
      activeStep: null,
      hasLoaded: false,
      userId: null,
    });
  });

  it('advances through steps and persists completion on finish', async () => {
    await useProductWalkthroughStore.getState().loadForUser('user-1');
    useProductWalkthroughStore
      .getState()
      .registerTarget('dashboard-overview', 'dashboard-owner', 1, 0, { x: 10, y: 20, width: 350, height: 420 });

    useProductWalkthroughStore.getState().advance();
    expect(useProductWalkthroughStore.getState().activeStep).toBe(2);

    useProductWalkthroughStore.getState().goToStep(9);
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
      .registerTarget('dashboard-overview', 'dashboard-owner', 1, 0, { x: 10, y: 20, width: 350, height: 420 });

    await useProductWalkthroughStore.getState().loadForUser('user-2');

    expect(useProductWalkthroughStore.getState()).toMatchObject({
      userId: 'user-2',
      activeStep: null,
      targets: {},
      isComplete: false,
    });
  });

  it('maps all nine steps to the redesigned targets', () => {
    expect(PRODUCT_WALKTHROUGH_STEP_TARGETS).toEqual({
      1: 'dashboard-overview',
      2: 'tab-stats',
      3: 'tab-add',
      4: 'add-methods',
      5: 'add-method-speech',
      6: 'tab-daily-menu',
      7: 'more-goals',
      8: 'more-reminders',
      9: 'more-premade',
    });
  });

  it('invalidates stale measurements while advancing', () => {
    useProductWalkthroughStore.setState({
      activeStep: 1,
      measurementGeneration: 4,
      targets: {
        'tab-stats': {
          ownerId: 'old-tab',
          ownerEpoch: 1,
          generation: 4,
          layout: { x: 80, y: 760, width: 52, height: 52 },
        },
      },
    });

    useProductWalkthroughStore.getState().advance();

    expect(useProductWalkthroughStore.getState().activeStep).toBe(2);
    expect(useProductWalkthroughStore.getState().measurementGeneration).toBe(5);
    expect(useProductWalkthroughStore.getState().targets['tab-stats']).toBeUndefined();
  });

  it('ignores stale registrations and owner-mismatched cleanup', () => {
    useProductWalkthroughStore.setState({ activeStep: 2, measurementGeneration: 3 });

    const state = useProductWalkthroughStore.getState();
    state.registerTarget('tab-stats', 'old-owner', 1, 2, { x: 1, y: 2, width: 3, height: 4 });
    expect(useProductWalkthroughStore.getState().targets['tab-stats']).toBeUndefined();

    state.markStepPrepared(2);
    const generation = useProductWalkthroughStore.getState().measurementGeneration;
    state.registerTarget('tab-stats', 'new-owner', 2, generation, { x: 5, y: 6, width: 7, height: 8 });
    state.clearTarget('tab-stats', 'old-owner');

    expect(useProductWalkthroughStore.getState().targets['tab-stats']).toMatchObject({
      ownerId: 'new-owner',
      ownerEpoch: 2,
      generation,
    });
  });

  it('rejects a late registration from an older owner epoch in the current generation', () => {
    useProductWalkthroughStore.setState({
      activeStep: 2,
      measurementGeneration: 4,
      isPreparingStep: false,
    });

    const state = useProductWalkthroughStore.getState();
    state.registerTarget('tab-stats', 'new-owner', 20, 4, { x: 50, y: 60, width: 70, height: 80 });
    state.clearTarget('tab-stats', 'new-owner');
    state.registerTarget('tab-stats', 'old-owner', 10, 4, { x: 1, y: 2, width: 3, height: 4 });

    expect(useProductWalkthroughStore.getState().targets['tab-stats']).toBeUndefined();
  });

  it('defines exact nested destinations and More preparation in the step config', () => {
    expect(PRODUCT_WALKTHROUGH_STEPS[3].destination).toEqual({
      screen: 'Add',
      params: { screen: 'AddMealModal' },
    });
    expect(PRODUCT_WALKTHROUGH_STEPS[7].destination).toEqual({
      screen: 'More',
      params: { screen: 'MoreHome' },
    });
    expect(PRODUCT_WALKTHROUGH_STEPS[8].requiresPreparation).toBe(true);
    expect(PRODUCT_WALKTHROUGH_STEPS[1].requiresPreparation).toBe(true);
    expect(PRODUCT_WALKTHROUGH_STEPS[4].requiresPreparation).toBe(true);
    expect(PRODUCT_WALKTHROUGH_STEPS[5].requiresPreparation).toBe(true);
    expect(PRODUCT_WALKTHROUGH_STEPS[2].requiresPreparation).toBe(true);
    expect(PRODUCT_WALKTHROUGH_STEPS[3].requiresPreparation).toBe(true);
    expect(PRODUCT_WALKTHROUGH_STEPS[6].requiresPreparation).toBe(true);
  });

  it('navigates content steps to the exact nested destination', () => {
    jest.spyOn(rootNavigationRef, 'isReady').mockReturnValue(true);
    const navigate = jest.spyOn(rootNavigationRef, 'navigate').mockImplementation(jest.fn());

    useProductWalkthroughStore.getState().goToStep(4);

    expect(navigate).toHaveBeenCalledWith('App', {
      screen: 'Add',
      params: { screen: 'AddMealModal' },
    });
  });

  it('explicitly navigates to Dashboard when the initial step activates', async () => {
    jest.spyOn(rootNavigationRef, 'isReady').mockReturnValue(true);
    const navigate = jest.spyOn(rootNavigationRef, 'navigate').mockImplementation(jest.fn());
    await useProductWalkthroughStore.getState().loadForUser('user-1');

    useProductWalkthroughStore.getState().registerTarget(
      'dashboard-overview',
      'dashboard-owner',
      1,
      0,
      { x: 10, y: 20, width: 350, height: 80 },
    );

    expect(navigate).toHaveBeenCalledWith('App', { screen: 'Dashboard' });
  });
});
