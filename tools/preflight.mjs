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
 *   - a key does not match its blob → SILENT AND WORSE. wall.json is correct,
 *                                   keys.json is full, the site looks perfect,
 *                                   and every envelope she taps fails to open.
 *
 * That last one is the reason this file decrypts. Checking that a key is a
 * 44-character base64 string proves nothing; the only proof that a key belongs
 * to the blob it names is using it.
 *
 * It used to be a near-certainty that this meant a stale CI secret. It no
 * longer can — there is no secret. What it means now is that the manifest and
 * public/sealed/ have drifted apart: an older manifest restored over a newer
 * one, a blob edited by hand, a half-finished seal. The fix is the same either
 * way, and it is `npm run seal`.
 *
 * NOTHING DECRYPTED HERE IS EVER PRINTED. The plaintext is parsed to confirm it
 * is a well-formed payload and then dropped. Failures are reported by blob-id
 * prefix, never by id, label or content.
 */

import { readFile, readdir } from 'node:fs/promises';
import { createDecipheriv } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const SOURCE_MANIFEST = path.join(root, 'content/manifest.source.json');
const SEALED_DIR = path.join(root, 'public/sealed');

/** Fields without which an item cannot be published or drawn. */
const REQUIRED = ['id', 'slot', 'blob', 'seed', 'key'];

const problems = [];
function fail(message) {
  problems.push(message);
}

/** A short, non-identifying handle for error messages. */
const ref = (blob) => (typeof blob === 'string' ? `blob ${blob.slice(0, 8)}…` : 'an entry');

function decrypts(file, keyB64) {
  const key = Buffer.from(keyB64, 'base64');
  if (key.length !== 32) return false;

  const iv = Buffer.from(file.iv, 'base64');
  const raw = Buffer.from(file.ct, 'base64');
  if (raw.length < 17) return false;

  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(raw.subarray(raw.length - 16));
    const plaintext = Buffer.concat([
      decipher.update(raw.subarray(0, raw.length - 16)),
      decipher.final(),
    ]).toString('utf8');

    /* Parsed to confirm the shape, then dropped on the floor unread. */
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
        '           from your offline backup, alongside content/letters/.',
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

  // --- 2. every entry is complete and well-formed -------------------------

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

    if (seenBlobs.has(entry.blob)) fail(`${ref(entry.blob)} appears twice`);
    seenBlobs.add(entry.blob);

    /* Two items in one pigeonhole means one of them is invisible. */
    if (seenSlots.has(entry.slot)) fail(`two items claim the same slot`);
    seenSlots.add(entry.slot);
  }

  // --- 3. the manifest matches the blobs on disk --------------------------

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

  for (const entry of manifest) {
    if (!diskSet.has(entry.blob)) {
      fail(`${ref(entry.blob)} names a sealed file that is not in public/sealed/`);
      continue;
    }

    const file = JSON.parse(await readFile(path.join(SEALED_DIR, `${entry.blob}.json`), 'utf-8'));

    if (!decrypts(file, entry.key)) {
      decryptFailures++;
      fail(`${ref(entry.blob)}: its key does not decrypt its blob`);
    }
  }

  if (decryptFailures > 0) {
    fail(
      `${decryptFailures} key(s) do not match the blobs on disk — the manifest and ` +
        `public/sealed/ have drifted apart. Run "npm run seal".`,
    );
  }

  // --- verdict -------------------------------------------------------------

  if (problems.length > 0) {
    console.error(`[preflight] FAILED — ${problems.length} problem(s):`);
    for (const problem of problems) console.error(`  · ${problem}`);
    process.exit(1);
  }

  console.log(`[preflight] manifest parsed, every entry complete`);
  console.log(`[preflight] every key verified against its blob`);
  console.log(`[preflight] ${manifest.length} envelope(s) will be on the wall`);
}

main().catch((err) => {
  console.error('[preflight] failed:', err.message);
  process.exitCode = 1;
});
