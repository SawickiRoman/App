import { create } from 'zustand';
import type { User } from 'firebase/auth';
import type { UserProfile } from '../services/auth';
import type { UserProfileCurrentDoc, UserSettingsDoc } from '../types/firestore';

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  currentProfile: UserProfileCurrentDoc | null;
  settings: UserSettingsDoc | null;
  isHydrating: boolean;

  setUser: (user: User | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setCurrentProfile: (profile: UserProfileCurrentDoc | null) => void;
  setSettings: (settings: UserSettingsDoc | null) => void;
  setHydrating: (loading: boolean) => void;
  reset: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  profile: null,
  currentProfile: null,
  settings: null,
  isHydrating: true,

  setUser: (user) => set({ user }),
  setProfile: (profile) => set({ profile }),
  setCurrentProfile: (currentProfile) => set({ currentProfile }),
  setSettings: (settings) => set({ settings }),
  setHydrating: (loading) => set({ isHydrating: loading }),
  reset: () =>
    set({
      user: null,
      profile: null,
      currentProfile: null,
      settings: null,
      isHydrating: false,
    }),
}));
