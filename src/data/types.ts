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

/**
 * One entry in content/manifest.source.json. This type is documentation of the
 * private file's shape — nothing in src/ reads one, because nothing in src/
 * ever sees one.
 */
export interface ManifestEntry {
  /** Stable, readable identifier. Also the filename stem in content/letters/. */
  id: string;
  /** 'heart' for a Heart Letter, absent for an ordinary one. */
  category?: LetterCategory;
  /** Pigeonhole number on the wall, 1–120. */
  slot: number;
  /**
   * Random UUID naming the sealed payload in public/sealed/, and the item's
   * only public name. Minted once by tools/seal.mjs and never changed.
   */
  blob: string;
  /** 16 hex characters of per-envelope randomness. Also minted by seal.mjs. */
  seed: string;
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
  envelope: string;
  paper: string;
  handwriting: string;
  pages: number;
  assets?: string[];
  /** Series id. Absent for standalone letters. Never published. */
  series?: string;
  /** Position within the series, 1-based. */
  seriesIndex?: number;
}

/**
 * What public/wall.json actually contains.
 */
export interface WallEntry {
  /** The item's public name: the UUID of its sealed payload. */
  blob: string;
  /** Pigeonhole number, 1–120. */
  slot: number;
  /** Opaque style token — see `unpackStyle` in src/data/envelope.ts. */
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
