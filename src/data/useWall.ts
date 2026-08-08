import { useEffect, useState } from 'react';

import { fetchWall } from './wall';
import type { WallEntry } from './types';

export type FetchStatus = 'loading' | 'error' | 'ready';

export interface UseWallResult {
  entries: WallEntry[] | null;
  status: FetchStatus;
  error: string | null;
}

/**
 * Loads the published wall and exposes it with a loading/error/ready
 * status. This hook has no idea what "sealed" or "ready" mean for a
 * pigeonhole (that's phase 3) — it only knows how to fetch and report.
 */
export function useWall(): UseWallResult {
  const [entries, setEntries] = useState<WallEntry[] | null>(null);
  const [status, setStatus] = useState<FetchStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    setStatus('loading');
    setError(null);

    fetchWall()
      .then((data) => {
        if (cancelled) return;
        setEntries(data);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unknown error loading wall.json');
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return { entries, status, error };
}
