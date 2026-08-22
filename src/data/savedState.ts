/**
 * WHAT SHE HAS OPENED — the only thing this site remembers about her.
 *
 * localStorage, one key, one JSON object (BRIEF §16). There is no backend and
 * there will never be one, so this file is the entire memory of the post
 * office: which letters she has opened, and the day she opened each.
 *
 * ---------------------------------------------------------------------------
 * THIS STORE IS A YEAR OLD BEFORE IT IS FINISHED.
 *
 * Later phases will want to write things here — preferences, whatever the
 * collectibles need. Every one of those lands in a browser that already has her
 * history in it, and the one outcome that is not survivable is a build that
 * cannot read what the previous build wrote and quietly starts her again from
 * nothing. Letters she opened in March do not come back.
 *
 * So three rules govern this file, and they are worth more than the code:
 *
 *   1. GROW BY ADDING FIELDS, NEVER BY RESHAPING.
 *      `opened` maps a blob UUID to a RECORD, not to a date string, precisely
 *      so a later phase can put something else in that record without touching
 *      what is already stored.
 *
 *   2. NEVER THROW AND NEVER WIPE.
 *      Anything unreadable is treated as "she has opened nothing yet", which
 *      is a state the site already renders perfectly. A corrupt value is not
 *      an error condition here; it is an empty drawer.
 *
 *   3. CARRY FORWARD WHAT YOU DO NOT UNDERSTAND.
 *      If a newer build wrote a field this one has never heard of, that field
 *      is kept and written back untouched. Otherwise loading the site once on
 *      an older deployment — a stale tab, a cached service worker, a rollback
 *      — would silently strip data the newer build depends on. See `extras`.
 *
 * ---------------------------------------------------------------------------
 * localStorage IS NOT GUARANTEED TO EXIST.
 *
 * Safari in private browsing gives you the API and then throws on write. An
 * iframe with storage blocked throws on the very first property access. A full
 * disk throws QuotaExceededError. All three are ordinary things that happen to
 * a real phone, and none of them may show her a technical error or break the
 * visit she is currently having.
 *
 * So the in-memory copy is the source of truth for the session and localStorage
 * is only ever a MIRROR of it. Every read and every write is wrapped. When the
 * mirror fails, the post office works perfectly for this visit and forgets
 * afterwards — which is the honest degradation, and it is also why §16 asks for
 * the export slip in the first place.
 */

/** One key, namespaced, so nothing else on the origin can collide with it. */
const STORAGE_KEY = 'post-office.state';

/**
 * Bumped only when the SHAPE changes in a way `read` cannot handle by simply
 * ignoring unknown fields. Adding a field does not need a bump.
 */
export const SCHEMA_VERSION = 1;

/** What we know about one opened letter. An object, not a date — see rule 1. */
export interface OpenedRecord {
  /**
   * The day she opened it, "YYYY-MM-DD", in HER timezone.
   *
   * Deliberately not an ISO timestamp and deliberately not UTC. This date is
   * only ever shown to her as a postmark on an envelope, and a letter opened at
   * eleven at night should be postmarked that night, not tomorrow morning —
   * which is exactly what toISOString() would have written.
   */
  on: string;
}

export interface SavedState {
  version: number;
  /**
   * SHE HAS BEEN THROUGH THE DOOR.
   *
   * Added by the session that built the doorstep, and the first field to
   * arrive here under rule 1 above — it is an ADDITION, not a reshaping. A
   * browser holding state written before this field existed reads it as
   * `false`, which is the honest answer: that build had no door, so she has
   * never opened one.
   *
   * The cost of getting it wrong in that direction is one screen she has seen
   * before. The cost of the other direction — defaulting it to `true` so that
   * nobody who has already visited is troubled — is that a genuinely new
   * visitor never sees the outside of the building at all, which is the whole
   * of the thing this field exists for.
   */
  entered: boolean;
  /**
   * Blob UUID → when she opened it. Absent means unopened.
   *
   * PHASE 7 CHANGED WHAT THESE KEYS ARE, and it is the one change this file's
   * rule 1 does not cover: they were letter ids, and they are now the UUIDs
   * naming each letter's sealed payload, because the browser no longer receives
   * ids at all (see src/data/types.ts).
   *
   * That is a reshaping, not an addition — a browser holding a version-1 object
   * written before phase 7 would find none of its keys in the new wall and read
   * as "she has opened nothing". Accepted, deliberately, and only because
   * nothing has launched: there is no such browser anywhere, and there never
   * will be. Had this shipped, it would have needed the id→blob mapping shipped
   * with it for one release to translate the keys, and that mapping is exactly
   * the file phase 7 exists to avoid publishing. Worth knowing before anyone
   * proposes changing what a letter is called a second time.
   */
  opened: Record<string, OpenedRecord>;
}

function emptyState(): SavedState {
  return { version: SCHEMA_VERSION, opened: {}, entered: false };
}

/**
 * Fields written by some other build of this site that this one does not know
 * about, carried alongside the state so they can be written back — rule 3.
 *
 * Kept as a separate value rather than as loose extra keys on SavedState, so
 * that everything downstream of here gets a plainly typed object with exactly
 * the fields it expects and no `unknown` bag hanging off it.
 */
export interface Decoded {
  state: SavedState;
  extras: Record<string, unknown>;
}

/* ---------------------------------------------------------------------
 * TALKING TO THE BROWSER.
 *
 * These two are the only places in the project that touch localStorage, and
 * they are the only places allowed to swallow an exception silently.
 * ------------------------------------------------------------------- */

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    /* Storage is blocked entirely. She simply has no history on this device. */
    return null;
  }
}

/** Returns whether the mirror took. Callers do not have to care, and mostly don't. */
function writeRaw(value: string): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, value);
    return true;
  } catch {
    /*
     * Private browsing, a full disk, or storage denied. The in-memory copy the
     * caller already holds is unaffected, so this visit continues exactly as
     * it would have. Nothing is shown to her: a post office that cannot
     * remember is not a post office that is broken.
     */
    return false;
  }
}

/* ---------------------------------------------------------------------
 * PARSING.
 *
 * Every field is checked rather than trusted. What is in localStorage is not
 * data this code wrote — it is data SOME build of this code wrote, months ago,
 * possibly hand-edited, possibly truncated by a browser that ran out of room
 * mid-write. Validating it here is what lets everything downstream be plain.
 * ------------------------------------------------------------------- */

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** "YYYY-MM-DD", and nothing else. */
function isDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function parseOpened(value: unknown): Record<string, OpenedRecord> {
  if (!isObject(value)) return {};

  const opened: Record<string, OpenedRecord> = {};
  for (const [id, record] of Object.entries(value)) {
    if (!isObject(record) || !isDate(record.on)) continue;
    opened[id] = { on: record.on };
  }
  return opened;
}

/**
 * Turns whatever is in storage into a SavedState. Never throws, never returns
 * null: the worst case is a fresh, empty history.
 *
 * A version NEWER than ours is deliberately not rejected. The fields this build
 * understands are still read normally and everything else is preserved by
 * `extras` — refusing to read it would be choosing to forget her history
 * because a future build happened to touch the same key first.
 */
export function decode(text: string | null): Decoded {
  const empty: Decoded = { state: emptyState(), extras: {} };
  if (text === null) return empty;

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return empty;
  }

  if (!isObject(parsed)) return empty;

  /*
   * Everything this build does not have a name for, kept aside verbatim.
   *
   * `heartOpenedOn` is skipped here even though this build no longer has a name
   * for it, and that is the one deliberate exception to rule 3. It is not a
   * field from some newer build that must be preserved — it is a field this
   * project RETIRED when the seven-day cooldown was removed, and carrying a
   * dead date forward in her storage forever would be cruft rather than
   * caution.
   *
   * THIS IS A MIGRATION, NOT A WIPE. A browser holding state written before the
   * cooldown was removed reads normally: `opened` is untouched, every letter
   * she has ever opened stays opened, the archive drawer is exactly as full as
   * it was. The only thing dropped is the one date that governed a rule that no
   * longer exists, and nothing observable depends on it.
   */
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (key === 'version' || key === 'opened' || key === 'entered') continue;
    if (key === 'heartOpenedOn') continue;
    extras[key] = value;
  }

  return {
    state: {
      version: typeof parsed.version === 'number' ? parsed.version : SCHEMA_VERSION,
      opened: parseOpened(parsed.opened),
      /*
       * Only the literal `true` counts. Anything else — absent, a string, a
       * number somebody's console left behind — is "she has not been in yet",
       * which is the state the site already renders correctly.
       */
      entered: parsed.entered === true,
    },
    extras,
  };
}

/**
 * The exact text that goes into localStorage, and onto the slip of paper.
 *
 * The version written is the HIGHER of ours and whatever was already there.
 * That looks odd until you follow rule 3 to its end: this build preserves
 * fields it does not understand, so if a newer build wrote version 2 and this
 * one wrote 1 back over it, the newer build would next see a version-1 object
 * that nonetheless contains version-2 fields — and would be entitled to
 * migrate them a second time. Keeping the number tells the truth about the
 * data actually present.
 */
export function encode({ state, extras }: Decoded): string {
  const version = Math.max(SCHEMA_VERSION, state.version);
  return JSON.stringify({ ...extras, ...state, version });
}

/* ---------------------------------------------------------------------
 * THE PUBLIC SURFACE.
 * ------------------------------------------------------------------- */

/** Reads her history. Synchronous, so the wall never renders a wrong state. */
export function load(): Decoded {
  return decode(readRaw());
}

/**
 * Mirrors a state to localStorage. The caller has already updated its own copy;
 * this is housekeeping, and it is allowed to fail.
 */
export function save(decoded: Decoded): void {
  writeRaw(encode(decoded));
}

/** Today, in her timezone, as "YYYY-MM-DD". See the note on OpenedRecord.on. */
export function todayISO(date: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Records that she opened a letter.
 *
 * IDEMPOTENT ON PURPOSE. Re-reading a letter from the archive must not restamp
 * it with today's date — the postmark records the day it arrived in her hands,
 * once, and that day does not change because she went back to it in November.
 * Returns the same object when there is nothing to record, so React can skip
 * the render.
 */
export function withOpened(current: Decoded, blob: string, on = todayISO()): Decoded {
  if (current.state.opened[blob] !== undefined) return current;

  return {
    ...current,
    state: {
      ...current.state,
      opened: { ...current.state.opened, [blob]: { on } },
    },
  };
}

/**
 * Records that she opened the door and came in.
 *
 * IDEMPOTENT, like `withOpened` and for the same reason: it returns the same
 * object when there is nothing to record, so React can skip the render and the
 * effect that mirrors this to storage does not run again.
 */
export function withEntered(current: Decoded): Decoded {
  if (current.state.entered) return current;

  return { ...current, state: { ...current.state, entered: true } };
}

/* ---------------------------------------------------------------------
 * THE SLIP OF PAPER (BRIEF §16).
 *
 * Clearing browser storage resets her progress and there is no backend to
 * restore it from, so the safety net is a piece of text she can keep. Same
 * encoding as storage — one format, so a slip written by any build can be read
 * by any other, and so this cannot rot without storage rotting with it.
 * ------------------------------------------------------------------- */

export function toSlip(decoded: Decoded): string {
  return encode(decoded);
}

/**
 * Reads a slip back. Returns null ONLY when the text is not a slip at all —
 * which is the one case the drawer needs to tell her about, because she pasted
 * the wrong thing and nothing happened.
 */
export function fromSlip(text: string): Decoded | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  /* A slip is an object with an `opened` map. Anything else is not a slip. */
  if (!isObject(parsed) || !isObject(parsed.opened)) return null;

  return decode(trimmed);
}

/**
 * Merges a slip into what is already here rather than replacing it.
 *
 * She might restore an old slip onto a device that has since read three more
 * letters. Replacing would un-open those three and put them back on the wall,
 * which is the one thing this whole mechanism exists to prevent. Merging can
 * only ever move letters INTO the archive, never out of it, and the earlier of
 * two dates wins because that is the day it was actually first opened.
 *
 * Extras merge the same way round: the slip fills gaps, the device wins ties.
 */
export function merge(current: Decoded, incoming: Decoded): Decoded {
  const opened: Record<string, OpenedRecord> = { ...current.state.opened };

  for (const [id, record] of Object.entries(incoming.state.opened)) {
    const existing = opened[id];
    if (existing === undefined || record.on < existing.on) opened[id] = record;
  }

  return {
    /*
     * `entered` merges the same direction everything else does: forward only.
     * Either copy having been inside means she has been inside, and a slip
     * restored onto a fresh browser should not put her back on the doorstep of
     * a post office she has been visiting for months.
     */
    state: { ...current.state, opened, entered: current.state.entered || incoming.state.entered },
    extras: { ...incoming.extras, ...current.extras },
  };
}
