import { useEffect, useState } from 'react';

import { fetchSealed } from './sealed';
import type { SealedPayload } from './types';

export type SealedStatus = 'idle' | 'loading' | 'error' | 'ready';

export interface UseSealedResult {
  payload: SealedPayload | null;
  status: SealedStatus;
  error: string | null;
}

/**
 * Loads and decrypts one piece of mail by blob UUID.
 *
 * Pass `null` for `blob` to mean "nothing to fetch" — the hook stays idle and
 * touches the network not at all. That is how a clasped envelope waits: the
 * caller passes null until she has typed something, so an item she has not
 * tried to open is indistinguishable, in this hook, from no item at all.
 *
 * `password` is what she typed at the clasp, or null for an unprotected item.
 * It is part of the effect's dependencies, so a new attempt re-runs the fetch
 * and the decrypt. Typing the SAME wrong word twice does not re-run anything —
 * and it does not need to, because the outcome is identical either way: an
 * envelope that stays shut, saying nothing (BRIEF §8.1).
 *
 * ---------------------------------------------------------------------------
 * `error` IS NEVER DISPLAYED, AND THE STATUS IS THE POINT.
 *
 * A failed decrypt sets `status` to 'error' and puts a wordless string in
 * `error`. Nothing in this project renders that string; LetterStage reads only
 * `status` and the payload. The status exists so the stage can know she is
 * still standing at the clasp, not so anything can tell her she got it wrong.
 *
 * ---------------------------------------------------------------------------
 * IT HANDS BACK THE WHOLE PAYLOAD NOW, NOT THE BODY.
 *
 * It was `useLetterBody` and it returned a string, which was the right shape
 * while a letter was the only thing on the wall. A cassette's payload is a
 * title and an audio file and no body at all (BRIEF §5.3), so the caller is
 * given everything that was sealed and takes what its item type actually has.
 *
 * This still does not split text into pages; it hands back exactly what was
 * sealed. Turning that into pages is a reading concern — see paginate.ts.
 */
export function useSealed(blob: string | null, password: string | null): UseSealedResult {
  const [payload, setPayload] = useState<SealedPayload | null>(null);
  const [status, setStatus] = useState<SealedStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (blob === null) {
      setPayload(null);
      setStatus('idle');
      setError(null);
      return;
    }

    let cancelled = false;

    setStatus('loading');
    setError(null);

    fetchSealed(blob, password)
      .then((opened) => {
        if (cancelled) return;
        setPayload(opened);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'sealed');
        setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [blob, password]);

  return { payload, status, error };
}
