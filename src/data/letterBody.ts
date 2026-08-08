/**
 * OPENING A SEALED LETTER.
 *
 * Fetches one payload from public/sealed/<blob>.json, finds its key in
 * keys.json, and decrypts it with WebCrypto (AES-256-GCM, BRIEF §8). The
 * plaintext never touches the network and never touches storage — it exists in
 * memory, for as long as she is holding the letter, and nowhere else.
 *
 * The signature is unchanged from phase 6: a string in, the letter's text out.
 * Everything above this — useLetterBody, LetterStage, Letter, the paginator —
 * is untouched by phase 7 and does not know that encryption happened. What
 * changed is that the string is now a blob UUID rather than a letter id, and
 * that the file it names is unreadable without a key.
 *
 * ---------------------------------------------------------------------------
 * WHAT THE PAYLOAD IS, AND WHY IT IS NOT JUST THE MARKDOWN.
 *
 * Decrypted, a payload is JSON:
 *
 *     { "v": 1, "body": "…markdown…", "assets": [], "pad": "AAAA…" }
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
 *
 * ---------------------------------------------------------------------------
 * FAILURE IS SILENT, AND IT LEAVES THE LETTER SHUT.
 *
 * Every path out of here that is not a decrypted letter rejects with the same
 * flat, wordless error. Nothing in the project renders it — LetterStage reads
 * only `status` and `body`, and a letter that has not arrived simply cannot be
 * drawn out of its envelope, which is a truthful thing for a stuck page to do.
 *
 * There is no branch here for "wrong key" versus "corrupt file" versus "no
 * key at all", and there must not be. AES-GCM is authenticated: a tampered
 * blob and a wrong key fail identically, by design, and reporting which is
 * which would be handing an attacker an oracle. She gets an envelope that does
 * not open. Anyone poking at it gets exactly the same thing.
 */

import { fetchKeys } from './keys';

/** Deliberately says nothing. Never shown to her; never shown to anyone. */
const SHUT = 'sealed';

/**
 * Backed by an explicit ArrayBuffer rather than `new Uint8Array(length)`.
 *
 * Both produce the same bytes, but the plain form is typed as possibly sitting
 * on a SharedArrayBuffer, and WebCrypto will not accept one — shared memory can
 * be written by another thread mid-operation, so the platform refuses it. This
 * spelling says which kind of buffer it is, and the calls below then type-check
 * without a cast pretending to know something the compiler does not.
 */
function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Fetches and decrypts one letter's body.
 *
 * `blob` is the UUID from wall.json — both the filename in public/sealed/ and
 * the lookup into keys.json. A letter whose key has not been published yet
 * gets no further than the first check, having fetched nothing at all.
 */
export async function fetchLetterBody(blob: string): Promise<string> {
  const keys = await fetchKeys();
  const key = keys.get(blob);
  if (key === undefined) throw new Error(SHUT);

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
  const { iv, ct } = payload as { iv?: unknown; ct?: unknown };
  if (typeof iv !== 'string' || typeof ct !== 'string') throw new Error(SHUT);

  let plaintext: string;
  try {
    const material = await crypto.subtle.importKey(
      'raw',
      base64ToBytes(key),
      { name: 'AES-GCM' },
      false,
      ['decrypt'],
    );

    /*
     * The 16-byte authentication tag is the tail of `ct` rather than a separate
     * field — that is the layout WebCrypto expects, and it is what seal.mjs
     * writes.
     */
    const opened = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(iv) },
      material,
      base64ToBytes(ct),
    );

    plaintext = new TextDecoder().decode(opened);
  } catch {
    /* Wrong key or a tampered blob. Both the same answer. */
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
