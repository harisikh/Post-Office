#!/usr/bin/env node
/**
 * verify-dist.mjs
 * ---------------------------------------------------------------------------
 * Runs after `vite build`, against the literal bytes that are about to become
 * the live site. It is the last gate.
 *
 * preflight.mjs asks "are the inputs sane". This asks the only question that
 * finally matters — "is anything in this folder something she is not supposed
 * to be able to read".
 *
 * It re-checks things that tools/build-wall.mjs already checks, on purpose.
 * Those checks run against the objects build-wall is holding in memory; these
 * run against the file on disk, after Vite has copied public/ into dist/. The
 * duplication is the point: a check that shares its assumptions with the code
 * it is checking is not an independent check.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS FILE STOPPED CHECKING, AND WHY.
 *
 * Three of its checks were about dates, and dates are gone (BRIEF §0):
 *
 *   · that no unrevealed envelope appeared in wall.json
 *   · that no key was in keys.json before its unlocksAt had passed
 *   · that every key whose unlocksAt HAD passed was present
 *
 * The first two guarded against publishing something early. Nothing is withheld
 * any more, so there is nothing to publish early. The third has been kept in
 * spirit and generalised: every item must have a key, because an envelope that
 * offers to open and then cannot is still the worst outcome available.
 *
 * A fourth is gone with the decoys: the folder used to hold exactly 120 blobs,
 * all of one size, so that a listing could not say how many were real. It now
 * holds one blob per item and says so plainly.
 *
 * THE PLAINTEXT SWEEP survives untouched and is the reason to keep this file at
 * all. It takes the real bodies — decrypted here, in memory — and searches
 * every byte of dist/ for them. If any fragment appears anywhere in the
 * deployable folder, in any file, for any reason, the build dies. That covers
 * failures nothing else in this project would catch: a stale public/letters/
 * that survived, a source map with a fixture in it, a letter pasted into a
 * component during debugging, an asset inlined by a future build tool. It never
 * prints the fragment it matched — only which file matched.
 */

import { readFile, readdir, stat } from 'node:fs/promises';
import { createDecipheriv } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const DIST = path.join(root, 'dist');
const SOURCE_MANIFEST = path.join(root, 'content/manifest.source.json');
const SEALED_DIR = path.join(root, 'public/sealed');

/** Must match the whitelist in tools/build-wall.mjs. */
const ALLOWED = new Set(['blob', 'slot', 'seed', 'label', 'heart']);

const problems = [];
const fail = (message) => problems.push(message);

const ref = (blob) => `blob ${String(blob).slice(0, 8)}…`;

function decrypt(file, keyB64) {
  const raw = Buffer.from(file.ct, 'base64');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    Buffer.from(keyB64, 'base64'),
    Buffer.from(file.iv, 'base64'),
  );
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return JSON.parse(
    Buffer.concat([
      decipher.update(raw.subarray(0, raw.length - 16)),
      decipher.final(),
    ]).toString('utf8'),
  );
}

/** Every file under dist/, recursively. */
async function walk(dir) {
  const found = [];
  for (const name of await readdir(dir)) {
    const full = path.join(dir, name);
    if ((await stat(full)).isDirectory()) found.push(...(await walk(full)));
    else found.push(full);
  }
  return found;
}

async function main() {
  const manifest = JSON.parse(await readFile(SOURCE_MANIFEST, 'utf-8'));
  const expectedBlobs = new Set(manifest.map((entry) => entry.blob));

  // --- 1. dist/wall.json publishes nothing but the whitelist ---------------

  const wall = JSON.parse(await readFile(path.join(DIST, 'wall.json'), 'utf-8'));

  if (!Array.isArray(wall) || wall.length === 0) {
    fail('dist/wall.json is missing or empty — the deployed wall would have no envelopes');
  }

  for (const entry of wall) {
    for (const key of Object.keys(entry)) {
      if (!ALLOWED.has(key)) {
        fail(`dist/wall.json: ${ref(entry.blob)} carries "${key}", which is not published`);
      }
    }

    if (!expectedBlobs.has(entry.blob)) {
      fail(`dist/wall.json: ${ref(entry.blob)} is not in the manifest`);
    }
  }

  if (wall.length !== manifest.length) {
    fail(`dist/wall.json has ${wall.length} entries, expected ${manifest.length}`);
  }

  // --- 2. dist/keys.json holds exactly one key per item --------------------
  //
  // Both directions are failures and only one of them is visible. A key for
  // something that is not on the wall is clutter. An item with NO key is an
  // envelope that looks openable and then refuses, and she has no way to tell
  // that apart from the site being broken — because it is.

  const keys = JSON.parse(await readFile(path.join(DIST, 'keys.json'), 'utf-8'));

  for (const blob of Object.keys(keys)) {
    if (!expectedBlobs.has(blob)) {
      fail(`dist/keys.json: ${ref(blob)} is published but is not in the manifest`);
    }
  }

  for (const blob of expectedBlobs) {
    if (!(blob in keys)) fail(`dist/keys.json: ${ref(blob)} has no key and could not be opened`);
  }

  // --- 3. the deployed blobs are the repo's blobs, one per item ------------

  const repoBlobs = (await readdir(SEALED_DIR)).filter((n) => n.endsWith('.json')).sort();
  const distBlobs = (await readdir(path.join(DIST, 'sealed')))
    .filter((n) => n.endsWith('.json'))
    .sort();

  if (distBlobs.length !== manifest.length) {
    fail(`dist/sealed/ holds ${distBlobs.length} blobs, expected ${manifest.length}`);
  }
  if (repoBlobs.join('\n') !== distBlobs.join('\n')) {
    fail('dist/sealed/ is not the same set of files as public/sealed/');
  }

  /* Byte-identical, not merely same-named. Vite copies public/ into dist/ and
   * this is the check that it copied rather than transformed. */
  const sizes = new Set();
  const repoSet = new Set(repoBlobs);
  for (const name of distBlobs) {
    /* A file in dist/sealed that is not in public/sealed has no repo copy to
     * compare against. Reported, not thrown — an unhandled ENOENT here would
     * end the run before the plaintext sweep below ever got to look. */
    if (!repoSet.has(name)) {
      fail(`dist/sealed/ contains "${name}", which is not in public/sealed/`);
      continue;
    }

    const inRepo = await readFile(path.join(SEALED_DIR, name));
    const inDist = await readFile(path.join(DIST, 'sealed', name));
    if (!inRepo.equals(inDist)) fail(`dist/sealed/${name.slice(0, 8)}… differs from the repo copy`);
    sizes.add(inDist.length);
  }

  // --- 4. the plaintext sweep ----------------------------------------------

  const files = await walk(DIST);

  /* One distinctive fragment per item, taken from the middle of the body so it
   * misses any shared opening line. Never printed. */
  const fragments = [];
  for (const entry of manifest) {
    const blobFile = JSON.parse(
      await readFile(path.join(SEALED_DIR, `${entry.blob}.json`), 'utf-8'),
    );
    const body = decrypt(blobFile, entry.key).body;
    const clean = body.replace(/\s+/g, ' ').trim();
    const width = Math.min(40, clean.length);
    const start = Math.max(0, Math.floor((clean.length - width) / 2));
    fragments.push({ blob: entry.blob, text: clean.slice(start, start + width) });
  }

  for (const file of files) {
    const text = await readFile(file, 'utf-8').catch(() => null);
    if (text === null) continue;
    const normalised = text.replace(/\s+/g, ' ');

    for (const fragment of fragments) {
      if (fragment.text.length >= 12 && normalised.includes(fragment.text)) {
        /*
         * "matches", not "is". Several letters share long runs of phrasing, so
         * one leaked file can match more than one blob and the named blob is
         * not necessarily the leaked one. The build fails either way, which is
         * the only part that has to be exactly right.
         */
        fail(
          `PLAINTEXT LEAK: ${path.relative(DIST, file)} contains letter text in the ` +
            `clear (matches ${ref(fragment.blob)})`,
        );
      }
    }
  }

  // --- 5. the base path, which can only be wrong in production -------------

  const html = await readFile(path.join(DIST, 'index.html'), 'utf-8');
  const expected = '/Post-Office/';
  if (!html.includes(`src="${expected}`) && !html.includes(`href="${expected}`)) {
    fail(
      `dist/index.html does not reference assets under "${expected}" — ` +
        `check "base" in vite.config.ts. This deploys as a blank white page with no error.`,
    );
  }

  // --- verdict -------------------------------------------------------------

  if (problems.length > 0) {
    console.error(`[verify-dist] FAILED — ${problems.length} problem(s):`);
    for (const problem of problems) console.error(`  · ${problem}`);
    process.exit(1);
  }

  console.log(`[verify-dist] wall.json: ${wall.length} envelopes, all on the whitelist`);
  console.log(`[verify-dist] keys.json: ${Object.keys(keys).length} keys, one per item`);
  console.log(`[verify-dist] sealed: ${distBlobs.length} blobs, identical to the repo`);
  console.log(`[verify-dist] distinct blob sizes: ${[...sizes].sort((a, b) => a - b).join(', ')}`);
  console.log(`[verify-dist] no letter body appears in plaintext anywhere in dist/`);
  console.log(`[verify-dist] assets are served from ${expected}`);
}

main().catch((err) => {
  console.error('[verify-dist] failed:', err.message);
  process.exitCode = 1;
});
