#!/usr/bin/env node
/**
 * seal.mjs
 * ---------------------------------------------------------------------------
 * Encrypts every piece of mail in the manifest into public/sealed/.
 *
 * Reads content/manifest.source.json and content/letters/*.md (both private,
 * both gitignored) and writes one file per real item, named with a random UUID.
 *
 * This script never looks at a date, because there are no dates left in this
 * project to look at. Nothing unlocks on a schedule any more (BRIEF §0).
 *
 * ---------------------------------------------------------------------------
 * TWO KEY PATHS, AND NO KEYS.JSON.
 *
 * Every item used to get its own random key, and every one of those keys was
 * published in public/keys.json. That file is gone. BRIEF §8 splits the wall in
 * two instead, and an item is on exactly one side of the split:
 *
 *   NOT PROTECTED  →  encrypted under THE SITE KEY (§8.2). One key for all of
 *                     them, baked into the bundle at build time. The deployed
 *                     site hands it to anyone who loads the page, because that
 *                     is the only way it can render anything. IT IS NOT
 *                     PROTECTION AGAINST HER and this file will not pretend
 *                     otherwise. What it buys is that the blobs committed to
 *                     this repository are noise to a reader of the repository,
 *                     since content/site.key is not committed.
 *
 *   PROTECTED      →  encrypted under a key derived from its PASSWORD and a
 *                     per-item random salt (§8.1). The salt goes in the blob
 *                     file next to the ciphertext, where a salt belongs. The
 *                     KEY goes nowhere: not into the manifest, not into the
 *                     bundle, not onto any disk. It does not exist until she
 *                     types the word.
 *
 * The consequence is the one BRIEF §8.1 states plainly and this script cannot
 * soften: the password in the manifest is the only copy of it that will ever
 * exist. Lose it and the item is gone, for me as completely as for anyone else.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS FILE DEFENDS, AND WHAT IT NO LONGER BOTHERS DEFENDING.
 *
 * BRIEF §8 narrowed the job to exactly one secret: CONTENT. What is written or
 * recorded inside a piece of mail is locked away. Everything else — that an
 * item exists, how many there are, how full the wall is, whether one carries a
 * clasp and what its hint says — is fine for her to see, and the machinery that
 * used to hide those things has been removed.
 *
 * DEFENDED — content. AES-256-GCM. Without the key a blob is noise, and no
 * amount of access to this repository changes that.
 *
 * NO LONGER DEFENDED — count. There used to be 120 blobs here, most of them
 * decoys full of random bytes, so that a directory listing could not say how
 * many real letters existed. There are now exactly as many blobs as there are
 * items, and the listing says so. That is deliberate: she is allowed to see how
 * full the wall is, and a repository full of decoys was protecting a number
 * nobody was going to go looking for.
 *
 * NO LONGER DEFENDED — which items are protected. A protected blob carries its
 * `kdf` block in the clear, so the file says which side of the split it is on.
 * That is already public in wall.json, and it has to be: the brass clasp is
 * visible from across the room (§8.1) and the hint is readable with the reading
 * glass. Hiding it here would protect nothing and cost the browser the ability
 * to know which key path to take before it asks her for anything.
 *
 * NO LONGER DEFENDED — the diff. Every blob used to be re-encrypted with a
 * fresh key on every single run, decoys included, so that `git log -p` could
 * not reveal which files changed between commits and therefore which ones were
 * real. That rule is gone with the decoys it existed to protect. Blobs are now
 * STABLE: a piece of mail is re-sealed only when its body actually changes, so
 * a commit touching public/sealed/ touches only the items that were edited.
 *
 * ---------------------------------------------------------------------------
 * FILENAMES ARE STABLE, AND NOW SO ARE CONTENTS.
 *
 * A blob UUID is minted once, on the item's first seal, and never changes. It
 * is the item's only public name and is deliberately unrelated to its id, its
 * slot and its label. A blob whose manifest entry has been removed is deleted
 * from the folder rather than left behind as a decoy — there is no longer any
 * reason to keep a file that names nothing.
 */

import { readFile, writeFile, mkdir, unlink, readdir } from 'node:fs/promises';
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { KDF, KEY_BYTES, SITE_KEY_FILE, deriveKey, isKeyMaterial, readSiteKey } from './keys.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const SOURCE_MANIFEST = path.join(root, 'content/manifest.source.json');
const SOURCE_LETTERS_DIR = path.join(root, 'content/letters');
const OUT_SEALED_DIR = path.join(root, 'public/sealed');

/**
 * The payload format version, carried inside the encrypted JSON, and the blob
 * file version carried outside it.
 *
 * Bumped from 1 to 2 by the password model. Version 1 blobs were encrypted
 * under a per-item random key published in keys.json; there is no key left
 * anywhere that opens one, so they are not read, not migrated and not
 * supported. Every item re-seals on the first run of this version.
 */
const PAYLOAD_VERSION = 2;

/**
 * PADDING, AND WHY IT SURVIVED THE DECOYS.
 *
 * AES-GCM ciphertext is exactly as long as its plaintext (plus a 16-byte tag),
 * so an unpadded blob announces the length of the thing inside it.
 *
 * That mattered for two reasons and only one of them has gone away. It used to
 * separate decoys from letters, which is now moot. But it also still leaks
 * something about CONTENT, which BRIEF §8 does still protect: raw sizes would
 * sort the wall into "a one-line note" and "a three-page letter" without
 * decrypting anything, and once an item carries a base64 polaroid its size
 * alone would say that something is in there besides words.
 *
 * So every payload is still padded up to one of these sizes before encryption.
 * They grow by 4x rather than smoothly, because a bucket is only as good as the
 * number of other things sharing it — fine-grained buckets would put a 210KB
 * letter in a bucket of its own, which is a unique size, which is the exact
 * thing padding is for.
 */
const PAD_BUCKETS = [4096, 16384, 65536, 262144, 1048576];

/** AES-GCM: 96-bit IV is the standard size and the one WebCrypto expects. */
const IV_BYTES = 12;

/**
 * The order fields are written back to the source manifest. Fixed here so that
 * re-sealing produces a tidy, stable file rather than shuffling the author's
 * manifest around every run.
 *
 * `password` sits next to `protected` and `hint` because those three are read
 * and edited together, and because a password on its own line under the thing
 * it unlocks is harder to lose track of than one buried at the end.
 *
 * `key` is LAST, and for protected items it is not written at all. See the note
 * on deleting it below.
 */
const MANIFEST_FIELD_ORDER = [
  'id',
  'itemType',
  'category',
  'slot',
  'blob',
  'seed',
  'protected',
  'password',
  'hint',
  'label',
  'envelope',
  'paper',
  'handwriting',
  'pages',
  'assets',
  'series',
  'seriesIndex',
  'key',
];

/* ---------------------------------------------------------------------------
 * THE PAYLOAD.
 *
 * What is inside a sealed blob, once decrypted, is JSON rather than the raw
 * markdown. That costs a few bytes and buys somewhere to put a polaroid.
 *
 * A later phase adds entries to `assets` — { kind, mime, name, data } with the
 * bytes base64'd into `data`, or a URL in place of `data` for video, which is
 * too large to inline. Nothing about the encryption, the padding or the
 * browser's decrypt path changes when that happens; the payload simply gets
 * bigger and lands in a larger bucket. That is the entire reason this is a
 * structure and not a string.
 *
 * `body` is the markdown EXACTLY as authored, including its `<!-- page -->`
 * markers. It is a JSON string, so it survives the round trip byte for byte —
 * the paginator downstream must receive precisely what was written, or a letter
 * that was meant to break for a page turn silently stops breaking.
 * ------------------------------------------------------------------------- */

/**
 * Builds the plaintext for one item, padded to exactly a bucket size.
 *
 * The padding lives INSIDE the JSON as a field, so the result is still valid
 * JSON and the browser can parse it without knowing padding exists. The filler
 * is ASCII, so one character is one byte and the arithmetic below is exact.
 */
function buildPayload(body, assets) {
  const core = {
    v: PAYLOAD_VERSION,
    body,
    assets: assets ?? [],
  };

  const bare = Buffer.byteLength(JSON.stringify({ ...core, pad: '' }), 'utf8');
  const bucket = PAD_BUCKETS.find((size) => size >= bare);

  if (bucket === undefined) {
    throw new Error(
      `a payload of ${bare} bytes exceeds the largest padding bucket ` +
        `(${PAD_BUCKETS[PAD_BUCKETS.length - 1]}). Add a larger bucket to PAD_BUCKETS — ` +
        `do not remove the padding.`,
    );
  }

  const plaintext = JSON.stringify({ ...core, pad: 'A'.repeat(bucket - bare) });

  /* Belt and braces: the padding rests on this being exact. */
  const actual = Buffer.byteLength(plaintext, 'utf8');
  if (actual !== bucket) {
    throw new Error(`padding arithmetic is wrong: got ${actual} bytes, wanted ${bucket}`);
  }

  return { plaintext: Buffer.from(plaintext, 'utf8'), core };
}

/**
 * Encrypts one buffer under a key that has already been chosen for it.
 *
 * The key arrives from the caller rather than being minted here, because which
 * key an item gets is now the whole point and belongs in one visible place —
 * see keyFor() below.
 *
 * The tag is appended to the ciphertext rather than stored separately, because
 * that is the layout WebCrypto's AES-GCM expects on the other end — it takes
 * one buffer and finds the tag in the last 16 bytes itself.
 */
function encrypt(plaintext, key) {
  const iv = randomBytes(IV_BYTES);

  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const sealed = Buffer.concat([body, cipher.getAuthTag()]);

  /* Written compact, with no pretty-printing, so two blobs of the same bucket
   * are the same length down to the byte. */
  return { iv: iv.toString('base64'), ct: sealed.toString('base64') };
}

/* ---------------------------------------------------------------------------
 * WHICH KEY OPENS THIS ITEM.
 *
 * The one function in the project that answers that question for the sealing
 * side, and the reason there is no third branch hiding anywhere else.
 *
 * A protected item's salt is REUSED when one already exists on disk and minted
 * when it does not. That is what makes an unchanged protected letter derive the
 * same key twice and therefore skip its re-seal, exactly like an unprotected
 * one — a fresh salt every run would change the key every run, fail the
 * already-sealed check every run, and put all twelve blobs in every diff.
 * ------------------------------------------------------------------------- */

function keyFor(entry, siteKey, existingSalt) {
  if (entry.protected !== true) {
    return { key: Buffer.from(siteKey, 'base64'), kdf: undefined };
  }

  const salt = existingSalt ?? randomBytes(KDF.saltBytes).toString('base64');

  return {
    key: deriveKey(entry.password, salt),
    kdf: { salt, iter: KDF.iterations, hash: KDF.hash },
  };
}

/** The salt already sitting in a blob file, or null if there is not one. */
async function existingSalt(blobPath) {
  try {
    const file = JSON.parse(await readFile(blobPath, 'utf-8'));
    const salt = file?.kdf?.salt;
    /* Only reuse a salt from a file whose KDF parameters still match ours.
     * If the iteration count is ever raised, every protected item re-salts and
     * re-seals, which is the correct and only safe response. */
    if (typeof salt !== 'string') return null;
    if (file.kdf.iter !== KDF.iterations || file.kdf.hash !== KDF.hash) return null;
    return salt;
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------------------
 * IS THIS BLOB ALREADY CORRECT?
 *
 * The one piece of machinery the stable-blob rule needs, and the one that has
 * to be exactly right. Skipping a re-seal is only safe if we can prove the file
 * on disk already holds the current text.
 *
 * There is no shortcut here — no mtime check, no hash sitting in the manifest.
 * The proof is the actual round trip: decrypt what is on disk with the key we
 * hold, and compare it to what we would write. Anything that is not a clean,
 * matching decrypt (no key, no file, wrong key, corrupt bytes, edited markdown,
 * a CHANGED PASSWORD) answers "no", and the item is sealed again from scratch.
 *
 * Failing toward re-sealing is the safe direction. A needless re-seal costs one
 * changed file in a diff. A skipped one ships an old letter.
 * ------------------------------------------------------------------------- */

async function alreadySealed(blobPath, key, core) {
  try {
    const file = JSON.parse(await readFile(blobPath, 'utf-8'));
    if (file.v !== PAYLOAD_VERSION) return false;

    const raw = Buffer.from(file.ct, 'base64');
    if (raw.length < 17) return false;

    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(file.iv, 'base64'));
    decipher.setAuthTag(raw.subarray(raw.length - 16));
    const plaintext = Buffer.concat([
      decipher.update(raw.subarray(0, raw.length - 16)),
      decipher.final(),
    ]).toString('utf8');

    const existing = JSON.parse(plaintext);

    /* `pad` is ignored: it is filler, and it is a function of the two fields
     * being compared, so matching those matches it too. */
    return (
      existing.v === core.v &&
      existing.body === core.body &&
      JSON.stringify(existing.assets ?? []) === JSON.stringify(core.assets)
    );
  } catch {
    /* Missing, unreadable, or it does not decrypt. Seal it again. */
    return false;
  }
}

/* ---------------------------------------------------------------------------
 * THE MANIFEST.
 * ------------------------------------------------------------------------- */

function orderEntry(entry) {
  const ordered = {};
  for (const field of MANIFEST_FIELD_ORDER) {
    if (entry[field] !== undefined) ordered[field] = entry[field];
  }
  /* Anything the author added that this script has never heard of, kept. */
  for (const [field, value] of Object.entries(entry)) {
    if (!(field in ordered)) ordered[field] = value;
  }
  return ordered;
}

/**
 * Everything the manifest must say before a single byte is encrypted.
 *
 * Checked up front, all of it, rather than as each item is reached — a run that
 * seals six letters and then dies on the seventh leaves public/sealed/ half
 * updated, which is a worse thing to hand back than a refusal.
 */
function validate(manifest) {
  const problems = [];

  for (const entry of manifest) {
    const name = entry.id ?? '(an entry with no id)';

    if (entry.protected !== undefined && typeof entry.protected !== 'boolean') {
      problems.push(`${name}: "protected" must be true or false, or absent`);
    }

    if (entry.protected === true) {
      if (typeof entry.password !== 'string' || entry.password.trim() === '') {
        problems.push(`${name}: is protected but has no password. Nothing could ever open it.`);
      }
      /*
       * A protected item with no hint is an envelope with a clasp on it and
       * nothing written to say what the clasp wants. BRIEF §8.1 gives every
       * protected item a hint; this makes that a rule rather than a habit.
       */
      if (typeof entry.hint !== 'string' || entry.hint.trim() === '') {
        problems.push(`${name}: is protected but has no hint. She would have nothing to go on.`);
      }
    } else {
      if (entry.password !== undefined) {
        problems.push(
          `${name}: has a password but is not marked protected. Set "protected": true, ` +
            `or remove the password — as written the password does nothing and the item ` +
            `would seal under the site key.`,
        );
      }
      if (entry.hint !== undefined) {
        problems.push(`${name}: has a hint but is not protected. There is nothing to hint at.`);
      }
    }
  }

  if (problems.length > 0) {
    throw new Error(`the manifest is not sealable:\n  · ${problems.join('\n  · ')}`);
  }
}

/* ---------------------------------------------------------------------------
 * THE RUN.
 * ------------------------------------------------------------------------- */

async function existingBlobNames() {
  try {
    const files = await readdir(OUT_SEALED_DIR);
    return files.filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5));
  } catch {
    /* First run. The folder does not exist yet. */
    return [];
  }
}

/**
 * The site key, minted on first run and never again.
 *
 * Generating it here rather than asking the author to produce 32 random bytes
 * by hand is the difference between a key that is actually random and one that
 * is a memorable phrase. It is written once and then read forever; this script
 * will not overwrite an existing one, because doing so would orphan every
 * unprotected blob on disk in a single silent step.
 */
async function siteKeyOrMint() {
  const existing = await readSiteKey();

  if (existing !== null) {
    if (!isKeyMaterial(existing)) {
      throw new Error(
        `the site key is not a base64 AES-256 key (${KEY_BYTES} bytes). ` +
          `Check content/site.key, or the POST_OFFICE_SITE_KEY environment variable.`,
      );
    }
    return existing;
  }

  const minted = randomBytes(KEY_BYTES).toString('base64');
  await mkdir(path.dirname(SITE_KEY_FILE), { recursive: true });
  await writeFile(SITE_KEY_FILE, `${minted}\n`);

  console.log('[seal] minted a new site key into content/site.key');
  console.log('[seal] BACK IT UP with content/manifest.source.json — it is not committed,');
  console.log('[seal] and every unprotected item on the wall is encrypted under it.');

  return minted;
}

async function main() {
  const raw = await readFile(SOURCE_MANIFEST, 'utf-8');
  const manifest = JSON.parse(raw);

  validate(manifest);

  const siteKey = await siteKeyOrMint();

  /* ---- 1. every item gets a stable blob name and a stable style seed ----- */

  for (const entry of manifest) {
    /*
     * Minted once and then never changed. The UUID is the item's public name
     * and the ONLY thing wall.json will use to point at it; it is deliberately
     * unrelated to the id, the slot and the label.
     */
    if (typeof entry.blob !== 'string' || entry.blob === '') entry.blob = randomUUID();
    /*
     * The per-item randomness behind how its envelope looks. Random rather than
     * hashed from the id, so that nothing public is a function of the id. See
     * the note on `seed` in tools/build-wall.mjs.
     */
    if (typeof entry.seed !== 'string' || entry.seed.length !== 16) {
      entry.seed = randomBytes(8).toString('hex');
    }
  }

  const realBlobs = new Set(manifest.map((entry) => entry.blob));
  if (realBlobs.size !== manifest.length) {
    throw new Error('two items share a blob UUID — one of them would overwrite the other');
  }

  /* ---- 2. seal what has changed, and only what has changed --------------- */

  await mkdir(OUT_SEALED_DIR, { recursive: true });

  let sealed = 0;
  let unchanged = 0;
  let protectedCount = 0;
  const sizes = new Map();

  for (const entry of manifest) {
    const body = await readFile(path.join(SOURCE_LETTERS_DIR, `${entry.id}.md`), 'utf-8');
    const { plaintext, core } = buildPayload(body, entry.assets);
    const blobPath = path.join(OUT_SEALED_DIR, `${entry.blob}.json`);

    const salt = entry.protected === true ? await existingSalt(blobPath) : null;
    const { key, kdf } = keyFor(entry, siteKey, salt);

    if (entry.protected === true) protectedCount += 1;

    /*
     * THE MANIFEST NEVER HOLDS A PROTECTED ITEM'S KEY.
     *
     * Deleted rather than merely not written, because an item that used to be
     * unprotected still has its old site-key-era `key` sitting in the entry.
     * Leaving that behind would put a dead string in the private manifest that
     * looks exactly like a live one, and the next reader of this file — me, in
     * six months — would have no way to tell which is which.
     *
     * An unprotected item does not carry a key either. There is only one, it is
     * in content/site.key, and a per-item copy of it would be twelve copies of
     * the same secret in the file most likely to be pasted somewhere.
     */
    delete entry.key;

    if (await alreadySealed(blobPath, key, core)) {
      unchanged += 1;
      sizes.set(entry.blob, (await readFile(blobPath)).length);
      continue;
    }

    const { iv, ct } = encrypt(plaintext, key);
    const file = kdf === undefined ? { v: PAYLOAD_VERSION, iv, ct } : { v: PAYLOAD_VERSION, kdf, iv, ct };

    const text = `${JSON.stringify(file)}\n`;
    sizes.set(entry.blob, Buffer.byteLength(text, 'utf8'));
    await writeFile(blobPath, text);
    sealed += 1;
  }

  /* ---- 3. remove blobs that no longer name anything ---------------------- */
  //
  // With the decoys gone there is no reason to keep a file whose manifest entry
  // has been deleted. It would just be an undecryptable orphan that every later
  // check has to be taught to ignore.

  let removed = 0;
  for (const name of await existingBlobNames()) {
    if (realBlobs.has(name)) continue;
    await unlink(path.join(OUT_SEALED_DIR, `${name}.json`));
    removed += 1;
  }

  /* ---- 4. write the manifest back ---------------------------------------- */

  const ordered = manifest.map(orderEntry);
  await writeFile(SOURCE_MANIFEST, `${JSON.stringify(ordered, null, 2)}\n`);

  /* ---- 5. say what happened ---------------------------------------------- */

  const distinct = [...new Set(sizes.values())].sort((a, b) => a - b);

  console.log(`[seal] ${sizes.size} item(s) in public/sealed/`);
  console.log(
    `[seal] ${protectedCount} password-protected, ${sizes.size - protectedCount} under the site key`,
  );
  console.log(`[seal] ${sealed} sealed this run, ${unchanged} already current, ${removed} removed`);
  console.log(`[seal] distinct blob sizes: ${distinct.join(', ')} bytes`);
}

main().catch((err) => {
  console.error('[seal] failed:', err.message ?? err);
  process.exitCode = 1;
});
