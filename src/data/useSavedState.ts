import { useCallback, useEffect, useMemo, useState } from 'react';

import type { Decoded, SavedState } from './savedState';
import { fromSlip, load, merge, save, toSlip, withEntered, withOpened } from './savedState';

/**
 * HER HISTORY, AS REACT STATE.
 *
 * The store in savedState.ts is a plain module with no idea React exists. This
 * is the whole of the bridge, and it is deliberately thin: it holds one value,
 * and every mutation is "compute the next value, hand it to the store, keep it".
 *
 * ---------------------------------------------------------------------------
 * READ SYNCHRONOUSLY, ONCE, BEFORE THE FIRST PAINT.
 *
 * localStorage is synchronous, so the lazy initialiser below has her real
 * history in hand before anything renders. That is not a micro-optimisation —
 * it is the difference between the wall painting correctly and the wall
 * painting with three already-opened envelopes on it and then blinking them
 * away a frame later. She would see letters she has read reappear and vanish
 * every time she opened the site, which is precisely the sort of small
 * wrongness that stops a place feeling real.
 *
 * There is therefore no loading state here and nothing to wait for. Compare
 * useWall, which fetches over the network and cannot promise this.
 *
 * ---------------------------------------------------------------------------
 * THE WRITE IS ALLOWED TO FAIL AND NOBODY IS TOLD.
 *
 * `save` swallows a blocked or full localStorage and the state stays in memory
 * regardless, so the visit she is having right now is unaffected either way.
 * Nothing in this file branches on whether the write took, and nothing above it
 * can, which is the point: there is no code path anywhere that can produce an
 * error message about storage.
 */
export interface UseSavedState {
  /** The letters she has opened, keyed by blob UUID. */
  opened: SavedState['opened'];
  /** Has she opened this item? The wall's Read state comes from here. */
  isOpened: (blob: string) => boolean;
  /**
   * Record an opening. Idempotent — the first date stands forever.
   *
   * It used to take a second argument saying whether this was a Heart Letter,
   * because opening one also started the seven-day window. The cooldown is gone
   * (BRIEF §5.1) and with it the only reason this store ever needed to know
   * what KIND of thing it was recording.
   */
  markOpened: (blob: string) => void;
  /**
   * Has she been through the door before? False on her very first visit, and
   * never false again after it.
   *
   * Read synchronously with everything else in this hook, which is what lets
   * the doorstep decide whether to exist before the first paint. A door that
   * appeared for one frame in front of somebody who has been coming here for
   * six months would be worse than no door at all.
   */
  entered: boolean;
  /** Record that she opened the door and came in. Idempotent. */
  markEntered: () => void;
  /** Her whole history as one line of text, for the slip in the drawer. */
  slip: string;
  /**
   * Take a slip back in. Returns false if the text was not a slip, which is
   * the only outcome the drawer needs to react to.
   */
  restore: (text: string) => boolean;
}

export function useSavedState(): UseSavedState {
  const [decoded, setDecoded] = useState<Decoded>(load);

  /*
   * Persisting lives in an effect rather than inside the state updaters,
   * because an updater must be a pure function of its argument — React is
   * entitled to run it twice, and does in development. Writing to storage from
   * inside one is the classic way to end up with a side effect that fires an
   * unpredictable number of times.
   *
   * The bail-out in `withOpened` means this effect does not re-run when nothing
   * changed, so re-reading an archived letter never touches storage at all.
   */
  useEffect(() => {
    save(decoded);
  }, [decoded]);

  const isOpened = useCallback(
    (blob: string) => decoded.state.opened[blob] !== undefined,
    [decoded],
  );

  /* Stable forever: the updater form means this never closes over the state. */
  const markOpened = useCallback((blob: string) => {
    setDecoded((current) => withOpened(current, blob));
  }, []);

  /* Stable forever, for the same reason markOpened is. */
  const markEntered = useCallback(() => {
    setDecoded(withEntered);
  }, []);

  const restore = useCallback((text: string) => {
    const incoming = fromSlip(text);
    if (incoming === null) return false;

    setDecoded((current) => merge(current, incoming));
    return true;
  }, []);

  /* Recomputed only when her history actually changes, not on every render. */
  const slip = useMemo(() => toSlip(decoded), [decoded]);

  return useMemo(
    () => ({
      opened: decoded.state.opened,
      isOpened,
      markOpened,
      entered: decoded.state.entered,
      markEntered,
      slip,
      restore,
    }),
    [decoded, isOpened, markOpened, markEntered, slip, restore],
  );
}
