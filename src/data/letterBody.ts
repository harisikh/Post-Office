/**
 * OPENING A SEALED LETTER.
 *
 * Fetches one payload from public/sealed/<blob>.json and decrypts it with
 * WebCrypto (AES-256-GCM, BRIEF §8). The plaintext never touches the network
 * and never touches storage — it exists in memory, for as long as she is
 * holding the letter, and nowhere else.
 *
 * ---------------------------------------------------------------------------
 * WHICH KEY, DECIDED BY THE FILE AND NOT BY THE CALLER.
 *
 * A blob says which side of BRIEF §8's split it is on, in the clear, by whether
 * it carries a `kdf` block:
 *
 *   no kdf   →  the site key opens it (§8.2). See src/data/siteKey.ts, and read
 *               the note there about what that key does and does not protect.
 *
 *   a kdf    →  its key is derived from the password she typed and the salt in
 *               that block (§8.1). If no password has been typed, this function
 *               stops before it decrypts anything.
 *
 * The decision is taken HERE, from the file, rather than from wall.json's
 * `protected` flag that the caller already knows about. That is deliberate.
 * wall.json is convenience data for drawing a wall; the blob is the thing being
 * opened. If the two ever disagreed — a flag edited, a build half-done — taking
 * the caller's word for it would mean trying the site key against a
 * password-sealed blob and quietly failing, or worse, not trying the password
 * on an item that needed one. The file cannot be wrong about how it was sealed.
 *
 * ---------------------------------------------------------------------------
 * A WRONG PASSWORD IS NOT AN ERROR. IT IS A CLASP THAT DID NOT OPEN.
 *
 * Every path out of here that is not a decrypted letter rejects with the same
 * flat, wordless error. Nothing in the project renders it — LetterStage reads
 * only `status` and `body` — so what she sees is an envelope that stays shut.
 *
 * BRIEF §8.1 is explicit: no error text, no "incorrect password", no attempt
 * counter. She can try as many times as she likes, and every wrong try produces
 * exactly what a real locked envelope produces, which is nothing.
 *
 * There is also no branch here for "wrong password" versus "corrupt file"
 * versus "no key at all", and there must not be. AES-GCM is authenticated: a
 * tampered blob and a wrong key fail identically, by design, and reporting
 * which is which would be handing an attacker an oracle. She gets an envelope
 * that does not open. Anyone poking at it gets exactly the same thing.
 *
 * ---------------------------------------------------------------------------
 * WHAT THE PAYLOAD IS, AND WHY IT IS NOT JUST THE MARKDOWN.
 *
 * Decrypted, a payload is JSON:
 *
 *     { "v": 2, "body": "…markdown…", "assets": [], "pad": "AAAA…" }
 *
 * `body` is the letter exactly as authored, INCLUDING its `<!-- page -->`
 * markers — it is a JSON string, so it survives the round trip byte for byte,
 * and the paginator downstream receives precisely what was written. A letter
 * that was meant to break for a page turn would otherwise stop breaking, and
 * nothing would report it: the letter would simply become one long page.
 *
 * `assets` is empty and unread today. It is here because BRIEF §9 says an image
 * at a guessable path is an unlocked letter, so the collectibles — polaroids,
 * voice notes, scans — have to live INSIDE this encrypted structure rather than
 * beside it. They arrive as entries in that array, and nothing in this file, in
 * seal.mjs or in the padding has to change when they do.
 *
 * `pad` is filler that makes every payload the same size before encryption, so
 * a blob's length says nothing about the letter inside it. See PAD_BUCKETS in
 * tools/seal.mjs. It is ignored here and it is why this parses JSON rather than
 * reading the plaintext as markdown directly.
 */

import { base64ToBytes, deriveKey, importSiteKey } from './password';
import type { Kdf } from './password';
import { SITE_KEY } from './siteKey';

/** Deliberately says nothing. Never shown to her; never shown to anyone. */
const SHUT = 'sealed';

/** The shape of a sealed blob file, as tools/seal.mjs writes it. */
interface SealedFile {
  v?: number;
  iv?: unknown;
  ct?: unknown;
  kdf?: unknown;
}

function isKdf(value: unknown): value is Kdf {
  if (typeof value !== 'object' || value === null) return false;
  const { salt } = value as { salt?: unknown };
  return typeof salt === 'string' && salt !== '';
}

/**
 * Fetches and decrypts one letter's body.
 *
 * `blob` is the UUID from wall.json — the filename in public/sealed/.
 *
 * `password` is what she typed at the clasp, or null. Passing null for a
 * protected item is not an error condition to report; it is the ordinary state
 * of an item she has not tried to open yet, and the caller is expected to
 * simply not ask until she has. See the note on the blob argument in
 * useLetterBody.ts.
 */
export async function fetchLetterBody(blob: string, password: string | null): Promise<string> {
  /*
   * crypto.subtle exists only in a secure context. That is https and it is
   * localhost, which covers the deployed site and the dev server both — but an
   * old browser or a page opened over plain http would find it missing, and
   * reading `.decrypt` off undefined would be an unhandled TypeError rather
   * than a letter that stays shut.
   */
  if (typeof crypto === 'undefined' || crypto.subtle === undefined) throw new Error(SHUT);

  let payload: unknown;
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}sealed/${blob}.json`);
    if (!response.ok) throw new Error(SHUT);
    payload = await response.json();
  } catch {
    throw new Error(SHUT);
  }

  if (typeof payload !== 'object' || payload === null) throw new Error(SHUT);
  const { iv, ct, kdf } = payload as SealedFile;
  if (typeof iv !== 'string' || typeof ct !== 'string') throw new Error(SHUT);

  let key: CryptoKey;
  try {
    if (isKdf(kdf)) {
      /* Clasped. Without a word there is nothing to derive a key from, and
       * nothing further to attempt. */
      if (password === null || password.trim() === '') throw new Error(SHUT);
      key = await deriveKey(password, kdf);
    } else {
      if (SITE_KEY === '') throw new Error(SHUT);
      key = await importSiteKey(SITE_KEY);
    }
  } catch {
    throw new Error(SHUT);
  }

  let plaintext: string;
  try {
    /*
     * The 16-byte authentication tag is the tail of `ct` rather than a separate
     * field — that is the layout WebCrypto expects, and it is what seal.mjs
     * writes.
     */
    const opened = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(iv) },
      key,
      base64ToBytes(ct),
    );

    plaintext = new TextDecoder().decode(opened);
  } catch {
    /* A wrong password, a wrong site key, or a tampered blob. All the same
     * answer, and that is the point — see the note above. */
    throw new Error(SHUT);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(plaintext);
  } catch {
    throw new Error(SHUT);
  }

  if (typeof parsed !== 'object' || parsed === null) throw new Error(SHUT);
  const { body } = parsed as { body?: unknown };
  if (typeof body !== 'string') throw new Error(SHUT);

  return body;
}
