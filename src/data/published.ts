/**
 * WHICH ITEMS CAN ACTUALLY BE OPENED.
 *
 * Answered from public/keys.json: an item is openable when its key is there.
 *
 * What is returned is a set of BLOB UUIDs, not item ids. The browser has no ids
 * any more; see the note at the top of src/data/types.ts.
 *
 * The wall needs this because it has to show 120 pigeonholes as Sealed or Ready
 * *before* she taps any of them, and the alternative is 120 speculative fetches
 * to see which ones fail to decrypt. One small file instead.
 *
 * This leaks nothing that wall.json does not already leak: every blob here is
 * already in wall.json alongside its slot.
 *
 * With nothing withheld, every item currently has a key and this set is simply
 * the whole wall. The indirection is kept rather than inlined because the
 * question it answers survives the coming key model — a password-protected item
 * (BRIEF §8.1) is precisely one whose key is NOT here — and this is the seam
 * that phase will widen.
 */

import { fetchKeys } from './keys';

export async function fetchPublished(): Promise<Set<string>> {
  return new Set((await fetchKeys()).keys());
}
