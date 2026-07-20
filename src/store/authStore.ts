import { create } from 'zustand';
import type { User } from 'firebase/auth';
import type { UserProfile } from '../services/auth';
import type {
  SubscriptionEntitlement,
  UserProfileCurrentDoc,
  UserSettingsDoc,
} from '../types/firestore';

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  currentProfile: UserProfileCurrentDoc | null;
  settings: UserSettingsDoc | null;
  entitlement: SubscriptionEntitlement | null;
  isHydrating: boolean;

  setUser: (user: User | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setCurrentProfile: (profile: UserProfileCurrentDoc | null) => void;
  setCompletedOnboarding: (profile: UserProfile, currentProfile: UserProfileCurrentDoc) => void;
  setSettings: (settings: UserSettingsDoc | null) => void;
  setEntitlement: (entitlement: SubscriptionEntitlement | null) => void;
  setHydrating: (loading: boolean) => void;
  reset: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  profile: null,
  currentProfile: null,
  settings: null,
  entitlement: null,
  isHydrating: true,

  setUser: (user) => set({ user }),
  setProfile: (profile) => set({ profile }),
  setCurrentProfile: (currentProfile) => set({ currentProfile }),
  setCompletedOnboarding: (profile, currentProfile) => set({ profile, currentProfile }),
  setSettings: (settings) => set({ settings }),
  setEntitlement: (entitlement) => set({ entitlement }),
  setHydrating: (loading) => set({ isHydrating: loading }),
  reset: () =>
    set({
      user: null,
      profile: null,
      currentProfile: null,
      settings: null,
      entitlement: null,
      isHydrating: false,
    }),
}));
