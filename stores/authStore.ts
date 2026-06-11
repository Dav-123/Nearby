import { create } from 'zustand';
import { User } from '../types';
import { getUser, saveUser, getPersistedDeviceId, persistDeviceId } from '../lib/db';
import {
  getOrGenerateDeviceId,
  setCachedDeviceId,
  clearCachedDeviceId,
} from '../lib/deviceId';
import { generateDeviceSecret } from '../lib/crypto';

interface AuthState {
  currentUser: User | null;
  isLoaded: boolean;
  loadUserFromDB: () => Promise<boolean>;
  saveUser: (user: User) => Promise<void>;
  updateProfile: (updates: Partial<User>) => Promise<void>;
  clearUser: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  currentUser: null,
  isLoaded: false,

  loadUserFromDB: async () => {
    try {
      const user = await getUser();
      if (user) {
        setCachedDeviceId(user.id);
        set({ currentUser: user, isLoaded: true });
        return true;
      }
      set({ currentUser: null, isLoaded: true });
      return false;
    } catch (err) {
      console.warn('[authStore] loadUserFromDB failed:', err);
      set({ currentUser: null, isLoaded: true });
      return false;
    }
  },

  saveUser: async (user: User) => {
    await saveUser(user);
    setCachedDeviceId(user.id);
    set({ currentUser: user, isLoaded: true });
  },

  updateProfile: async (updates: Partial<User>) => {
    const current = get().currentUser;
    if (!current) return;
    const updated: User = { ...current, ...updates };
    await saveUser(updated);
    set({ currentUser: updated });
  },

  clearUser: () => {
    clearCachedDeviceId();
    set({ currentUser: null });
  },
}));

/**
 * Creates a brand-new User record.
 * Device ID resolution order: SQLite → native API → crypto UUID.
 */
export async function createNewUser(params: {
  username: string;
  email: string;
  bio: string;
  avatar_uri: string | null;
}): Promise<User> {
  const deviceId = await getOrGenerateDeviceId(
    getPersistedDeviceId,
    persistDeviceId
  );

  const { deviceSecret, publicKey } = await generateDeviceSecret();

  const user: User = {
    id: deviceId,
    username: params.username,
    email: params.email,
    avatar_uri: params.avatar_uri,
    bio: params.bio,
    device_secret: deviceSecret,
    public_key: publicKey,
    created_at: Date.now(),
  };

  return user;
}
