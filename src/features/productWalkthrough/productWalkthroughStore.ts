import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type ProductWalkthroughStep = 1 | 2 | 3 | 4 | 5;
export type ProductWalkthroughTargetId =
  | 'dashboard-add'
  | 'add-methods'
  | 'more-goals'
  | 'more-reminders'
  | 'more-appearance';

export interface ProductWalkthroughTargetLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const PRODUCT_WALKTHROUGH_STEP_TARGETS: Record<
  ProductWalkthroughStep,
  ProductWalkthroughTargetId
> = {
  1: 'dashboard-add',
  2: 'add-methods',
  3: 'more-goals',
  4: 'more-reminders',
  5: 'more-appearance',
};

interface ProductWalkthroughState {
  userId: string | null;
  hasLoaded: boolean;
  isComplete: boolean;
  activeStep: ProductWalkthroughStep | null;
  targets: Partial<Record<ProductWalkthroughTargetId, ProductWalkthroughTargetLayout>>;
  loadForUser: (userId: string | null) => Promise<void>;
  registerTarget: (id: ProductWalkthroughTargetId, layout: ProductWalkthroughTargetLayout) => void;
  clearTarget: (id: ProductWalkthroughTargetId) => void;
  advance: () => void;
  goToStep: (step: ProductWalkthroughStep) => void;
  skip: () => Promise<void>;
  finish: () => Promise<void>;
  reset: () => void;
}

const initialState = {
  userId: null,
  hasLoaded: false,
  isComplete: false,
  activeStep: null,
  targets: {},
} satisfies Pick<
  ProductWalkthroughState,
  'userId' | 'hasLoaded' | 'isComplete' | 'activeStep' | 'targets'
>;

export function getProductWalkthroughStorageKey(userId: string): string {
  return `gofit:productWalkthrough:${userId}:complete`;
}

export const useProductWalkthroughStore = create<ProductWalkthroughState>((set, get) => {
  const complete = async () => {
    const userId = get().userId;
    set({ activeStep: null });

    if (!userId) return;

    try {
      await AsyncStorage.setItem(getProductWalkthroughStorageKey(userId), 'true');
      if (get().userId === userId) {
        set({ isComplete: true });
      }
    } catch {
      // Dismiss this session without claiming the completion was persisted.
    }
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
        set({
          hasLoaded: true,
          isComplete,
          activeStep: !isComplete && targets['dashboard-add'] ? 1 : null,
        });
      }
    },
    registerTarget: (id, layout) =>
      set((state) => {
        const targets = { ...state.targets, [id]: layout };
        const shouldStart =
          id === 'dashboard-add' &&
          state.hasLoaded &&
          Boolean(state.userId) &&
          !state.isComplete &&
          state.activeStep === null;

        return {
          targets,
          activeStep: shouldStart ? 1 : state.activeStep,
        };
      }),
    clearTarget: (id) =>
      set((state) => {
        const targets = { ...state.targets };
        delete targets[id];
        return { targets };
      }),
    advance: () =>
      set((state) => {
        if (!state.activeStep || state.activeStep >= 5) return state;
        const activeStep = (state.activeStep + 1) as ProductWalkthroughStep;
        const targets = { ...state.targets };
        delete targets[PRODUCT_WALKTHROUGH_STEP_TARGETS[activeStep]];
        return { activeStep, targets };
      }),
    goToStep: (activeStep) =>
      set((state) => {
        const targets = { ...state.targets };
        delete targets[PRODUCT_WALKTHROUGH_STEP_TARGETS[activeStep]];
        return { activeStep, targets };
      }),
    skip: complete,
    finish: complete,
    reset: () => set(initialState),
  };
});
