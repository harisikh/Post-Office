/**
 * OPENING A SEALED PIECE OF MAIL.
 *
 * Fetches one payload from public/sealed/<blob>.json and decrypts it with
 * WebCrypto (AES-256-GCM, BRIEF §8). The plaintext never touches the network
 * and never touches storage — it exists in memory, for as long as she is
 * holding the item, and nowhere else.
 *
 * ---------------------------------------------------------------------------
 * IT USED TO BE CALLED letterBody.ts AND IT USED TO RETURN A STRING.
 *
 * Both were true when a letter was the only thing on the wall. BRIEF §5 puts
 * four kinds of mail in these pigeonholes, and a cassette's payload is a title
 * and an audio file with no body text at all — so a function called
 * `fetchLetterBody` returning the markdown would have been named after one of
 * the four cases and shaped for it. It returns the whole payload now, and the
 * caller takes what its item type actually has.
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
 * `assets` is no longer empty, and the note that used to be here predicting it
 * has come true unchanged: BRIEF §9 says an image at a guessable path is an
 * unlocked letter, so the collectibles — the polaroid, the voice note, the
 * video — live INSIDE this encrypted structure rather than beside it. Each one
 * arrives as `{ kind, mime, name, data }` with the whole file base64'd into
 * `data`, and nothing about the encryption, the key paths or the browser's
 * decrypt path had to change to carry them. The payload simply got bigger and
 * landed in a larger padding bucket, which is the entire reason it was a
 * structure and not a string.
 *
 * THERE IS NO URL VARIANT AND THERE IS NOT GOING TO BE ONE. An earlier draft of
 * §9 said video was too large to inline and should be hosted unlisted with only
 * its URL encrypted. That is now removed from the brief rather than merely
 * unimplemented, for two reasons worth restating where the code is: an unlisted
 * URL puts the most personal item on the wall on somebody else's server,
 * outside the encryption and alive only as long as that host is; and a second
 * code path for one item type is a path that is untested six months from now.
 * Everything is inline, under the ceilings enforced in tools/seal.mjs.
 *
 * `pad` is filler that makes every payload the same size before encryption, so
 * a blob's length says nothing about the item inside it. See PAD_BUCKETS in
 * tools/seal.mjs. It is ignored here and it is why this parses JSON rather than
 * reading the plaintext as markdown directly.
 */

import { base64ToBytes, deriveKey, importSiteKey } from './password';
import type { Kdf } from './password';
import type { SealedAsset, SealedPayload } from './types';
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
 * Everything a sealed asset entry has to be before it is worth handing on.
 *
 * Checked rather than trusted, exactly like every other field in this file. A
 * payload is authenticated, so a malformed asset means a bug in seal.mjs rather
 * than an attacker — but the browser is going to turn `data` into bytes and
 * `mime` into a Blob type, and a half-formed entry doing that is a crash inside
 * a render rather than an item that quietly has one fewer thing in it.
 */
function isAsset(value: unknown): value is SealedAsset {
  if (typeof value !== 'object' || value === null) return false;
  const { kind, mime, name, data } = value as Record<string, unknown>;
  return (
    (kind === 'audio' || kind === 'video' || kind === 'image') &&
    typeof mime === 'string' &&
    mime !== '' &&
    typeof name === 'string' &&
    typeof data === 'string' &&
    data !== ''
  );
}

/**
 * Fetches and decrypts one piece of mail.
 *
 * `blob` is the UUID from wall.json — the filename in public/sealed/.
 *
 * `password` is what she typed at the clasp, or null. Passing null for a
 * protected item is not an error condition to report; it is the ordinary state
 * of an item she has not tried to open yet, and the caller is expected to
 * simply not ask until she has. See the note on the blob argument in
 * useSealed.ts.
 */
export async function fetchSealed(blob: string, password: string | null): Promise<SealedPayload> {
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
  const { body, title, assets } = parsed as {
    body?: unknown;
    title?: unknown;
    assets?: unknown;
  };

  /*
   * A body is required and MAY BE EMPTY, which it could not be before this
   * session. A bouquet usually carries no words at all (BRIEF §5.2) and a tape
   * carries its title on its label rather than on a page, so an empty string is
   * an ordinary payload for two of the four types rather than a broken one.
   * What is still refused is a body that is not a string, which would mean the
   * payload is not the shape seal.mjs writes.
   */
  if (typeof body !== 'string') throw new Error(SHUT);

  return {
    body,
    title: typeof title === 'string' && title !== '' ? title : undefined,
    /* Anything malformed is dropped rather than thrown on. One bad asset must
     * not turn a letter she can otherwise read into an envelope that will not
     * open. */
    assets: Array.isArray(assets) ? assets.filter(isAsset) : [],
  };
}

/* ---------------------------------------------------------------------------
 * TURNING A DECRYPTED ASSET INTO SOMETHING THE BROWSER CAN PLAY.
 *
 * THIS IS THE SEAM, AND IT IS DELIBERATELY NOT WIRED TO ANYTHING YET.
 *
 * BRIEF §5.3 puts a tape and a disc into a machine that lives in the room — a
 * brass cabinet with a slot and a lever, and a lantern that throws the picture
 * onto the wall of the post office itself. That machine is the next session's
 * work and this session must not build any part of it, because half a machine
 * is worse than none: an `<audio>` tag standing in until the cabinet arrives is
 * exactly the "media player embedded in a page" that §5.3 and §9 both forbid,
 * and the fastest way for it to become permanent is for it to work.
 *
 * What IS built here is the last step of the pipeline that has to exist before
 * any machine can be: the bytes, decoded, as a Blob the browser will accept.
 * Everything above this line is proven end to end by `npm run preflight`, which
 * decrypts every payload and checks each asset against the file on disk byte
 * for byte. The machine will call this and nothing else.
 *
 * A NOTE ON MEMORY, WHICH IS WHY NOTHING CALLS IT TODAY. A 15MB video arrives
 * as roughly 20MB of base64 inside a JSON string that has itself been decrypted
 * from a padded buffer. Calling this adds a third copy — the decoded bytes —
 * and `URL.createObjectURL` on the result adds a fourth that lives until it is
 * revoked. On a phone that is a real cost and it should be paid at the moment
 * she loads the cassette into the machine, not at the moment the envelope opens.
 * ------------------------------------------------------------------------- */

export function assetBlob(asset: SealedAsset): Blob {
  return new Blob([base64ToBytes(asset.data)], { type: asset.mime });
}
