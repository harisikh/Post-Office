#!/usr/bin/env node
/**
 * build-wall.mjs
 * ---------------------------------------------------------------------------
 * Reads content/manifest.source.json (private, gitignored) and writes the
 * published artifacts the browser is allowed to read:
 *
 *   public/wall.json   — one entry per item, carrying what is needed to DRAW a
 *                        pigeonhole and nothing more. See PUBLISHED SHAPE.
 *   public/keys.json   — the decryption key for each item, by blob UUID.
 *
 * The sealed blobs themselves are written by tools/seal.mjs, which must run
 * first. `npm run publish` runs both, in that order.
 *
 * ---------------------------------------------------------------------------
 * THERE IS NO LONGER A DATE IN THIS FILE.
 *
 * This script used to be the single place in the project allowed to compare a
 * date against "now": it decided which envelopes appeared on the wall
 * (`revealAt`) and which of their keys were published (`unlocksAt`). Both are
 * gone, along with the nightly Action that made the comparison meaningful
 * (BRIEF §0). Every item in the manifest is published, every time this runs.
 *
 * Publishing is a manual commit and redeploy now, the same as any other change
 * to the site (BRIEF §15). Nothing runs on a schedule.
 *
 * ---------------------------------------------------------------------------
 * KEYS.JSON IS ON ITS WAY OUT, AND IS STILL HERE ON PURPOSE.
 *
 * Under the new protection model no per-item key should be published at all:
 * BRIEF §8.1 derives a protected item's key from its password, and §8.2 gives
 * everything else a single key shipped with the site. Neither exists yet — both
 * belong to the encryption phase.
 *
 * So this file still writes the per-item map, ungated, because deleting it now
 * would leave a wall of envelopes that nothing on earth can open. It is the
 * last remnant of the date-locked design and it should be removed by the
 * session that builds password-derived keys, which has to touch this path
 * anyway.
 *
 * What HAS changed is what it means. It is no longer a lock — there is nothing
 * withheld from it and no schedule behind it. It is exactly BRIEF §8.2's
 * shipped key, spelled as one key per item instead of one key overall, and
 * nothing more should ever be claimed for it than §8.2 claims: it stops the
 * contents being readable by someone browsing the repository. That is all.
 *
 * ---------------------------------------------------------------------------
 * PUBLISHED SHAPE.
 *
 * Assume she reads wall.json. The question is not "what is convenient to
 * publish" but "what is the least that can be published and still draw a wall".
 *
 *   blob   the UUID naming the sealed file, and the item's only public name
 *   slot   which pigeonhole it stands in
 *   seed   an opaque token describing what the envelope looks like
 *   label  the situation written on the face, where there is one
 *   heart  true for a Heart Letter
 *
 * BRIEF §8 narrowed what is secret to one thing — CONTENT — so several fields
 * that used to be stripped could now be published without harm. They are still
 * withheld, for reasons that survive the narrowing:
 *
 *   id            "time-birthday-2099" is a readable name that describes the
 *                 letter. The blob UUID is the browser's name for an item
 *                 everywhere, including in her saved history, and there is no
 *                 reason to ship a second one that gives the game away.
 *   series        a series id plus seriesIndex is the hidden series announcing
 *                 itself, which is BRIEF §6 undone in one field. It stays in
 *                 the manifest for the phase that reveals the thread.
 *   pages, assets how long it is and what is inside it. Both are answered by
 *                 opening it, which is the point of opening it.
 *   key           not because it is withheld — every key is in keys.json — but
 *                 because it belongs in one file, not two.
 *
 * LABELS ARE NO LONGER HEART-ONLY.
 *
 * They used to be. A Time Letter and a Surprise Letter had to publish exactly
 * `{ blob, slot, seed }`, byte for byte in the same order, so that no test
 * against this file could separate the two — which meant Time Letters lost
 * their labels here even though the brief wanted her to read them.
 *
 * Both categories are gone and the indistinguishability rule went with them. A
 * label is published wherever the manifest has one, which is what §5.1 wanted
 * in the first place: the situation stays on the envelope, readable with the
 * reading glass, and she decides for herself whether today is the day.
 */

import { readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const SOURCE_MANIFEST = path.join(root, 'content/manifest.source.json');
const OUT_WALL = path.join(root, 'public/wall.json');
const OUT_KEYS = path.join(root, 'public/keys.json');

/* Phase 6's plaintext publishing, removed rather than left to rot on disk. */
const DEFUNCT_LETTERS_DIR = path.join(root, 'public/letters');
const DEFUNCT_PUBLISHED = path.join(root, 'public/published.json');

/**
 * THE STYLE CODES.
 *
 * These three lists MUST stay in the same order as their counterparts in
 * src/data/envelope.ts, which unpacks what this file packs. An unknown name
 * throws below rather than falling back, so the two drifting apart is a build
 * failure and never a silently rewritten envelope.
 *
 * They are duplicated rather than shared because this is a Node script and that
 * is a TypeScript module compiled for the browser; a shared file would have to
 * be one or the other. Three short arrays and a hard failure is the cheaper
 * trade than a build-time dependency between the two halves of the project.
 */
const PALETTE_CODES = [
  'cream-red-wax',
  'oatmeal-wax',
  'navy-gold-wax',
  'plain-kraft-wax',
  'rose-wax',
  'forest-green-wax',
  'dusty-blue-wax',
];
const PAPER_CODES = ['aged-ivory', 'cream-laid', 'foxed-cream'];
const HAND_CODES = ['upright', 'slanted'];

/**
 * Packs the four things that decide how an envelope looks into one opaque
 * token: three authored choices, plus the item's random per-envelope seed.
 *
 * The point of this is subtraction, not secrecy. It is not encrypted and the
 * lists above are in the source, so anyone determined enough can work out that
 * a token begins with "kraft paper, slanted hand" — and learn nothing. What
 * packing removes is the row of readable style names sitting next to every
 * entry, and with them the chance that a year of authoring accidentally
 * correlates one (all my Heart Letters ended up kraft) into a tell.
 *
 * The random half is why `seed` exists in the manifest at all, rather than this
 * hashing the id. Hashing the id would put a function OF THE ID in the one file
 * the id was removed from.
 */
function packStyle(entry) {
  const palette = PALETTE_CODES.indexOf(entry.envelope);
  const paper = PAPER_CODES.indexOf(entry.paper);
  const hand = HAND_CODES.indexOf(entry.handwriting);

  if (palette < 0) throw new Error(`${entry.id}: unknown envelope "${entry.envelope}"`);
  if (paper < 0) throw new Error(`${entry.id}: unknown paper "${entry.paper}"`);
  if (hand < 0) throw new Error(`${entry.id}: unknown handwriting "${entry.handwriting}"`);

  if (typeof entry.seed !== 'string' || !/^[0-9a-f]{16}$/.test(entry.seed)) {
    throw new Error(`${entry.id}: missing or malformed seed — run "npm run seal" first`);
  }

  return `${palette.toString(16)}${paper.toString(16)}${hand.toString(16)}${entry.seed}`;
}

async function main() {
  const raw = await readFile(SOURCE_MANIFEST, 'utf-8');
  const manifest = JSON.parse(raw);

  // --- public/wall.json ----------------------------------------------------

  /*
   * Built field by field from an empty object rather than by deleting fields
   * from the manifest entry.
   *
   * That is the difference between a whitelist and a blacklist, and on this
   * particular file it is the difference between the design holding for a year
   * and leaking the first time someone adds a field. A `delete`-based version
   * publishes every new manifest field by default and only withholds the ones
   * it was told about — so the day an entry gains `voiceNote: true`, that ships,
   * and nobody finds out. This version withholds everything by default. A new
   * field has to be deliberately added here to escape.
   */
  const wallEntries = manifest
    .map((entry) => {
      const published = { blob: entry.blob, slot: entry.slot, seed: packStyle(entry) };

      if (typeof entry.label === 'string') published.label = entry.label;
      if (entry.category === 'heart') published.heart = true;

      return published;
    })
    /* Sorted by slot, so the file reads in wall order rather than in whatever
     * order the manifest happens to be written in. */
    .sort((a, b) => a.slot - b.slot);

  /*
   * WHAT MUST NEVER BE IN THIS FILE, CHECKED RATHER THAN ASSUMED.
   *
   * The whitelist above is short and obviously correct, which is exactly the
   * kind of code that gets refactored by someone thinking about something else.
   * A failure here is also SILENT — the site renders, the lint passes, and the
   * only symptom is a published JSON file carrying something it should not. By
   * then it is in the git history and cannot be taken back.
   *
   * What this no longer checks is field ORDER. It used to demand that every
   * entry be key-for-key and order-for-order identical, because a Time Letter
   * and a Surprise Letter had to be impossible to tell apart. Both categories
   * are gone, entries legitimately differ now (a label here, a heart flag
   * there), and the only thing still worth enforcing is that nothing outside
   * the list gets out.
   */
  const ALLOWED = new Set(['blob', 'slot', 'seed', 'label', 'heart']);

  for (const entry of wallEntries) {
    for (const key of Object.keys(entry)) {
      if (!ALLOWED.has(key)) {
        throw new Error(
          `a wall.json entry carries "${key}", which is not on the whitelist. ` +
            `Nothing may reach this file that is not deliberately published.`,
        );
      }
    }
  }

  await writeFile(OUT_WALL, `${JSON.stringify(wallEntries, null, 2)}\n`);

  // --- public/keys.json ----------------------------------------------------
  //
  // Every key, every run. See the note at the top of this file: this is the
  // shipped key of BRIEF §8.2 wearing the old per-item shape, and it is the
  // piece the encryption phase is expected to replace.
  //
  // Keyed by blob UUID rather than by item id, for the same reason wall.json
  // has no ids in it.

  const keys = {};
  for (const entry of manifest) {
    if (typeof entry.key !== 'string' || entry.key === '') {
      throw new Error(`${entry.id}: no key in the manifest — run "npm run seal" first`);
    }
    keys[entry.blob] = entry.key;
  }

  await writeFile(OUT_KEYS, `${JSON.stringify(keys, null, 2)}\n`);

  // --- phase 6's plaintext, removed ----------------------------------------
  //
  // public/letters/*.md and public/published.json were the rehearsal: the
  // bodies of letters, in the clear, in the deployed site. Nothing reads them
  // any more, and a stale copy sitting in public/ would be readable by anyone
  // who guessed the filename — which, since they were named by id, is
  // guessable.
  //
  // Removed on every run rather than once by hand, so a checkout that still has
  // them cleans itself the first time it publishes.

  await rm(DEFUNCT_LETTERS_DIR, { recursive: true, force: true });
  await rm(DEFUNCT_PUBLISHED, { force: true });

  console.log(`[build-wall] wall.json: ${wallEntries.length} envelopes on the wall`);
  console.log(`[build-wall] keys.json: ${Object.keys(keys).length} keys`);
}

main().catch((err) => {
  console.error('[build-wall] failed:', err);
  process.exitCode = 1;
});
