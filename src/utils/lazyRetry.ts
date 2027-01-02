import { ComponentType, lazy } from 'react';

const RELOAD_KEY = 'urja_lab_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg) ||
    /ChunkLoadError/i.test(msg)
  );
}

export function triggerGuardedChunkReload(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) || '0');
    const now = Date.now();
    if (now - last < RELOAD_COOLDOWN_MS) return false;
    window.sessionStorage.setItem(RELOAD_KEY, String(now));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

/**
 * Retries a dynamic ES module import briefly if a transient proxy or network error occurs.
 * If the chunk is stale after a rebuild, performs a single guarded page reload to fetch the latest index.html.
 */
export function lazyRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  retries = 2,
  delayMs = 350,
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await loader();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
        }
      }
    }
    if (isChunkLoadError(lastError) && triggerGuardedChunkReload()) {
      // Wait briefly while browser reloads so the error boundary never flashes
      return await new Promise<{ default: T }>(() => {});
    }
    throw lastError;
  });
}
