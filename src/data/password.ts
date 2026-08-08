/**
 * A KEY MADE OUT OF A WORD (BRIEF §8.1).
 *
 * A protected item's key is not stored anywhere. It is not in this bundle, not
 * in the repository, not in the private manifest, and not on any disk. It is
 * computed here, in her browser, out of two things: the word she typed, and a
 * random salt that was published in the clear alongside the ciphertext.
 *
 * That is the whole protection model, and its cost is stated in the brief
 * rather than hidden: if I forget which word I used, the item is destroyed as
 * surely as by fire. There is no reset, no recovery, and no back door for me.
 *
 * ---------------------------------------------------------------------------
 * WHY THE SALT IS PUBLIC.
 *
 * A salt is not a secret and was never meant to be one. It exists so that two
 * items sharing a password do not share a key, and so that nobody can
 * precompute one table and try it against the whole wall at once. Publishing it
 * next to the ciphertext is where it belongs — hiding it would buy nothing and
 * would mean the browser could not derive a key without a second fetch.
 *
 * ---------------------------------------------------------------------------
 * THE CONSTANTS BELOW ARE DUPLICATED FROM tools/keys.mjs, DELIBERATELY.
 *
 * That file is the sealing half and this is the opening half. They cannot
 * import each other — one is a Node script, the other is TypeScript compiled
 * for the browser — and if they ever disagree about the iteration count, the
 * hash, or how a password is normalised, then every protected letter will seal
 * correctly and open never.
 *
 * There are exactly two copies of these numbers in this project. Do not make a
 * third. If you change one, change the other in the same commit and re-seal.
 *
 * ---------------------------------------------------------------------------
 * PBKDF2, AND WHY NOT SOMETHING BETTER.
 *
 * Argon2id is the better KDF and this is not it. WebCrypto implements PBKDF2
 * natively and does not implement Argon2, so the alternative is shipping a WASM
 * build to her phone in order to open an envelope — which BRIEF §15's stack and
 * the whole feel of this thing both argue against.
 *
 * 600,000 iterations is OWASP's current figure for PBKDF2-SHA256. On a phone it
 * costs somewhere under a second and a half, which is the rare case where the
 * security answer and the design answer point the same way: a brass clasp that
 * gives after a short mechanical pause is better than one that springs.
 */

const KDF_ITERATIONS = 600_000;
const KDF_HASH = 'SHA-256';
const KEY_BITS = 256;

/**
 * NORMALISING WHAT SHE TYPED — the reason a hint can be a nice puzzle.
 *
 * She will type "Sunflower" when I wrote "sunflower", because her phone
 * capitalises the first letter of a field whether she asks it to or not. A hint
 * that only works with the right capital letter is not a puzzle, it is a trap,
 * and the letter behind it may as well not exist.
 *
 *   trim    surrounding whitespace, which a keyboard adds on its own
 *   NFKC    so a composed é and a decomposed é are the same word
 *   lower   passwords are effectively case-insensitive, and README says so
 *
 * Order matters: NFKC before lowercasing, because case-folding a decomposed
 * character is not the same operation as case-folding its composed form.
 *
 * Interior spaces are left alone. A password is a short single word (§8.1), so
 * there should not be any — and silently removing them would mean this function
 * and the stamp-wheel disagreed about what she had spelled.
 *
 * This must stay byte-for-byte equivalent to normalisePassword in
 * tools/keys.mjs. It is the function that decides whether a key matches.
 */
export function normalisePassword(password: string): string {
  return password.trim().normalize('NFKC').toLowerCase();
}

/**
 * The salt as it is published in a sealed blob's `kdf` block.
 *
 * `iter` and `hash` are carried in the file rather than assumed from the
 * constants above, so that raising the iteration count later does not
 * invalidate every blob sealed before the change. A blob is opened with the
 * parameters it was sealed with; new blobs get the new ones.
 */
export interface Kdf {
  salt: string;
  iter?: number;
  hash?: string;
}

/**
 * Backed by an explicit ArrayBuffer rather than `new Uint8Array(length)`.
 *
 * Both produce the same bytes, but the plain form is typed as possibly sitting
 * on a SharedArrayBuffer, and WebCrypto will not accept one — shared memory can
 * be written by another thread mid-operation, so the platform refuses it. This
 * spelling says which kind of buffer it is, and the calls below then type-check
 * without a cast pretending to know something the compiler does not.
 */
export function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Turns a word and a salt into the AES-256 key that opens one item.
 *
 * The returned CryptoKey is non-extractable: the browser will decrypt with it
 * but will not hand the raw bytes back to JavaScript. That does not defend
 * against anything an attacker with the password could not already do — she has
 * the word, so she can derive it again — but it does mean the derived key
 * cannot be accidentally logged, serialised into her saved state, or read out
 * of a variable by anything else running on the page.
 *
 * Nothing here caches. A key is derived per attempt and per open, and when the
 * component holding it unmounts, it is gone. Caching would mean deciding where
 * to keep it and for how long, and there is no answer to that which is better
 * than "nowhere, and not at all".
 */
export async function deriveKey(password: string, kdf: Kdf): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(normalisePassword(password)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: base64ToBytes(kdf.salt),
      iterations: kdf.iter ?? KDF_ITERATIONS,
      hash: kdf.hash ?? KDF_HASH,
    },
    material,
    { name: 'AES-GCM', length: KEY_BITS },
    /* Not extractable. See above. */
    false,
    ['decrypt'],
  );
}

/**
 * Imports the site key for an unprotected item. Also non-extractable, for the
 * same reasons and with the same caveat: the raw string is in the bundle, so
 * this hides nothing from anyone determined. It keeps the key out of the
 * project's own reach, which is the part worth having.
 */
export async function importSiteKey(keyB64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', base64ToBytes(keyB64), { name: 'AES-GCM' }, false, [
    'decrypt',
  ]);
}
