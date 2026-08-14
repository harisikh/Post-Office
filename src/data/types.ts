/**
 * DATA TYPES — the manifest, and the part of it the site is allowed to see.
 *
 * `ManifestEntry` is the private, full-detail shape of one piece of mail, as it
 * lives in content/manifest.source.json (BRIEF §16). It is never shipped to the
 * browser.
 *
 * `WallEntry` is what public/wall.json contains. tools/build-wall.mjs is the
 * only thing that turns one into the other, and it builds a WallEntry field by
 * field from an empty object rather than by stripping a ManifestEntry down. The
 * comment at the top of that file is the argument for every field that is
 * missing here; it is worth reading before adding one back.
 *
 * ---------------------------------------------------------------------------
 * THE BROWSER DOES NOT KNOW AN ITEM'S NAME.
 *
 * An item used to be identified everywhere by its `id`, and an id describes
 * what the thing is — "time-birthday-2099" was a category and a date written
 * out in full.
 *
 * So the browser's name for an item is its `blob` — the random UUID naming its
 * sealed payload, deliberately derived from nothing. It is the filename in
 * public/sealed/ and the key under which her saved history records that she
 * opened it. The readable id exists only in the private manifest and in the
 * filenames under content/letters/, neither of which is ever committed or
 * served.
 *
 * ---------------------------------------------------------------------------
 * THE DATES ARE GONE.
 *
 * Every entry used to carry `revealAt` (the day the envelope appeared) and
 * `unlocksAt` (the day it could be opened). Nothing schedules itself any more
 * — see BRIEF §0 — so both fields have been removed from the manifest as well
 * as from here.
 */

/**
 * The one category that survives. Time and Surprise Letters are gone; an
 * ordinary letter carries no category at all (BRIEF §5.1).
 */
export type LetterCategory = 'heart';

/* ---------------------------------------------------------------------------
 * WHAT KIND OF MAIL THIS IS.
 *
 * BRIEF §5: the wall holds items, not only letters. Four kinds of real mail,
 * plus the docket card that stands in for one that has not been posted yet.
 *
 *   letter      paper and ink, paginated, read in the hand
 *   bouquet     flowers, wrapped as a parcel, looked at rather than read
 *   tape        a cassette, taken out of its envelope and held
 *   disc        a CD in a paper sleeve, likewise
 *   in-transit  a postal docket. Nothing inside it, and nothing to open.
 *
 * ABSENT MEANS 'letter', EVERYWHERE. Every entry written before this field
 * existed is a letter, and a manifest of a dozen letters should not have to be
 * edited a dozen times to say what it already said by omission. `itemTypeOf`
 * below is the only place that default is applied, so there is one answer to
 * "what kind is this" rather than one per component.
 * ------------------------------------------------------------------------- */

export type ItemType = 'letter' | 'bouquet' | 'tape' | 'disc' | 'in-transit';

/**
 * The three kinds that arrive as an object out of a wrapping, rather than as
 * words. Useful because the opening sequence treats all three identically and
 * only the last beat differs.
 */
export type ObjectType = 'bouquet' | 'tape' | 'disc';

/**
 * WHAT AN ASSET IS, IN THE PRIVATE MANIFEST.
 *
 * The author writes a filename and what kind of thing it is; tools/seal.mjs
 * does the rest — reads the bytes out of content/assets/, checks them against
 * the size ceiling for that kind, and base64s them INSIDE the sealed payload
 * (BRIEF §9). Nothing about an asset is ever served from a path.
 */
export interface ManifestAsset {
  /** Which size ceiling applies, and how the browser will decode it. */
  kind: 'audio' | 'video' | 'image';
  /** Filename inside content/assets/. Never a URL, and never a path outside it. */
  file: string;
  /**
   * True while this is one of the obviously-fake files tools/make-placeholders.mjs
   * generated, rather than the real thing.
   *
   * It exists so that "which of these am I still owing her?" is a question the
   * manifest answers by itself rather than one I have to reconstruct from
   * memory a year in. `npm run seal` prints every item still carrying one, and
   * `npm run preflight` warns about them, so they cannot go quiet.
   */
  placeholder?: boolean;
}

/**
 * One asset as it exists inside a DECRYPTED payload, in her browser.
 *
 * `data` is the file's bytes, base64. There is no URL variant and there is not
 * going to be one: an unlisted URL puts the most personal thing on the wall on
 * somebody else's server, outside the encryption, alive only as long as that
 * host is — and a second code path is a path that is untested six months from
 * now. Everything is inline, under the ceilings in tools/seal.mjs.
 */
export interface SealedAsset {
  kind: 'audio' | 'video' | 'image';
  /** The exact MIME type to hand a Blob, e.g. "video/mp4". */
  mime: string;
  /** The original filename, for nothing but debugging. Never displayed. */
  name: string;
  /** The file, base64. */
  data: string;
}

/**
 * A decrypted payload: everything that was sealed inside one piece of mail.
 *
 * This is what src/data/letterBody.ts hands back, and it replaces the bare
 * string it used to return. A letter is a body; a tape is a title and an audio
 * file; a bouquet may be nothing but a line. One shape covers all four, and
 * every field but `body` is optional because most items have most of them
 * empty.
 */
export interface SealedPayload {
  /** The markdown exactly as authored, page markers and all. May be empty. */
  body: string;
  /**
   * What is written on the object itself — the cassette's handwritten label,
   * the disc sleeve's spine (BRIEF §5.3, §14).
   *
   * Deliberately INSIDE the encryption rather than in wall.json. On the wall
   * she is looking at the envelope the tape arrived in, not at the tape, so
   * this is not needed to draw a pigeonhole — and what is written on a tape is
   * as much the content of that tape as a letter's words are the content of the
   * letter. Publishing it would be handing over the one line the object has.
   */
  title?: string;
  assets: SealedAsset[];
}

/**
 * One entry in content/manifest.source.json. This type is documentation of the
 * private file's shape — nothing in src/ reads one, because nothing in src/
 * ever sees one.
 */
export interface ManifestEntry {
  /**
   * Stable, readable identifier. Also the filename stem in content/letters/.
   *
   * Absent on an in-transit docket, which is the one entry with nothing to
   * name: BRIEF §16 says such an entry "carries nothing beyond `itemType` and
   * `slot`", and an id would be a name for a thing that does not exist yet.
   */
  id?: string;
  /**
   * What kind of mail this is. Absent means 'letter' — see ItemType above.
   */
  itemType?: ItemType;
  /** 'heart' for a Heart Letter, absent for an ordinary one. */
  category?: LetterCategory;
  /** Pigeonhole number on the wall, 1–120. */
  slot: number;
  /**
   * Random UUID naming the sealed payload in public/sealed/, and the item's
   * only public name. Minted once by tools/seal.mjs and never changed.
   *
   * Absent on an in-transit docket. There is no payload, so there is no file to
   * name — a docket with a blob would be a promise pointing at an empty box.
   */
  blob?: string;
  /** 16 hex characters of per-envelope randomness. Also minted by seal.mjs. */
  seed?: string;
  /**
   * What is written on the object inside — a cassette's handwritten label, a
   * disc sleeve's spine. Required for `tape` and `disc`, meaningless otherwise.
   *
   * It is sealed into the payload rather than published; see SealedPayload.
   */
  title?: string;
  /** The situation written on the face of the envelope (BRIEF §5.1). */
  label?: string;
  /**
   * True if a brass clasp holds this envelope shut (BRIEF §8.1). Published, as
   * the clasp itself is: she can see it from across the room.
   */
  protected?: boolean;
  /**
   * THE PASSWORD. The single most dangerous field in this project.
   *
   * It exists in exactly one place — content/manifest.source.json, which is
   * gitignored and never leaves the author's machine — and it must never be
   * written anywhere else. Not into wall.json, not into a blob, not into a log
   * line, not into a comment. tools/build-wall.mjs and tools/verify-dist.mjs
   * both sweep for its literal value and fail the build if it appears in
   * public/ or dist/.
   *
   * It is also the only copy. The key derived from it is never stored, so
   * losing this word destroys the item as surely as a fire would (BRIEF §8.1).
   * Back the manifest up.
   */
  password?: string;
  /**
   * What the clasp wants, written in ink beside it. Published, and meant to be:
   * she does not need the password to know a hint is there (BRIEF §8.1).
   */
  hint?: string;
  /**
   * THE PACKAGING, not the contents — and that is why all four real types
   * carry these three even though only a letter has "handwriting" in the
   * obvious sense.
   *
   * A tape and a disc arrive in an envelope (BRIEF §5.3), so an envelope
   * palette is exactly the right thing for them to name. A bouquet arrives as a
   * wrapped parcel, and the same palette names its wrapping paper and its
   * ribbon. One set of fields describes how every real item is packaged, which
   * is why tools/build-wall.mjs did not need a second packer.
   *
   * Absent on an in-transit docket, which has no packaging.
   */
  envelope?: string;
  paper?: string;
  handwriting?: string;
  pages?: number;
  /**
   * Collectibles, sealed inside the payload (BRIEF §9).
   *
   * This used to be `string[]` — a list of names for files that did not exist
   * anywhere. It is now the real thing: a filename in content/assets/, what
   * kind it is, and whether it is still a placeholder.
   */
  assets?: ManifestAsset[];
  /** Series id. Absent for standalone letters. Never published. */
  series?: string;
  /** Position within the series, 1-based. */
  seriesIndex?: number;
}

/**
 * What public/wall.json actually contains.
 */
export interface WallEntry {
  /**
   * The item's public name: the UUID of its sealed payload.
   *
   * OPTIONAL, AND ONLY BECAUSE OF THE DOCKET. Every real item has one. An
   * in-transit card has no payload and therefore no name, and the four places
   * that reach for a blob — the wall's read check, the room's visible map, the
   * drawer's index and the stage's key — each guard for it rather than being
   * handed an invented one. A fake UUID would have been less code and a lie:
   * it would name a file in public/sealed/ that is not there, and every check
   * in tools/preflight.mjs would have had to learn to forgive it.
   */
  blob?: string;
  /** Pigeonhole number, 1–120. */
  slot: number;
  /**
   * What kind of mail stands in this pigeonhole. Absent means 'letter'.
   *
   * PUBLISHED DELIBERATELY. The browser cannot draw a wall without it — a
   * cassette and a bouquet are not envelope-shaped, and the whole of BRIEF §5's
   * "all four are mail" rests on her being able to tell them apart at a glance.
   * It is also not a secret under BRIEF §8, which narrowed what is protected to
   * one thing: what is written or recorded INSIDE a piece of mail. That slot 33
   * holds a tape is the same class of fact as that slot 12 holds an envelope,
   * and she is meant to see both.
   */
  itemType?: ItemType;
  /**
   * Opaque style token — see `unpackStyle` in src/data/envelope.ts.
   *
   * On an in-transit docket the three leading style digits are zeroes, because
   * a docket has no palette, no paper and no hand. The random half is real and
   * is what makes one card sit differently in its box from the next. One token
   * format for everything on the wall, and one unpacker.
   */
  seed: string;
  /**
   * The situation written on the face, where there is one.
   *
   * This used to be published for Heart Letters and nothing else, because a
   * Time Letter and a Surprise Letter had to be indistinguishable in this file
   * and a label was the only field either could have carried. Both categories
   * are gone and the label is published wherever the manifest has one.
   */
  label?: string;
  /**
   * True for a Heart Letter, absent otherwise.
   *
   * It no longer governs anything — the seven-day cooldown it used to gate is
   * gone (BRIEF §5.1). It survives because Heart Letters survive as a category
   * and a later phase may want to know one when it sees it.
   */
  heart?: true;
  /**
   * True if a brass clasp holds this envelope shut (BRIEF §8.1).
   *
   * Published on purpose. The clasp is meant to be visible from across the
   * room, long before she is close enough to read anything — that is how she
   * tells a protected envelope from an ordinary one without a badge or a label
   * saying "locked".
   *
   * The browser uses this to DRAW a clasp and to know it should ask her for a
   * word. It does not use it to choose a decryption path: that decision is
   * taken from the sealed file itself, which cannot be wrong about how it was
   * sealed. See src/data/letterBody.ts.
   */
  protected?: true;
  /**
   * What the clasp wants, in ink beside it, present only on protected items.
   *
   * Published, and this is not a leak. BRIEF §8.1 wants her to be able to read
   * a hint with the reading glass without holding the password — the hint is
   * one more line of writing on an envelope, like the situation line above it,
   * and it is meaningless to anyone who does not know what it refers to.
   *
   * The password itself is never in this file, or in any file the browser can
   * reach. See the sweeps in tools/build-wall.mjs and tools/verify-dist.mjs.
   */
  hint?: string;
  /**
   * How many letter wheels the stamp-wheel is built with — which is the length
   * of the password, published on purpose (BRIEF §8.1).
   *
   * A stamp-wheel is a physical object with a fixed number of brass wheels on
   * its spindle. There is no way to build one without saying how many letters
   * the word has, and the alternative — always six, one of them left blank —
   * is not a machine, it is a text field with serifs.
   *
   * The cost is close to nothing: the brief already fixes every password at
   * five or six letters, in a committed document. The gain is that she can see
   * whether the word she has in mind is even the right shape. See the long note
   * in tools/build-wall.mjs, which is what writes this field.
   *
   * Present only on protected items, and never anything but a length.
   */
  wheels?: number;
}

/**
 * What kind of mail an entry is, with the default applied.
 *
 * THE ONLY PLACE `itemType ?? 'letter'` IS WRITTEN. Every component that draws,
 * opens, files or describes a piece of mail asks this rather than reading the
 * field, so a manifest entry from before the field existed is a letter in all
 * of them at once — and if the default ever has to change, it changes here and
 * nowhere else.
 */
export function itemTypeOf(entry: Pick<WallEntry, 'itemType'> | undefined): ItemType {
  return entry?.itemType ?? 'letter';
}

/**
 * True for the three types that come out of a wrapping as an OBJECT — flowers,
 * a cassette, a disc — rather than as words on a page.
 *
 * They share every gesture of the opening (BRIEF §11) and diverge only at the
 * last beat, which is what this predicate is for.
 */
export function isObjectItem(type: ItemType): type is ObjectType {
  return type === 'bouquet' || type === 'tape' || type === 'disc';
}
