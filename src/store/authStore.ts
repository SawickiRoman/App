import { create } from 'zustand';
import type { User } from 'firebase/auth';
import type { UserProfile } from '../services/auth';

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  isHydrating: boolean;

  setUser: (user: User | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setHydrating: (loading: boolean) => void;
  reset: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  profile: null,
  isHydrating: true,

  setUser: (user) => set({ user }),
  setProfile: (profile) => set({ profile }),
  setHydrating: (loading) => set({ isHydrating: loading }),
  reset: () => set({ user: null, profile: null, isHydrating: false }),
}));
