/**
 * keys.mjs
 * ---------------------------------------------------------------------------
 * The two key paths, in one place, for every Node script in tools/.
 *
 * BRIEF §8 protects exactly one thing: CONTENT. There are now two ways an item
 * can be encrypted and they defend against different people:
 *
 *   THE SITE KEY (§8.2) — one key, for every item that has no password. It is
 *   baked into the JavaScript bundle at build time, which means the deployed
 *   site hands it to anybody who loads the page. That is not a flaw, it is the
 *   only way the site can render anything at all, and NOTHING MORE SHOULD EVER
 *   BE CLAIMED FOR IT. It is not protection against her. Its single job is that
 *   the sealed blobs in this repository are noise to someone reading the
 *   repository, because the key is not in the repository.
 *
 *   That last clause is the whole reason content/site.key is gitignored rather
 *   than committed. A committed site key sitting next to the committed blobs
 *   would defeat its only purpose in one step: clone, read key, decrypt
 *   everything. It lives in the private backup alongside the manifest, and it
 *   reaches CI as a repository secret. See README, "The site key".
 *
 *   A PASSWORD-DERIVED KEY (§8.1) — for protected items. The key is PBKDF2 of
 *   the password and a per-item random salt. It is not in this repository, not
 *   in the bundle, not in the manifest, and not on any disk anywhere: it does
 *   not exist until she types the word, and it stops existing when she closes
 *   the tab. That cuts both ways and the brief says so — forget the password
 *   and the item is destroyed as surely as by fire. There is no recovery.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS FILE EXISTS RATHER THAN THREE COPIES OF THE SAME CONSTANTS.
 *
 * seal.mjs derives keys to encrypt. preflight.mjs and verify-dist.mjs derive
 * the same keys to prove the encryption worked. If those three ever disagreed
 * about the iteration count, the hash, or how a password is normalised, the
 * checks would pass against blobs the browser cannot open — the exact silent
 * failure preflight.mjs exists to prevent. So there is one definition and the
 * three scripts import it.
 *
 * src/data/password.ts is the browser's half. It cannot import this file (Node
 * module vs. bundled TypeScript) and the constants are therefore duplicated
 * there, deliberately and with a note pointing back here. Nothing else in the
 * project may hold a fourth copy.
 */

import { readFile } from 'node:fs/promises';
import { pbkdf2Sync } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

/** Where the site key lives on the author's machine. Gitignored. */
export const SITE_KEY_FILE = path.join(root, 'content/site.key');

/** How CI is handed the site key, since CI has no content/ folder. */
export const SITE_KEY_ENV = 'POST_OFFICE_SITE_KEY';

/** AES-256. Both key paths produce exactly this many bytes. */
export const KEY_BYTES = 32;

/* ---------------------------------------------------------------------------
 * THE KDF.
 *
 * PBKDF2-HMAC-SHA256. Not the strongest KDF in existence — Argon2id is — but it
 * is the only proper one WebCrypto implements natively, and BRIEF §15 fixes the
 * stack at a static client-side site with no component libraries. Shipping an
 * Argon2 WASM build to a phone to open an envelope is the wrong trade.
 *
 * 600,000 iterations is OWASP's current PBKDF2-SHA256 figure. On her phone that
 * is somewhere under a second and a half, which is the one place where the
 * security answer and the design answer agree: a brass clasp that gives way
 * after a perceptible mechanical pause is better than one that springs open
 * instantly.
 *
 * THE SALT IS PER ITEM AND IT IS RANDOM. It is stored in the blob file next to
 * the ciphertext, which is where a salt is supposed to live — a salt is not a
 * secret, it exists so that two items sharing a password do not share a key,
 * and so that no precomputed table can be built against the whole wall at once.
 * ------------------------------------------------------------------------- */

export const KDF = Object.freeze({
  name: 'PBKDF2',
  hash: 'SHA-256',
  iterations: 600_000,
  saltBytes: 16,
});

/**
 * NORMALISING THE PASSWORD — the reason a hint can be a nice puzzle.
 *
 * She will type "Sunflower" when the manifest says "sunflower", and her phone
 * will capitalise the first letter for her whether she wants it or not. A hint
 * that only works with the right capital letter is not a puzzle, it is a trap,
 * and the item behind it may as well not exist.
 *
 * So the key is derived from the normalised form and never from what she typed:
 *
 *   trim    surrounding whitespace, which a phone keyboard adds by itself
 *   NFKC    so a composed é and a decomposed é are the same word
 *   lower   passwords are effectively case-insensitive, and README says so
 *
 * Order matters. NFKC before lowercasing, because case folding a decomposed
 * character is not the same operation as case folding its composed form.
 *
 * Interior spaces are LEFT ALONE. BRIEF §8.1 says a password is a short single
 * word, so there should not be any — and silently deleting them would mean the
 * stamp-wheel and this function disagreed about what she had spelled.
 */
export function normalisePassword(password) {
  return password.trim().normalize('NFKC').toLowerCase();
}

/**
 * The AES-256 key for one protected item. Returns a Buffer of KEY_BYTES.
 *
 * Synchronous on purpose: these scripts derive at most a handful of keys per
 * run, and a synchronous call that plainly blocks is easier to reason about
 * than an async one that looks free and is not.
 */
export function deriveKey(password, saltB64) {
  return pbkdf2Sync(
    normalisePassword(password),
    Buffer.from(saltB64, 'base64'),
    KDF.iterations,
    KEY_BYTES,
    'sha256',
  );
}

/**
 * The site key, base64, or null if this machine does not have one.
 *
 * The environment variable wins over the file. That is the order CI needs — a
 * GitHub runner has the secret and no content/ folder at all — and locally the
 * variable is normally unset, so the file answers.
 *
 * Returning null rather than throwing is deliberate: verify-dist.mjs runs in
 * both places and has to be able to SAY which mode it is in, rather than dying
 * before it can print anything useful.
 */
export async function readSiteKey() {
  const fromEnv = process.env[SITE_KEY_ENV];
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim();

  try {
    const fromFile = (await readFile(SITE_KEY_FILE, 'utf-8')).trim();
    return fromFile === '' ? null : fromFile;
  } catch {
    return null;
  }
}

/** True if a base64 string decodes to exactly an AES-256 key. */
export function isKeyMaterial(value) {
  return typeof value === 'string' && Buffer.from(value, 'base64').length === KEY_BYTES;
}
