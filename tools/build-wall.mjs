#!/usr/bin/env node
/**
 * build-wall.mjs
 * ---------------------------------------------------------------------------
 * Reads content/manifest.source.json (private, gitignored) and writes the one
 * published artifact the browser is allowed to read:
 *
 *   public/wall.json   — one entry per item, carrying what is needed to DRAW a
 *                        pigeonhole and nothing more. See PUBLISHED SHAPE.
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
 * KEYS.JSON IS GONE.
 *
 * It was the last remnant of the date-locked design: one key per item, all of
 * them published, ungated. Previous versions of this comment said it should be
 * deleted by the session that built password-derived keys, and this is that
 * session, so it is deleted — both the writing of it and the file itself, on
 * every run, so a checkout still carrying one cleans itself the first time it
 * publishes.
 *
 * What replaced it is the split in BRIEF §8, and NEITHER HALF OF IT IS A
 * PUBLISHED JSON FILE:
 *
 *   · the site key (§8.2) is baked into the JavaScript bundle at build time
 *     from content/site.key, which is gitignored. See tools/keys.mjs.
 *   · a protected item's key (§8.1) is derived in her browser from the password
 *     she types. It is never written down anywhere by anything.
 *
 * ---------------------------------------------------------------------------
 * PUBLISHED SHAPE.
 *
 * Assume she reads wall.json. The question is not "what is convenient to
 * publish" but "what is the least that can be published and still draw a wall".
 *
 *   blob       the UUID naming the sealed file, and the item's only public name
 *   slot       which pigeonhole it stands in
 *   seed       an opaque token describing what the envelope looks like
 *   label      the situation written on the face, where there is one
 *   heart      true for a Heart Letter
 *   protected  true if a brass clasp holds this envelope shut
 *   hint       what the clasp wants, written in ink beside it
 *   wheels     how many letter wheels the stamp-wheel is built with
 *
 * The last three are DELIBERATELY PUBLIC. BRIEF §8.1 puts the clasp where she
 * can see it from across the room and the hint where the reading glass can read
 * it, which means both have to reach the browser. The password does not, ever —
 * see the sweep at the bottom of this file, which fails the build rather than
 * trusting the whitelist to have held.
 *
 * ---------------------------------------------------------------------------
 * `wheels` IS THE PASSWORD'S LENGTH, AND PUBLISHING IT IS A CHOICE.
 *
 * The stamp-wheel is a physical object with a fixed number of brass wheels on
 * its spindle, so the number of wheels IS the length of the word — there is no
 * way to build the thing without telling her how many letters to spell. That
 * could have been dodged by always showing six, but a machine with a wheel that
 * must be left blank is not a stamp-wheel, it is a text field with serifs.
 *
 * So it is published deliberately rather than leaked accidentally, and the cost
 * is genuinely small: BRIEF §8.1 already fixes every password in this project at
 * five or six letters, in a committed document, so the length was public before
 * this field existed. What it buys is that she can see at a glance whether the
 * word she has in mind is even the right shape — which is help, and help at the
 * clasp is the one place this project should be generous.
 *
 * It is the NORMALISED length — what normalisePassword() in src/data/password.ts
 * will actually hash — because that is the string she spells out on the wheels.
 * A trailing space in the manifest must not become a seventh wheel she has to
 * guess is a space.
 *
 * The length is all that escapes. Not the letters, not their positions, not a
 * checksum of them: a number between five and six.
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
 *   password      the one field in this project that must never be published,
 *                 written down twice, or logged. It is the key.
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

import { readFile, writeFile, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/*
 * Imported rather than copied, unlike the style-code lists below.
 *
 * The duplication argument that applies to PALETTE_CODES does not apply here:
 * that one is duplicated because its counterpart is TypeScript compiled for the
 * browser and cannot be imported by a Node script. tools/keys.mjs is a Node
 * module like this one, so there is no barrier to cross — and this is the
 * function that decides how many letters she has to spell. A private third copy
 * of it, drifting, would put a seven-wheel machine in front of a six-letter
 * word, which is a letter that can never be opened.
 */
import { normalisePassword, sweepable as sweepableText } from './keys.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const SOURCE_MANIFEST = path.join(root, 'content/manifest.source.json');
const PUBLIC_DIR = path.join(root, 'public');
const OUT_WALL = path.join(PUBLIC_DIR, 'wall.json');

/* Phase 6's plaintext publishing, removed rather than left to rot on disk. */
const DEFUNCT_LETTERS_DIR = path.join(PUBLIC_DIR, 'letters');
const DEFUNCT_PUBLISHED = path.join(PUBLIC_DIR, 'published.json');
/* The per-item key map, removed by the session that made it unnecessary. */
const DEFUNCT_KEYS = path.join(PUBLIC_DIR, 'keys.json');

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
/** BRIEF §16. Absent means 'letter'; see itemTypeOf in src/data/types.ts. */
const typeOf = (entry) => entry.itemType ?? 'letter';

/**
 * A DOCKET'S TOKEN — the same shape as everything else's, with nothing in the
 * style half of it.
 *
 * An in-transit card has no palette, no paper and no hand, because it is not
 * stationery: it is a printed form. But it still has to be the SAME card every
 * time she visits — sitting at the same angle, stamped in the same place — and
 * that is what the random half is for.
 *
 * So it publishes three zeroes and then its randomness, in exactly the layout
 * `unpackStyle` in src/data/envelope.ts already reads. One token format on the
 * wall and one unpacker, rather than a second shape that every consumer would
 * have to test for before it could draw anything.
 */
function packDocket(entry) {
  if (typeof entry.seed !== 'string' || !/^[0-9a-f]{16}$/.test(entry.seed)) {
    throw new Error(`the docket in slot ${entry.slot}: missing seed — run "npm run seal" first`);
  }
  return `000${entry.seed}`;
}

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

/* ---------------------------------------------------------------------------
 * NO PASSWORD MAY REACH ANY FILE THAT IS NOT content/.
 *
 * The whitelist below already makes it impossible for `password` to be copied
 * into a wall entry, and that is the check that is supposed to hold. This is
 * the one that runs anyway.
 *
 * The difference matters because the whitelist checks a FIELD NAME and this
 * checks a VALUE. They fail in different ways. A whitelist protects against the
 * obvious mistake — someone widens the published shape without thinking. It
 * does nothing at all about a password that arrives somewhere by another road:
 * typed into a hint by accident, left in a debug file, pasted into a letter
 * body during editing, or — the one that actually happened, on the very
 * session that wrote this function — COPIED INTO A DOCUMENTATION EXAMPLE.
 *
 * That last one is why this sweeps the whole project and not just public/.
 * The first version read public/ alone, which is where a published secret
 * would do its damage, and it was blind to a real password sitting in README.md
 * next to its real hint — committed, public, and past the only check looking
 * for it. A password is a leak wherever it is written down twice, not only
 * where it gets served.
 *
 * WHAT IS SKIPPED, and why each one is safe:
 *
 *   content/   the passwords legitimately live here, in the private manifest.
 *              This is the one directory whose whole job is holding them, and
 *              it is gitignored.
 *   .git/      the history. This check cannot fix the past, and reading it
 *              would report every already-committed mistake forever.
 *   node_modules, dist/  not authored here; dist/ has its own sweep in
 *              tools/verify-dist.mjs, run against the real build output.
 *
 * IT NEVER PRINTS THE PASSWORD IT MATCHED. It names the file and the item's id,
 * which is enough to fix it, and would be enough to leak it if the id were the
 * secret — it is not; the password is, and the password stays unprinted.
 *
 * Short passwords make this a little jumpy on purpose. A six-letter English
 * word can appear inside ordinary prose by coincidence, and if it does, this
 * fails the build and you change the password — which is the right outcome. A
 * word common enough to collide with a sentence someone wrote by accident is a
 * word not worth protecting a letter with.
 * ------------------------------------------------------------------------- */

const SWEEP_SKIP = new Set(['.git', 'node_modules', 'dist', 'content']);

/**
 * The sealed blobs, whose ciphertext is deliberately not searched.
 *
 * Everything else about them is. See the long note on sweepable() in
 * tools/keys.mjs for why a megabyte of AES-GCM output produces password
 * "matches" at random and what was actually lost by no longer reading it —
 * which is nothing.
 */
const SEALED_DIR = path.join(root, 'public', 'sealed');

function isSealedBlob(file) {
  return path.dirname(file) === SEALED_DIR && file.endsWith('.json');
}

async function sweepable(dir) {
  const found = [];
  for (const name of await readdir(dir)) {
    if (SWEEP_SKIP.has(name)) continue;
    const full = path.join(dir, name);
    if ((await stat(full)).isDirectory()) found.push(...(await sweepable(full)));
    else found.push(full);
  }
  return found;
}

async function sweepForPasswords(manifest) {
  const secrets = manifest
    .filter((entry) => typeof entry.password === 'string' && entry.password.trim() !== '')
    /* Both what was authored and what she will actually type, since the two
     * differ by case and whitespace and either one leaking is a leak. */
    .map((entry) => ({
      id: entry.id,
      forms: [
        ...new Set([entry.password.toLowerCase(), entry.password.trim().toLowerCase()]),
      ],
    }));

  if (secrets.length === 0) return 0;

  const files = await sweepable(root);
  const leaks = [];

  for (const file of files) {
    const text = await readFile(file, 'utf-8').catch(() => null);
    if (text === null) continue;
    const haystack = sweepableText(text, isSealedBlob(file)).toLowerCase();

    for (const secret of secrets) {
      if (secret.forms.some((form) => haystack.includes(form))) {
        leaks.push(`${path.relative(root, file)} contains the password for "${secret.id}"`);
      }
    }
  }

  if (leaks.length > 0) {
    throw new Error(
      `A PASSWORD IS WRITTEN DOWN OUTSIDE content/. Nothing has been published.\n` +
        `  · ${[...new Set(leaks)].join('\n  · ')}\n` +
        `Remove it. If the file is already committed, CHANGE THE PASSWORD too — ` +
        `deleting a line does not remove it from the git history.`,
    );
  }

  return files.length;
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
   * it was told about — so the day an entry gains `password`, that ships, and
   * nobody finds out. This version withholds everything by default. A new
   * field has to be deliberately added here to escape.
   */
  const wallEntries = manifest
    .map((entry) => {
      const type = typeOf(entry);

      /*
       * THE DOCKET PUBLISHES THREE FIELDS AND NOTHING ELSE (BRIEF §7, §16).
       *
       * No blob, because there is no sealed payload for one to name. No label
       * and no hint, because §7 gives a card no date and no name — an
       * in-transit card that said what was coming would stop being a promise
       * and start being a spoiler.
       *
       * TURNING ONE INTO A REAL ITEM IS AN EDIT TO ONE ENTRY. Change
       * "in-transit" to the kind it turned out to be, add an id, a label and
       * the three packaging fields, write the body into content/letters/, and
       * run "npm run publish". seal.mjs mints the blob, keeps the seed that
       * card already had, and the pigeonhole she has walked past for four
       * months quietly has something in it. Nothing else in the manifest moves,
       * and the promise is kept in the same slot it was made in.
       */
      if (type === 'in-transit') {
        return { slot: entry.slot, itemType: 'in-transit', seed: packDocket(entry) };
      }

      const published = { blob: entry.blob, slot: entry.slot, seed: packStyle(entry) };

      /*
       * PUBLISHED DELIBERATELY, and only when it is not the default.
       *
       * The browser cannot draw this wall without knowing what is standing in
       * each box — a cassette and a bouquet are not envelope-shaped, and the
       * whole of BRIEF §5 rests on her telling them apart at a glance. It is
       * also not a secret: §8 narrowed what is protected to one thing, which is
       * what is written or recorded INSIDE a piece of mail. That slot 33 holds
       * a tape is the same class of fact as that slot 12 holds an envelope.
       *
       * Omitted for letters so that the twelve entries written before this
       * field existed publish byte-for-byte what they published yesterday —
       * absent means 'letter' on the reading side too.
       */
      if (type !== 'letter') published.itemType = type;

      if (typeof entry.label === 'string') published.label = entry.label;
      if (entry.category === 'heart') published.heart = true;

      /*
       * The clasp and what it wants. Both are meant to be seen: §8.1 is
       * explicit that she should not need the password to know a hint is there.
       *
       * Written as `true` rather than passing the manifest value through, so
       * that a stray `"protected": "yes"` cannot reach the browser as a truthy
       * string that the wall would then have to guess about.
       */
      if (entry.protected === true) {
        published.protected = true;
        published.hint = entry.hint;

        /*
         * How many wheels the machine is built with — see the note at the top.
         *
         * Thrown rather than defaulted. A protected entry with no password is
         * an item nobody can ever open, including me, and the failure mode
         * without this check is silent: it publishes as clasped, draws a
         * machine with zero wheels, and refuses every word she tries forever.
         * Better to refuse to publish it.
         */
        const word = typeof entry.password === 'string' ? normalisePassword(entry.password) : '';
        if (word === '') {
          throw new Error(
            `${entry.id}: marked protected but carries no password. ` +
              `Nothing could ever open it — add the password or drop the flag.`,
          );
        }
        published.wheels = word.length;
      }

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
   * are gone, entries legitimately differ now (a label here, a clasp there),
   * and the only thing still worth enforcing is that nothing outside the list
   * gets out.
   */
  const ALLOWED = new Set([
    'blob',
    'slot',
    'seed',
    'itemType',
    'label',
    'heart',
    'protected',
    'hint',
    'wheels',
  ]);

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

  // --- what used to be published here, removed -----------------------------
  //
  // public/letters/*.md and public/published.json were phase 6's rehearsal: the
  // bodies of letters, in the clear, in the deployed site. public/keys.json was
  // the date-locked design's per-item key map. Nothing reads any of them any
  // more, and a stale copy sitting in public/ would be readable by anyone who
  // guessed the filename.
  //
  // keys.json is the one that matters most to remove rather than merely stop
  // writing: a leftover copy would still open every blob it names, and those
  // blobs have been re-sealed under different keys, so it would be a file full
  // of dead keys that LOOKS like a file full of live ones.
  //
  // Removed on every run rather than once by hand, so a checkout that still has
  // them cleans itself the first time it publishes.

  await rm(DEFUNCT_LETTERS_DIR, { recursive: true, force: true });
  await rm(DEFUNCT_PUBLISHED, { force: true });
  await rm(DEFUNCT_KEYS, { force: true });

  // --- and finally, the value-level check ----------------------------------
  //
  // Last, deliberately: it sweeps public/ as it now stands, after this run has
  // written and deleted everything it is going to.

  const swept = await sweepForPasswords(manifest);

  const clasped = wallEntries.filter((entry) => entry.protected === true).length;
  const dockets = wallEntries.filter((entry) => entry.itemType === 'in-transit').length;

  console.log(
    `[build-wall] wall.json: ${wallEntries.length - dockets} piece(s) of mail and ` +
      `${dockets} in-transit docket(s)`,
  );
  console.log(`[build-wall] ${clasped} of them clasped, each with a published hint`);
  console.log(
    swept === 0
      ? '[build-wall] no passwords in the manifest, so nothing to sweep for'
      : `[build-wall] no password is written down outside content/ (${swept} files read)`,
  );
}

main().catch((err) => {
  console.error('[build-wall] failed:', err.message ?? err);
  process.exitCode = 1;
});
