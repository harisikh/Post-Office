/**
 * SLOT STATE — what one pigeonhole currently is.
 *
 * This is the single place that decides whether a pigeonhole reads as Empty,
 * Sealed, Ready or Read (BRIEF §10). Nothing else in the project is allowed to
 * work that out for itself, because each new reason for a slot to be in a given
 * state must land here — as a new field on SlotContext and a new line in
 * deriveSlotState, with no component changing.
 *
 * ---------------------------------------------------------------------------
 * THERE ARE NO DATES LEFT TO CONSULT.
 *
 * An early version of this file compared an `unlocksAt` date against today in
 * the reader's browser. That was wrong on its own terms — a date in the browser
 * is not a lock, it is a suggestion the device clock can overrule — and the
 * whole scheme it belonged to has since been removed (BRIEF §0). Nothing
 * unlocks on a schedule. There is no date anywhere in this project.
 *
 * What is left is the plainest possible rule:
 *
 *     Ready means the item can be decrypted.
 *
 * Today that is answered by whether its key is in keys.json, which is now
 * simply every key. When the encryption phase replaces that with a password-
 * derived key (BRIEF §8.1) and a single shipped key (§8.2), this is the file
 * that learns about it — and it will still be answering the same question.
 *
 * ---------------------------------------------------------------------------
 * THE SEVEN-DAY COOLDOWN IS GONE.
 *
 * A Heart Letter used to be forced back to Sealed for seven days after she
 * opened one. That was the only rule in this file that was about her week
 * rather than about the item, and it is gone with the rest of the rationing
 * (BRIEF §5.1). She can open every Heart Letter in one sitting if that is the
 * day she needs to. `entry.heart` survives on the wall entry but no longer
 * changes what a slot is.
 */

import type { WallEntry } from './types';

export type SlotState = 'empty' | 'sealed' | 'ready' | 'read';

export interface SlotContext {
  /** The letter published into this slot, or undefined if the slot is bare. */
  entry: WallEntry | undefined;
  /**
   * Whether this item's key has been published — i.e. whether its blob UUID
   * appears in public/keys.json. This is the ONLY thing that separates Sealed
   * from Ready.
   */
  isPublished: boolean;
  /**
   * Whether she has already opened this item, from her saved history —
   * src/data/savedState.ts, by way of the room. Left optional because the
   * default is the safe one: a caller that does not know yet gets a wall with
   * every item still on it, rather than a wall that has quietly cleared itself
   * because a Set arrived a render late.
   */
  isRead?: boolean;
}

export function deriveSlotState({ entry, isPublished, isRead = false }: SlotContext): SlotState {
  /*
   * Read is checked before anything else. An opened item leaves the wall even
   * though its manifest entry is still published — the entry is how we know the
   * pigeonhole once held something, which is what makes a Read pigeonhole
   * different from one that was always bare.
   */
  if (entry !== undefined && isRead) return 'read';

  if (entry === undefined) return 'empty';

  /*
   * No date arithmetic, and no cooldown. Either the key is there or it is not.
   *
   * Note which way this fails: if keys.json is slow, missing or corrupt, every
   * envelope reads Sealed. An envelope that will not open is a disappointment;
   * one that opens when it should not is a broken promise. When this is
   * uncertain it must be uncertain in the direction of Sealed.
   */
  return isPublished ? 'ready' : 'sealed';
}

/**
 * Turns the flat published list into slot-number → entry, so a pigeonhole can
 * find its own letter without scanning the whole wall 120 times over.
 */
export function bySlot(entries: WallEntry[] | null): Map<number, WallEntry> {
  const map = new Map<number, WallEntry>();
  if (entries === null) return map;
  for (const entry of entries) map.set(entry.slot, entry);
  return map;
}
