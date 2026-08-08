/**
 * SLOT STATE — what one pigeonhole currently is.
 *
 * This is the single place that decides whether a pigeonhole reads as Empty,
 * Available or Read (BRIEF §10). Nothing else in the project is allowed to work
 * that out for itself, because each new reason for a slot to be in a given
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
 * ---------------------------------------------------------------------------
 * AND NOW THERE IS NO 'SEALED' EITHER.
 *
 * The state used to exist, and it meant one thing: this item's key is not in
 * public/keys.json yet, so it cannot be decrypted. That file is gone. Under
 * BRIEF §8 every item on the wall CAN be opened — an unprotected one under the
 * site key baked into the bundle, a protected one by the person who has its
 * word — so the question 'sealed' answered has no cases left in it.
 *
 * That is not a simplification, it is the brief's own table. §10 lists Empty,
 * In-transit, Available and Read; "sealed" was never one of them. It was an
 * artifact of the date-locked design that outlived it by one phase.
 *
 * A PROTECTED ENVELOPE IS AVAILABLE, NOT SEALED. §10 says so explicitly:
 * "Available — mail is present and can be opened now, password or not." The
 * clasp is drawn on the envelope, not signalled by putting the box in a
 * different state, and she opens a clasped envelope by the same tap as any
 * other. What is different happens after the tap, at the clasp itself — see
 * OpeningSequence.tsx.
 *
 * In-transit is not here yet. It arrives with `itemType` in the manifest and
 * belongs to the phase that builds the docket card; this file is where it will
 * land when it does.
 */

import type { WallEntry } from './types';

export type SlotState = 'empty' | 'ready' | 'read';

export interface SlotContext {
  /** The item published into this slot, or undefined if the slot is bare. */
  entry: WallEntry | undefined;
  /**
   * Whether she has already opened this item, from her saved history —
   * src/data/savedState.ts, by way of the room. Left optional because the
   * default is the safe one: a caller that does not know yet gets a wall with
   * every item still on it, rather than a wall that has quietly cleared itself
   * because a Set arrived a render late.
   */
  isRead?: boolean;
}

export function deriveSlotState({ entry, isRead = false }: SlotContext): SlotState {
  /*
   * Read is checked before anything else. An opened item leaves the wall even
   * though its manifest entry is still published — the entry is how we know the
   * pigeonhole once held something, which is what makes a Read pigeonhole
   * different from one that was always bare.
   */
  if (entry !== undefined && isRead) return 'read';

  if (entry === undefined) return 'empty';

  return 'ready';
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
