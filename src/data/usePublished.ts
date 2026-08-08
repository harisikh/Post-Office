import { useEffect, useState } from 'react';

import { fetchPublished } from './published';

/**
 * Loads the set of blob UUIDs whose keys have been published.
 *
 * There is no status here on purpose, unlike useWall. An empty set is a
 * completely valid answer — it is what a wall of not-yet-openable letters
 * looks like — so "still loading" and "nothing is open yet" render
 * identically, and the wall never has to show a spinner or a failure.
 *
 * That also makes the failure mode the safe one: if this never resolves,
 * everything stays Sealed. See the note in slotState.ts on which direction
 * this is allowed to be wrong in.
 */
export function usePublished(): Set<string> {
  const [ids, setIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    let cancelled = false;

    fetchPublished()
      .then((set) => {
        if (!cancelled) setIds(set);
      })
      .catch(() => {
        /* Stays empty. Everything reads Sealed. That is the correct failure. */
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return ids;
}
