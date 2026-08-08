/**
 * THE KEYS.
 *
 * public/keys.json is a flat object mapping a blob UUID to the base64 AES-256
 * key that opens it, written by tools/build-wall.mjs.
 *
 * ---------------------------------------------------------------------------
 * THIS IS NO LONGER A LOCK, AND IT IS ON ITS WAY OUT.
 *
 * It used to be the whole lock. Every sealed payload shipped from launch and
 * the file withheld the keys of anything whose `unlocksAt` had not passed, so a
 * letter due next March could not be read by someone holding the entire
 * repository and a phone with its clock wound forward.
 *
 * Nothing is withheld now (BRIEF §0). The file carries every key, every build,
 * which makes it exactly BRIEF §8.2's shipped key wearing the old per-item
 * shape: not protection against her — the site has to hand her the key to
 * render anything at all — but enough to stop the contents being readable by
 * someone browsing the repository. Nothing more should ever be claimed for it.
 *
 * The real protection model replaces this: §8.1 derives a protected item's key
 * from its password, so it is never stored anywhere. That is a later phase, and
 * it is the one that should delete this file. See the note at the top of
 * tools/build-wall.mjs.
 *
 * ---------------------------------------------------------------------------
 * FETCHED ONCE, SHARED BY BOTH READERS.
 *
 * Two things want this file: the wall, which needs to know WHICH items have a
 * key (that is what makes a pigeonhole Ready rather than Sealed), and the item
 * she is opening, which needs the key itself. They must never disagree — an
 * envelope that offers to open and then cannot is worse than one that never
 * offered — so they share one request and one answer.
 *
 * The promise is memoised rather than the value, so two callers racing on the
 * first render make one request between them rather than two.
 *
 * A FAILED FETCH IS CACHED TOO, and deliberately: it resolves to an empty map,
 * which reads as "nothing is openable". That is a state the wall already
 * renders perfectly — a wall of sealed envelopes — and it is the direction this
 * is allowed to be wrong in. See the note in slotState.ts.
 */

let pending: Promise<ReadonlyMap<string, string>> | null = null;

async function request(): Promise<ReadonlyMap<string, string>> {
  const url = `${import.meta.env.BASE_URL}keys.json`;

  try {
    const response = await fetch(url);
    if (!response.ok) return new Map();

    const parsed: unknown = await response.json();
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return new Map();

    const keys = new Map<string, string>();
    for (const [blob, key] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof key === 'string' && key !== '') keys.set(blob, key);
    }
    return keys;
  } catch {
    /* Offline, blocked, or malformed. Everything stays sealed. */
    return new Map();
  }
}

export function fetchKeys(): Promise<ReadonlyMap<string, string>> {
  pending ??= request();
  return pending;
}
