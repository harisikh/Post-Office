#!/usr/bin/env node
/**
 * preflight.mjs
 * ---------------------------------------------------------------------------
 * Checks the private manifest against the sealed blobs before anything is
 * built. Its whole job is to turn every quiet failure in this pipeline into a
 * loud one.
 *
 * WHY THIS FILE STILL EXISTS.
 *
 * It was written for CI. A nightly GitHub Action materialised the manifest from
 * a repository secret and built the site with nobody watching, so every failure
 * mode below was one that produced a SUCCESSFUL GREEN BUILD and deployed a
 * broken site. That Action is gone (BRIEF §0) and publishing is a manual commit
 * and redeploy again.
 *
 * The failures did not go anywhere, though. They just have someone in front of
 * them now:
 *
 *   - the manifest is missing     → build-wall.mjs throws ENOENT, which is at
 *                                   least loud, but says nothing useful
 *   - the manifest is not JSON    → throws deep inside JSON.parse
 *   - the manifest is `[]`        → SILENT. wall.json is `[]`, the build
 *                                   succeeds, and the site is a wall of empty
 *                                   pigeonholes with no error anywhere.
 *   - a key does not open its blob → SILENT AND WORSE. wall.json is correct,
 *                                   the site looks perfect, and every envelope
 *                                   she taps fails to open.
 *
 * That last one is the reason this file decrypts. Checking that a password is a
 * non-empty string proves nothing; the only proof that a key belongs to the
 * blob it names is using it.
 *
 * ---------------------------------------------------------------------------
 * WHAT THE PASSWORD MODEL ADDED HERE.
 *
 * Three new ways to be quietly wrong, all of them invisible in the browser:
 *
 *   · A PROTECTED ITEM THAT OPENS WITH THE SITE KEY. The wall draws a clasp,
 *     the browser asks for a password, and the item is readable by anyone who
 *     never answers. Nothing about the site looks wrong. This is checked by
 *     attempting exactly that and requiring it to fail.
 *
 *   · A CHANGED PASSWORD THAT WAS NEVER RE-SEALED. The manifest says one word,
 *     the blob was encrypted under another, and the word I would give her opens
 *     nothing. There is no message the site could show for this — a wrong
 *     password is silent by design (BRIEF §8.1) — so a real password failure
 *     and a typo are the same experience for her. Only this check separates
 *     them, and only before it ships.
 *
 *   · A PASSWORD SITTING IN public/. Swept by tools/build-wall.mjs at publish
 *     time and by tools/verify-dist.mjs against the built output. Not repeated
 *     here; this file's job is the manifest and the blobs.
 *
 * NOTHING DECRYPTED HERE IS EVER PRINTED, and neither is any password. The
 * plaintext is parsed to confirm it is a well-formed payload and then dropped.
 * Failures are reported by blob-id prefix, never by id, label, hint or content.
 */

import { readFile, readdir } from 'node:fs/promises';
import { createDecipheriv } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { deriveKey, isKeyMaterial, readSiteKey } from './keys.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const SOURCE_MANIFEST = path.join(root, 'content/manifest.source.json');
const SEALED_DIR = path.join(root, 'public/sealed');

/**
 * Fields without which an item cannot be published or drawn.
 *
 * `key` has left this list, and that is the password model in one line: there
 * is no per-item key any more. An unprotected item is opened by the one site
 * key, and a protected item's key does not exist until she types the word.
 */
const REQUIRED = ['id', 'slot', 'blob', 'seed'];

const problems = [];
function fail(message) {
  problems.push(message);
}

/** A short, non-identifying handle for error messages. */
const ref = (blob) => (typeof blob === 'string' ? `blob ${blob.slice(0, 8)}…` : 'an entry');

/**
 * Decrypts a blob with a key, and answers only whether it worked.
 *
 * The payload is parsed to confirm the shape and then dropped on the floor
 * unread. Nothing in this file ever holds a letter body for longer than the
 * expression it appears in.
 */
function decrypts(file, key) {
  if (key.length !== 32) return false;

  try {
    const raw = Buffer.from(file.ct, 'base64');
    if (raw.length < 17) return false;

    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(file.iv, 'base64'));
    decipher.setAuthTag(raw.subarray(raw.length - 16));
    const plaintext = Buffer.concat([
      decipher.update(raw.subarray(0, raw.length - 16)),
      decipher.final(),
    ]).toString('utf8');

    const payload = JSON.parse(plaintext);
    return typeof payload.body === 'string' && payload.body.length > 0;
  } catch {
    return false;
  }
}

async function main() {
  // --- 1. the manifest exists and is JSON ---------------------------------

  let raw;
  try {
    raw = await readFile(SOURCE_MANIFEST, 'utf-8');
  } catch {
    console.error(
      '[preflight] content/manifest.source.json is not on disk.\n' +
        '           It is gitignored, so a fresh checkout will not have it — restore it\n' +
        '           from your offline backup, alongside content/letters/ and\n' +
        '           content/site.key.',
    );
    process.exit(1);
  }

  if (raw.trim() === '') {
    console.error('[preflight] the manifest is empty.');
    process.exit(1);
  }

  let manifest;
  try {
    manifest = JSON.parse(raw);
  } catch (err) {
    console.error(`[preflight] the manifest is not valid JSON: ${err.message}`);
    process.exit(1);
  }

  if (!Array.isArray(manifest)) {
    console.error('[preflight] the manifest must be a JSON array. Got ' + typeof manifest + '.');
    process.exit(1);
  }

  /*
   * An empty manifest is perfectly valid JSON, breaks nothing downstream, and
   * deploys a wall with nothing on it.
   */
  if (manifest.length === 0) {
    console.error(
      '[preflight] the manifest is an empty array — there is no mail in it.\n' +
        '           Refusing to build a site with an empty wall.',
    );
    process.exit(1);
  }

  // --- 2. the site key ------------------------------------------------------
  //
  // Every unprotected item on the wall is encrypted under it, and it is not in
  // the repository. A checkout without it can build a site in which nothing at
  // all opens, and the only symptom is envelopes that refuse.

  const siteKeyB64 = await readSiteKey();

  if (siteKeyB64 === null) {
    console.error(
      '[preflight] content/site.key is not on disk.\n' +
        '           It is gitignored, like the manifest — restore it from your offline\n' +
        '           backup. Every unprotected item is encrypted under it, and without it\n' +
        '           nothing on the wall can be opened or re-sealed.',
    );
    process.exit(1);
  }

  if (!isKeyMaterial(siteKeyB64)) {
    console.error('[preflight] content/site.key is not a base64 AES-256 key (32 bytes).');
    process.exit(1);
  }

  const siteKey = Buffer.from(siteKeyB64, 'base64');

  // --- 3. every entry is complete and well-formed -------------------------

  const seenBlobs = new Set();
  const seenSlots = new Set();

  for (const entry of manifest) {
    for (const field of REQUIRED) {
      if (entry[field] === undefined || entry[field] === null || entry[field] === '') {
        fail(`${ref(entry.blob)} is missing "${field}"`);
      }
    }

    if (typeof entry.seed !== 'string' || !/^[0-9a-f]{16}$/.test(entry.seed)) {
      fail(`${ref(entry.blob)} has a missing or malformed seed`);
    }

    /*
     * 'heart' is the only category left. Time and Surprise are gone (BRIEF §0)
     * and an ordinary letter simply carries no category at all, so the field is
     * optional — but a value other than 'heart' is a leftover from the old
     * design and would silently fail to mean anything.
     */
    if (entry.category !== undefined && entry.category !== 'heart') {
      fail(`${ref(entry.blob)} has an unknown category — only "heart" survives`);
    }

    /* A Heart Letter without a label renders as a blank face on the wall. */
    if (entry.category === 'heart' && typeof entry.label !== 'string') {
      fail(`${ref(entry.blob)} is a Heart Letter with no label`);
    }

    /*
     * A LEFTOVER KEY IN THE MANIFEST.
     *
     * Every entry used to carry one. Nothing does now, and tools/seal.mjs
     * deletes the field on every run — so one that is still here means the
     * manifest predates the password model and has not been re-sealed since.
     * Its blobs are therefore also from before the split, which means nothing
     * on the wall opens.
     */
    if (entry.key !== undefined) {
      fail(
        `${ref(entry.blob)} still carries a per-item "key". That field was removed by the ` +
          `password model — run "npm run seal" to re-seal under the new key paths.`,
      );
    }

    /* ---- the clasp, the hint, and the word ------------------------------ */

    if (entry.protected !== undefined && typeof entry.protected !== 'boolean') {
      fail(`${ref(entry.blob)} has a "protected" that is not true or false`);
    }

    if (entry.protected === true) {
      if (typeof entry.password !== 'string' || entry.password.trim() === '') {
        fail(`${ref(entry.blob)} is protected but has no password — nothing could open it`);
      }
      if (typeof entry.hint !== 'string' || entry.hint.trim() === '') {
        fail(`${ref(entry.blob)} is protected but has no hint — she would have nothing to go on`);
      }
      /*
       * BRIEF §8.1 asks for short single words, five or six letters, because
       * that is what keeps the stamp-wheel a stamp-wheel rather than a dial you
       * type on. This warns rather than fails: it is a design constraint on the
       * device that has not been built yet, and a seven-letter word is not a
       * broken site. It will start mattering the session the wheels appear.
       */
      const word = typeof entry.password === 'string' ? entry.password.trim() : '';
      if (word.length > 6 || /\s/.test(word)) {
        console.warn(
          `[preflight] warning: ${ref(entry.blob)} has a password that is long or has a space ` +
            `in it. BRIEF §8.1 wants five or six letters, one word — the stamp-wheel needs ` +
            `one wheel per letter.`,
        );
      }
    } else {
      if (entry.password !== undefined) {
        fail(`${ref(entry.blob)} has a password but is not marked protected — the word does nothing`);
      }
      if (entry.hint !== undefined) {
        fail(`${ref(entry.blob)} has a hint but is not protected — there is nothing to hint at`);
      }
    }

    if (seenBlobs.has(entry.blob)) fail(`${ref(entry.blob)} appears twice`);
    seenBlobs.add(entry.blob);

    /* Two items in one pigeonhole means one of them is invisible. */
    if (seenSlots.has(entry.slot)) fail(`two items claim the same slot`);
    seenSlots.add(entry.slot);
  }

  // --- 4. the manifest matches the blobs on disk --------------------------

  let onDisk;
  try {
    onDisk = (await readdir(SEALED_DIR)).filter((name) => name.endsWith('.json'));
  } catch {
    console.error('[preflight] public/sealed/ is missing from the checkout.');
    process.exit(1);
  }

  /*
   * One blob per item, and no others. There used to be 120 of these regardless
   * of how many were real, because the extras were decoys hiding the count.
   * With the decoys gone the folder is exactly the manifest, and an orphan is a
   * file tools/seal.mjs should have removed.
   */
  if (onDisk.length !== manifest.length) {
    fail(
      `public/sealed/ holds ${onDisk.length} blobs but the manifest has ${manifest.length} ` +
        `entries — run "npm run seal" to bring them back into step`,
    );
  }

  const diskSet = new Set(onDisk.map((name) => name.slice(0, -5)));
  let decryptFailures = 0;
  let clasped = 0;
  let open = 0;

  for (const entry of manifest) {
    if (!diskSet.has(entry.blob)) {
      fail(`${ref(entry.blob)} names a sealed file that is not in public/sealed/`);
      continue;
    }

    const file = JSON.parse(await readFile(path.join(SEALED_DIR, `${entry.blob}.json`), 'utf-8'));
    const hasKdf = file.kdf !== undefined && file.kdf !== null;

    /*
     * THE BLOB AND THE MANIFEST MUST AGREE ABOUT WHICH SIDE OF THE SPLIT THIS
     * ITEM IS ON. They can disagree in both directions and both are bad:
     *
     *   manifest says protected, blob has no salt  → sealed under the site key.
     *     The clasp is drawn, the password is asked for, and it protects
     *     nothing. This is the dangerous direction.
     *
     *   manifest says open, blob has a salt        → sealed under a password
     *     that the manifest no longer holds. Nobody can ever open it.
     */
    if (entry.protected === true && !hasKdf) {
      fail(
        `${ref(entry.blob)}: the manifest says it is protected but its blob was sealed under ` +
          `the site key. Anyone who loads the page can read it. Run "npm run seal".`,
      );
      continue;
    }
    if (entry.protected !== true && hasKdf) {
      fail(
        `${ref(entry.blob)}: its blob is password-sealed but the manifest has no password ` +
          `for it. Nothing can open it. Run "npm run seal".`,
      );
      continue;
    }

    if (hasKdf) {
      clasped += 1;

      /* The word in the manifest is the word that opens the blob. */
      if (!decrypts(file, deriveKey(entry.password, file.kdf.salt))) {
        decryptFailures += 1;
        fail(
          `${ref(entry.blob)}: its password does not open its blob — the manifest and ` +
            `public/sealed/ have drifted apart`,
        );
      }

      /* And the site key does not. This is the attack, run against itself. */
      if (decrypts(file, siteKey)) {
        fail(
          `${ref(entry.blob)}: IS CLASPED BUT THE SITE KEY OPENS IT. Its password protects ` +
            `nothing. Run "npm run seal".`,
        );
      }
    } else {
      open += 1;

      if (!decrypts(file, siteKey)) {
        decryptFailures += 1;
        fail(
          `${ref(entry.blob)}: the site key does not open its blob — either content/site.key ` +
            `is the wrong one, or the blob predates it. Run "npm run seal".`,
        );
      }
    }
  }

  if (decryptFailures > 0) {
    fail(
      `${decryptFailures} blob(s) could not be opened by the key that is supposed to open ` +
        `them. Run "npm run seal".`,
    );
  }

  // --- verdict -------------------------------------------------------------

  if (problems.length > 0) {
    console.error(`[preflight] FAILED — ${problems.length} problem(s):`);
    for (const problem of problems) console.error(`  · ${problem}`);
    process.exit(1);
  }

  console.log('[preflight] manifest parsed, every entry complete');
  console.log(`[preflight] ${open} item(s) open under the site key, verified`);
  console.log(`[preflight] ${clasped} clasped item(s) open under their password and NOT under`);
  console.log('[preflight] the site key — both directions verified');
  console.log(`[preflight] ${manifest.length} envelope(s) will be on the wall`);
}

main().catch((err) => {
  console.error('[preflight] failed:', err.message);
  process.exitCode = 1;
});
