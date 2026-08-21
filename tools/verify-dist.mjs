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
 * THE FOUR CHECKS, UNDER THE PASSWORD MODEL.
 *
 * 1. THE PLAINTEXT SWEEP, unchanged and still the reason to keep this file at
 *    all. It takes the real bodies — decrypted here, in memory — and searches
 *    every byte of dist/ for them. If any fragment appears anywhere in the
 *    deployable folder, in any file, for any reason, the build dies. That
 *    covers failures nothing else in this project would catch: a stale
 *    public/letters/ that survived, a source map with a fixture in it, a letter
 *    pasted into a component during debugging, an asset inlined by a future
 *    build tool. It never prints the fragment it matched — only which file.
 *
 * 2. NO PASSWORD APPEARS ANYWHERE IN dist/. New. build-wall.mjs runs the same
 *    sweep over public/; this one runs over the built output, which is a
 *    different set of bytes — it includes the bundled JavaScript, and the
 *    bundled JavaScript is where a password would end up if one were ever
 *    hard-coded into a component or a fixture during a debugging session.
 *
 * 3. EVERY PROTECTED BLOB REFUSES THE SITE KEY. New, and the one that proves
 *    the two key paths are actually two. If a protected item ever sealed under
 *    the site key by mistake — a `protected` flag lost in an edit, a bad branch
 *    in seal.mjs — nothing else in the project would notice. The wall would
 *    still draw a clasp, the browser would still ask for a password, and the
 *    item would still open... for anyone who loaded the page and skipped the
 *    question, because the bundled site key would decrypt it. This check
 *    attempts exactly that attack and requires it to fail.
 *
 * 4. THE BASE PATH, which can only be wrong in production.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT CAN CHECK DEPENDS ON WHERE IT RUNS, AND IT SAYS SO.
 *
 * This is both a local gate and the CI deploy gate
 * (.github/workflows/deploy.yml), and the two have different things on disk.
 *
 *   LOCAL — content/manifest.source.json is present, so the passwords are
 *   available and every check above runs at full strength. Protected items are
 *   decrypted with keys derived from their real passwords, so the plaintext
 *   sweep covers the whole wall.
 *
 *   CI — the manifest is not there and never will be; there is no secret
 *   carrying it, on purpose (see the note in .gitignore). Check 2 cannot run at
 *   all, because CI does not know what the passwords are. Check 1 covers only
 *   the unprotected items, whose keys come from the site key. Check 3 runs at
 *   full strength, because it needs nothing but the site key.
 *
 * The site key itself reaches CI through the POST_OFFICE_SITE_KEY repository
 * secret. Without it there is no way to run any of this — and no way to build a
 * working site either, so a missing key is a build failure long before it is a
 * verification failure. See tools/keys.mjs and README, "The site key".
 *
 * Which mode a run used is printed as the first line of output. Read it.
 */

import { readFile, readdir, stat } from 'node:fs/promises';
import { createDecipheriv } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SITE_KEY_ENV,
  deriveKey,
  isKeyMaterial,
  readSiteKey,
  sweepable,
} from './keys.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const DIST = path.join(root, 'dist');
const SOURCE_MANIFEST = path.join(root, 'content/manifest.source.json');
const SEALED_DIR = path.join(root, 'public/sealed');

/** Must match the whitelist in tools/build-wall.mjs. */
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

/** BRIEF §16. Absent means 'letter'; see itemTypeOf in src/data/types.ts. */
const typeOf = (entry) => entry.itemType ?? 'letter';

/**
 * WHAT AN IN-TRANSIT DOCKET IS ALLOWED TO PUBLISH, AND IT IS THREE FIELDS.
 *
 * BRIEF §7 gives a card no date and no name, and §16 allows the entry nothing
 * beyond its type and its slot. This is the last gate before it ships, and it
 * is checked as a CLOSED set rather than against the whitelist above: every
 * other field on that list — a label, a hint, a clasp — would be the card
 * announcing what is coming, which is the one thing a promise must not do.
 */
const DOCKET_FIELDS = new Set(['slot', 'itemType', 'seed']);

const problems = [];
const fail = (message) => problems.push(message);

const ref = (blob) => `blob ${String(blob).slice(0, 8)}…`;

/**
 * Decrypts one blob file with one key, or returns null.
 *
 * Returning null rather than throwing is what makes check 3 expressible: "this
 * must not decrypt" is an ordinary value to test, not an exception to catch in
 * the middle of a loop.
 */
function decrypt(file, key) {
  try {
    const raw = Buffer.from(file.ct, 'base64');
    if (raw.length < 17) return null;

    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(file.iv, 'base64'));
    decipher.setAuthTag(raw.subarray(raw.length - 16));
    const plaintext = Buffer.concat([
      decipher.update(raw.subarray(0, raw.length - 16)),
      decipher.final(),
    ]).toString('utf8');

    const payload = JSON.parse(plaintext);
    return typeof payload.body === 'string' ? payload : null;
  } catch {
    /* AES-GCM is authenticated. A wrong key and a corrupt file fail here
     * identically, which is exactly what the browser sees too. */
    return null;
  }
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

/**
 * The private manifest, or null when it is not on disk.
 *
 * The ONLY source of passwords, deliberately. There is no fallback and there
 * must not be one: a fallback for passwords would be a file somewhere holding
 * passwords, which is the entire thing BRIEF §8.1 forbids.
 */
async function loadManifest() {
  try {
    return JSON.parse(await readFile(SOURCE_MANIFEST, 'utf-8'));
  } catch {
    return null;
  }
}

async function main() {
  const siteKeyB64 = await readSiteKey();

  if (siteKeyB64 === null || !isKeyMaterial(siteKeyB64)) {
    console.error(
      '[verify-dist] no usable site key.\n' +
        '              Locally: content/site.key should be there — restore it from your\n' +
        `              offline backup. In CI: set the ${SITE_KEY_ENV} repository secret.\n` +
        '              Without it, nothing in dist/ can be opened and nothing can be checked.',
    );
    process.exit(1);
  }

  const siteKey = Buffer.from(siteKeyB64, 'base64');
  const manifest = await loadManifest();
  const mode =
    manifest === null
      ? 'CI (no manifest on disk — passwords unavailable, unprotected items only)'
      : 'local (the private manifest, every check at full strength)';

  /* Ground truth for "what blobs should exist" — the committed sealed
   * directory, not the manifest. It is identical in both places, and it is a
   * more fundamental ground truth than the manifest was ever asked to be here;
   * preflight.mjs (local only) is what independently confirms the two agree. */
  const repoBlobs = (await readdir(SEALED_DIR)).filter((n) => n.endsWith('.json')).sort();
  const expectedBlobs = new Set(repoBlobs.map((n) => n.slice(0, -5)));

  // --- 1. dist/wall.json publishes nothing but the whitelist ---------------

  const wall = JSON.parse(await readFile(path.join(DIST, 'wall.json'), 'utf-8'));

  if (!Array.isArray(wall) || wall.length === 0) {
    fail('dist/wall.json is missing or empty — the deployed wall would have no envelopes');
  }

  /* Counted separately, because a docket seals nothing and so has no blob to
   * match against public/sealed/. */
  let dockets = 0;

  for (const entry of wall) {
    for (const key of Object.keys(entry)) {
      if (!ALLOWED.has(key)) {
        fail(`dist/wall.json: ${ref(entry.blob)} carries "${key}", which is not published`);
      }
    }

    /* ---- the in-transit docket (BRIEF §7) ------------------------------ */

    if (typeOf(entry) === 'in-transit') {
      dockets += 1;

      const extra = Object.keys(entry).filter((key) => !DOCKET_FIELDS.has(key));
      if (extra.length > 0) {
        fail(
          `dist/wall.json: the docket in slot ${entry.slot} publishes ${extra.join(', ')}. ` +
            `A card says nothing about what is coming — no date and no name (BRIEF §7).`,
        );
      }

      /* Nothing below applies: it has no blob, no clasp and no contents. */
      continue;
    }

    /*
     * `itemType` says what is standing in the box, and the browser cannot draw
     * a wall without it — a cassette and a bouquet are not envelope-shaped. It
     * is published on purpose and is not a secret under BRIEF §8, which
     * narrowed what is protected to what is written or recorded INSIDE a piece
     * of mail. What is checked is that it is one of the four kinds, so a typo
     * in the manifest cannot ship as an item the wall has no drawing for.
     */
    if (!['letter', 'bouquet', 'tape', 'disc'].includes(typeOf(entry))) {
      fail(`dist/wall.json: ${ref(entry.blob)} publishes an unknown itemType`);
    }

    if (!expectedBlobs.has(entry.blob)) {
      fail(`dist/wall.json: ${ref(entry.blob)} is not in public/sealed/`);
    }

    /*
     * A clasp with nothing written beside it. She would see that an envelope
     * is locked, have no way to learn what it wants, and no way to tell that
     * apart from me having written a cruel one — BRIEF §8.1 gives every
     * protected item a hint.
     */
    if (entry.protected === true && typeof entry.hint !== 'string') {
      fail(`dist/wall.json: ${ref(entry.blob)} is clasped but publishes no hint`);
    }
    if (entry.protected !== undefined && entry.protected !== true) {
      fail(`dist/wall.json: ${ref(entry.blob)} publishes a non-true "protected"`);
    }

    /*
     * THE WHEEL COUNT, WHICH IS THE PASSWORD'S LENGTH.
     *
     * Published deliberately — a stamp-wheel has as many wheels as the word has
     * letters and there is no honest way to hide that. See the long note in
     * tools/build-wall.mjs. What is checked here is that it is a length and
     * only a length.
     *
     * A clasped item without one would build a machine with no wheels at all,
     * which is an envelope nobody can ever open. And the ceiling is BRIEF
     * §8.1's own rule: passwords are short single words, five or six letters.
     * A twelve-wheel machine would not fit across a phone and would mean the
     * brief had been quietly broken somewhere upstream in the manifest.
     */
    if (entry.protected === true) {
      if (!Number.isInteger(entry.wheels) || entry.wheels < 3 || entry.wheels > 8) {
        fail(
          `dist/wall.json: ${ref(entry.blob)} is clasped but publishes ` +
            `wheels=${JSON.stringify(entry.wheels)} — expected a word length of 3 to 8`,
        );
      }
    } else if (entry.wheels !== undefined) {
      fail(`dist/wall.json: ${ref(entry.blob)} is not clasped but publishes "wheels"`);
    }
  }

  /*
   * The dockets are subtracted before the count is compared. They are entries
   * on the wall with no sealed payload behind them, so a wall of sixteen items
   * and twelve promises legitimately has twenty-eight entries and sixteen
   * blobs.
   */
  if (wall.length - dockets !== expectedBlobs.size) {
    fail(
      `dist/wall.json has ${wall.length - dockets} piece(s) of mail (plus ${dockets} ` +
        `docket(s)), expected ${expectedBlobs.size}`,
    );
  }

  // --- 2. keys.json must not exist -----------------------------------------
  //
  // The file the password model replaced. If a stale one survived into dist/ it
  // would be a published map of dead keys that looks exactly like a live one,
  // and the first thing anyone reading the repository would try.

  const distTop = await readdir(DIST);
  if (distTop.includes('keys.json')) {
    fail('dist/keys.json exists. The per-item key map was removed by the password model.');
  }

  // --- 3. the deployed blobs are the repo's blobs, one per item ------------

  const distBlobs = (await readdir(path.join(DIST, 'sealed')))
    .filter((n) => n.endsWith('.json'))
    .sort();

  if (distBlobs.length !== expectedBlobs.size) {
    fail(`dist/sealed/ holds ${distBlobs.length} blobs, expected ${expectedBlobs.size}`);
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
     * end the run before the sweeps below ever got to look. */
    if (!repoSet.has(name)) {
      fail(`dist/sealed/ contains "${name}", which is not in public/sealed/`);
      continue;
    }

    const inRepo = await readFile(path.join(SEALED_DIR, name));
    const inDist = await readFile(path.join(DIST, 'sealed', name));
    if (!inRepo.equals(inDist)) fail(`dist/sealed/${name.slice(0, 8)}… differs from the repo copy`);
    sizes.add(inDist.length);
  }

  // --- 4. the two key paths are actually two -------------------------------
  //
  // Every blob is opened, or attempted, with the key its file claims to want:
  //
  //   no `kdf` block  →  the site key MUST open it. An unprotected item that
  //                      does not open is an envelope she taps and nothing
  //                      happens, which is indistinguishable from the site
  //                      being broken, because it is.
  //
  //   a `kdf` block   →  the site key MUST NOT open it. This is check 3 from
  //                      the header: the attack of loading the page, taking the
  //                      key the bundle handed you, and pointing it at the
  //                      clasped envelope. It has to fail.

  const bodies = [];
  let openedWithSiteKey = 0;
  let refusedTheSiteKey = 0;
  let openedWithPassword = 0;
  let unopened = 0;

  /* id → password, empty in CI. Built from the manifest and never printed. */
  const passwords = new Map();
  if (manifest !== null) {
    for (const entry of manifest) {
      if (typeof entry.password === 'string' && entry.password !== '') {
        passwords.set(entry.blob, entry.password);
      }
    }
  }

  for (const blob of expectedBlobs) {
    const file = JSON.parse(await readFile(path.join(SEALED_DIR, `${blob}.json`), 'utf-8'));
    const isProtected = file.kdf !== undefined && file.kdf !== null;

    const withSiteKey = decrypt(file, siteKey);

    if (!isProtected) {
      if (withSiteKey === null) {
        fail(`${ref(blob)}: the site key does not open it, and nothing else would`);
        unopened += 1;
      } else {
        openedWithSiteKey += 1;
        bodies.push({ blob, body: withSiteKey.body });
      }
      continue;
    }

    /* Protected. The site key must have bounced off it. */
    if (withSiteKey !== null) {
      fail(
        `${ref(blob)}: IS CLASPED BUT THE SITE KEY OPENS IT. Its password protects nothing — ` +
          `anyone who loads the page can read it without being asked. Re-run "npm run seal".`,
      );
    } else {
      refusedTheSiteKey += 1;
    }

    if (typeof file.kdf.salt !== 'string' || file.kdf.salt === '') {
      fail(`${ref(blob)}: is clasped but carries no salt`);
    }

    const password = passwords.get(blob);
    if (password === undefined) {
      /* CI, or a protected item whose password has gone missing from a local
       * manifest. The first is expected; the second is caught by preflight. */
      unopened += 1;
      continue;
    }

    const derived = deriveKey(password, file.kdf.salt);
    const withPassword = decrypt(file, derived);
    if (withPassword === null) {
      fail(`${ref(blob)}: its password does not open it. Re-run "npm run seal".`);
      unopened += 1;
    } else {
      openedWithPassword += 1;
      bodies.push({ blob, body: withPassword.body });
    }
  }

  // --- 5. the sweeps -------------------------------------------------------

  const files = await walk(DIST);

  /* One distinctive fragment per item we could open, taken from the middle of
   * the body so it misses any shared opening line. Never printed. */
  const fragments = [];
  for (const { blob, body } of bodies) {
    const clean = body.replace(/\s+/g, ' ').trim();
    const width = Math.min(40, clean.length);
    const start = Math.max(0, Math.floor((clean.length - width) / 2));
    fragments.push({ blob, text: clean.slice(start, start + width) });
  }

  /*
   * Both what was authored and what she will actually type, deduplicated —
   * the two forms are usually identical, and reporting one leak twice makes a
   * reader count problems rather than read them. Never printed.
   */
  const secrets = [...passwords.entries()].map(([blob, password]) => ({
    blob,
    forms: [...new Set([password.toLowerCase(), password.trim().toLowerCase()])],
  }));

  for (const file of files) {
    const text = await readFile(file, 'utf-8').catch(() => null);
    if (text === null) continue;

    /*
     * A sealed blob's ciphertext is not swept — see the note on sweepable() in
     * tools/keys.mjs. It is the same exemption build-wall.mjs makes over
     * public/, applied here to the same files after they have been copied into
     * the build, so the two checks cannot come to different conclusions about
     * the same bytes.
     *
     * The plaintext-fragment sweep below is given the same haystack, though it
     * never needed the exemption: its fragments are at least twelve characters
     * and case-sensitive, which in base64 is one chance in 10^21 rather than
     * one in six. One haystack rather than two, so there is no second reading
     * of a file to keep in step with the first.
     */
    const searchable = sweepable(text, path.dirname(file) === path.join(DIST, 'sealed'));
    const normalised = searchable.replace(/\s+/g, ' ');
    const lowered = searchable.toLowerCase();
    const where = path.relative(DIST, file);

    for (const fragment of fragments) {
      if (fragment.text.length >= 12 && normalised.includes(fragment.text)) {
        /*
         * "matches", not "is". Several letters share long runs of phrasing, so
         * one leaked file can match more than one blob and the named blob is
         * not necessarily the leaked one. The build fails either way, which is
         * the only part that has to be exactly right.
         */
        fail(`PLAINTEXT LEAK: ${where} contains letter text in the clear (matches ${ref(fragment.blob)})`);
      }
    }

    for (const secret of secrets) {
      if (secret.forms.some((form) => lowered.includes(form))) {
        fail(`PASSWORD LEAK: ${where} contains the password for ${ref(secret.blob)}`);
      }
    }
  }

  // --- 6. the base path, which can only be wrong in production -------------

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

  console.log(`[verify-dist] mode: ${mode}`);
  console.log(
    `[verify-dist] wall.json: ${wall.length - dockets} piece(s) of mail and ` +
      `${dockets} docket(s), all on the whitelist`,
  );
  console.log('[verify-dist] no keys.json — the per-item key map is gone');
  console.log(`[verify-dist] sealed: ${distBlobs.length} blobs, identical to the repo`);
  console.log(`[verify-dist] distinct blob sizes: ${[...sizes].sort((a, b) => a - b).join(', ')}`);
  console.log(`[verify-dist] ${openedWithSiteKey} opened with the site key, as they must`);
  console.log(`[verify-dist] ${refusedTheSiteKey} clasped blob(s) REFUSED the site key, as they must`);
  console.log(
    manifest === null
      ? `[verify-dist] ${unopened} clasped blob(s) left unopened — no passwords in CI, expected`
      : `[verify-dist] ${openedWithPassword} opened with their password`,
  );
  console.log('[verify-dist] no letter body appears in plaintext anywhere in dist/');
  console.log(
    secrets.length === 0
      ? '[verify-dist] no passwords available to sweep for (CI)'
      : '[verify-dist] no password appears anywhere in dist/',
  );
  console.log(`[verify-dist] assets are served from ${expected}`);
}

main().catch((err) => {
  console.error('[verify-dist] failed:', err.message);
  process.exitCode = 1;
});
