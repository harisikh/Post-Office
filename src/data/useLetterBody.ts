import { useEffect, useState } from 'react';

import { fetchLetterBody } from './letterBody';

export type LetterBodyStatus = 'idle' | 'loading' | 'error' | 'ready';

export interface UseLetterBodyResult {
  body: string | null;
  status: LetterBodyStatus;
  error: string | null;
}

/**
 * Loads one letter's body text by id. Pass `null` for "nothing selected" —
 * the hook stays idle and fetches nothing.
 *
 * This does not split the text into pages; it hands back exactly what the
 * file contains. Turning that into pages is a reading-experience concern
 * for phase 4, not a data-loading one.
 */
export function useLetterBody(id: string | null): UseLetterBodyResult {
  const [body, setBody] = useState<string | null>(null);
  const [status, setStatus] = useState<LetterBodyStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id === null) {
      setBody(null);
      setStatus('idle');
      setError(null);
      return;
    }

    let cancelled = false;

    setStatus('loading');
    setError(null);

    fetchLetterBody(id)
      .then((text) => {
        if (cancelled) return;
        setBody(text);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : `Unknown error loading letter "${id}"`);
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  return { body, status, error };
}
