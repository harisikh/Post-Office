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
 * sealed payload, deliberately derived from nothing. It is the key into
 * keys.json, the filename in public/sealed/, and the key under which her saved
 * history records that she opened it. The readable id exists only in the
 * private manifest and in the filenames under content/letters/, neither of
 * which is ever committed or served.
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
  envelope: string;
  paper: string;
  handwriting: string;
  pages: number;
  assets?: string[];
  /** Series id. Absent for standalone letters. Never published. */
  series?: string;
  /** Position within the series, 1-based. */
  seriesIndex?: number;
  /** AES-256 key, base64. Never leaves this file. */
  key: string;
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
}
