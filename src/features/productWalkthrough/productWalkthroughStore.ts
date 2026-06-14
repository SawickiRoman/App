import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { rootNavigationRef } from '../../navigation/navigationRef';

export type ProductWalkthroughStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
export type ProductWalkthroughTargetId =
  | 'dashboard-overview'
  | 'add-methods'
  | 'add-method-speech'
  | 'more-goals'
  | 'more-reminders'
  | 'more-premade'
  | 'tab-stats'
  | 'tab-add'
  | 'tab-daily-menu';

export interface ProductWalkthroughTargetLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ProductWalkthroughTargetRegistration {
  ownerId: string;
  ownerEpoch: number;
  generation: number;
  layout: ProductWalkthroughTargetLayout;
}

interface ProductWalkthroughOwnerEpoch {
  generation: number;
  ownerEpoch: number;
}

interface ProductWalkthroughStepConfig {
  targetId: ProductWalkthroughTargetId;
  spotlightPadding?: number;
  destination?: {
    screen: 'Dashboard' | 'Stats' | 'Add' | 'DailyMenu' | 'More';
    params?: { screen: 'AddMealModal' | 'MoreHome' };
  };
  requiresPreparation?: boolean;
}

export const PRODUCT_WALKTHROUGH_STEPS: Record<
  ProductWalkthroughStep,
  ProductWalkthroughStepConfig
> = {
  1: {
    targetId: 'dashboard-overview',
    destination: { screen: 'Dashboard' },
    requiresPreparation: true,
  },
  2: { targetId: 'tab-stats', destination: { screen: 'Stats' }, requiresPreparation: true },
  3: {
    targetId: 'tab-add',
    spotlightPadding: 16,
    destination: { screen: 'Add', params: { screen: 'AddMealModal' } },
    requiresPreparation: true,
  },
  4: {
    targetId: 'add-methods',
    destination: { screen: 'Add', params: { screen: 'AddMealModal' } },
    requiresPreparation: true,
  },
  5: {
    targetId: 'add-method-speech',
    destination: { screen: 'Add', params: { screen: 'AddMealModal' } },
    requiresPreparation: true,
  },
  6: {
    targetId: 'tab-daily-menu',
    destination: { screen: 'DailyMenu' },
    requiresPreparation: true,
  },
  7: {
    targetId: 'more-goals',
    destination: { screen: 'More', params: { screen: 'MoreHome' } },
    requiresPreparation: true,
  },
  8: {
    targetId: 'more-reminders',
    destination: { screen: 'More', params: { screen: 'MoreHome' } },
    requiresPreparation: true,
  },
  9: {
    targetId: 'more-premade',
    destination: { screen: 'More', params: { screen: 'MoreHome' } },
    requiresPreparation: true,
  },
};

export const PRODUCT_WALKTHROUGH_STEP_TARGETS = Object.fromEntries(
  Object.entries(PRODUCT_WALKTHROUGH_STEPS).map(([step, config]) => [step, config.targetId]),
) as Record<ProductWalkthroughStep, ProductWalkthroughTargetId>;

interface ProductWalkthroughState {
  userId: string | null;
  hasLoaded: boolean;
  isComplete: boolean;
  activeStep: ProductWalkthroughStep | null;
  measurementGeneration: number;
  isPreparingStep: boolean;
  targets: Partial<Record<ProductWalkthroughTargetId, ProductWalkthroughTargetRegistration>>;
  ownerEpochs: Partial<Record<ProductWalkthroughTargetId, ProductWalkthroughOwnerEpoch>>;
  loadForUser: (userId: string | null) => Promise<void>;
  registerTarget: (
    id: ProductWalkthroughTargetId,
    ownerId: string,
    ownerEpoch: number,
    generation: number,
    layout: ProductWalkthroughTargetLayout,
  ) => void;
  clearTarget: (id: ProductWalkthroughTargetId, ownerId: string) => void;
  markStepPrepared: (step: ProductWalkthroughStep) => void;
  advance: () => void;
  goToStep: (step: ProductWalkthroughStep) => void;
  replay: () => void;
  skip: () => Promise<void>;
  finish: () => Promise<void>;
  reset: () => void;
}

const initialState = {
  userId: null,
  hasLoaded: false,
  isComplete: false,
  activeStep: null,
  measurementGeneration: 0,
  isPreparingStep: false,
  targets: {},
  ownerEpochs: {},
} satisfies Pick<
  ProductWalkthroughState,
  | 'userId'
  | 'hasLoaded'
  | 'isComplete'
  | 'activeStep'
  | 'measurementGeneration'
  | 'isPreparingStep'
  | 'targets'
  | 'ownerEpochs'
>;

export function getProductWalkthroughStorageKey(userId: string): string {
  return `gofit:productWalkthrough:${userId}:complete`;
}

function navigateToStep(step: ProductWalkthroughStep) {
  if (!rootNavigationRef.isReady()) return;
  const destination = PRODUCT_WALKTHROUGH_STEPS[step].destination;
  if (!destination) return;

  switch (destination.screen) {
    case 'Add':
      rootNavigationRef.navigate('App', { screen: 'Add', params: { screen: 'AddMealModal' } });
      break;
    case 'More':
      rootNavigationRef.navigate('App', { screen: 'More', params: { screen: 'MoreHome' } });
      break;
    case 'Dashboard':
    case 'Stats':
    case 'DailyMenu':
      rootNavigationRef.navigate('App', { screen: destination.screen });
      break;
  }
}

export const useProductWalkthroughStore = create<ProductWalkthroughState>((set, get) => {
  const complete = async () => {
    const userId = get().userId;
    set({ activeStep: null, targets: {}, ownerEpochs: {}, isPreparingStep: false });

    if (!userId) return;

    try {
      await AsyncStorage.setItem(getProductWalkthroughStorageKey(userId), 'true');
      if (get().userId === userId) set({ isComplete: true });
    } catch {
      // Dismiss this session without claiming the completion was persisted.
    }
  };

  const activateStep = (activeStep: ProductWalkthroughStep) => {
    set((state) => ({
      activeStep,
      measurementGeneration: state.measurementGeneration + 1,
      isPreparingStep: Boolean(PRODUCT_WALKTHROUGH_STEPS[activeStep].requiresPreparation),
      targets: {},
      ownerEpochs: {},
    }));
    navigateToStep(activeStep);
  };

  return {
    ...initialState,
    loadForUser: async (userId) => {
      const targets = get().userId === null && userId ? get().targets : {};
      set({ ...initialState, userId, targets });
      if (!userId) {
        set({ hasLoaded: true });
        return;
      }

      let isComplete = false;
      try {
        isComplete =
          (await AsyncStorage.getItem(getProductWalkthroughStorageKey(userId))) === 'true';
      } catch {
        isComplete = false;
      }

      if (get().userId === userId) {
        const currentTargets = get().targets;
        const shouldStart = !isComplete && Boolean(currentTargets['dashboard-overview']);
        set((state) => ({
          hasLoaded: true,
          isComplete,
          activeStep: shouldStart ? 1 : null,
          measurementGeneration: shouldStart
            ? state.measurementGeneration + 1
            : state.measurementGeneration,
          isPreparingStep: shouldStart,
          targets: shouldStart ? {} : state.targets,
          ownerEpochs: shouldStart ? {} : state.ownerEpochs,
        }));
        if (shouldStart) navigateToStep(1);
      }
    },
    registerTarget: (id, ownerId, ownerEpoch, generation, layout) => {
      const state = get();
        const isInitialDashboard =
          id === 'dashboard-overview' && state.activeStep === null && generation === 0;
        const isCurrentTarget =
          state.activeStep !== null &&
          PRODUCT_WALKTHROUGH_STEPS[state.activeStep].targetId === id &&
          state.measurementGeneration === generation &&
          !state.isPreparingStep;

        if (!isInitialDashboard && !isCurrentTarget) return;

        const shouldStart =
          isInitialDashboard &&
          state.hasLoaded &&
          Boolean(state.userId) &&
          !state.isComplete;

        if (shouldStart) {
          set({
            activeStep: 1,
            measurementGeneration: state.measurementGeneration + 1,
            isPreparingStep: true,
            targets: {},
            ownerEpochs: {},
          });
          navigateToStep(1);
          return;
        }

        const latestOwner = state.ownerEpochs[id];
        if (
          latestOwner?.generation === generation &&
          latestOwner.ownerEpoch > ownerEpoch
        ) {
          return;
        }

        set({
          targets: {
            ...state.targets,
            [id]: { ownerId, ownerEpoch, generation, layout },
          },
          ownerEpochs: {
            ...state.ownerEpochs,
            [id]: { ownerEpoch, generation },
          },
        });
    },
    clearTarget: (id, ownerId) =>
      set((state) => {
        if (state.targets[id]?.ownerId !== ownerId) return state;
        const targets = { ...state.targets };
        delete targets[id];
        return { targets };
      }),
    markStepPrepared: (step) =>
      set((state) => {
        if (state.activeStep !== step || !state.isPreparingStep) return state;
        return {
          isPreparingStep: false,
          measurementGeneration: state.measurementGeneration + 1,
          targets: {},
          ownerEpochs: {},
        };
      }),
    advance: () => {
      const activeStep = get().activeStep;
      if (!activeStep || activeStep >= 9) return;
      activateStep((activeStep + 1) as ProductWalkthroughStep);
    },
    goToStep: activateStep,
    replay: () => {
      const state = get();
      if (!state.hasLoaded || !state.userId) return;
      activateStep(1);
    },
    skip: complete,
    finish: complete,
    reset: () => set(initialState),
  };
});
