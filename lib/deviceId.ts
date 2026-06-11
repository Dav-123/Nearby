import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { DEVICE_ID_PREFIX } from '../constants/Mesh';

let _cache: string | null = null;

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns the stable device ID.
 * Reads from cache → SQLite → native API → UUID fallback (in that order).
 * Always writes the resolved value back to SQLite so future launches are fast.
 *
 * Pass `db` lazily to avoid circular confilctiond
 */
export async function getOrGenerateDeviceId(
  getPersistedId: () => Promise<string | null>,
  persistId: (id: string) => Promise<void>
): Promise<string> {
  // 1. In-memory cache
  if (_cache) return _cache;

  // 2. SQLite (survives restarts)
  try {
    const stored = await getPersistedId();
    if (stored && stored.startsWith(DEVICE_ID_PREFIX)) {
      _cache = stored;
      return _cache;
    }
  } catch (err) {
    console.warn('[deviceId] SQLite read failed:', err);
  }

  // 3. Native hardware ID
  let baseId: string | null = null;
  try {
    if (Platform.OS === 'android') {
      const aid = Application.getAndroidId();
      if (aid && aid !== '' && aid !== 'unknown') baseId = aid;
    } else if (Platform.OS === 'ios') {
      const vid = await Application.getIosIdForVendorAsync();
      if (vid && vid !== '' && vid !== '00000000-0000-0000-0000-000000000000') baseId = vid;
    }
  } catch (err) {
    console.warn('[deviceId] Native ID read failed:', err);
  }

  // 4. Crypto fallback
  if (!baseId) {
    baseId = Crypto.randomUUID();
  }

  const id = DEVICE_ID_PREFIX + baseId;

  // Persist to SQLite so we never fall through to step 3/4 again
  try {
    await persistId(id);
  } catch (err) {
    console.warn('[deviceId] SQLite persist failed:', err);
  }

  _cache = id;
  return _cache;
}

/** Called on successful user load from DB to warm the cache immediately. */
export function setCachedDeviceId(id: string): void {
  _cache = id;
}

/** Clear cache – useful in tests or on explicit logout/reset. */
export function clearCachedDeviceId(): void {
  _cache = null;
}

/** Returns cached ID synchronously; null if not yet resolved. */
export function getCachedDeviceId(): string | null {
  return _cache;
}