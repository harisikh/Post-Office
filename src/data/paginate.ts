/**
 * TURNING ONE LETTER INTO PAGES.
 *
 * Two things decide where a page ends, and they are not equal partners.
 *
 * ---------------------------------------------------------------------------
 * 1. THE AUTHOR'S BREAKS WIN.
 *
 * A letter body may contain `<!-- page -->` on a line of its own. That is not
 * a hint, it is an instruction, and it is honoured exactly. The letters
 * written in phase 2 already rely on it — one of them ends a page on "Page
 * three. Goodnight. I love you." and that line is supposed to be alone on the
 * paper when she turns to it. BRIEF §11 says some letters explicitly ask her
 * to flip; this is the mechanism they ask with.
 *
 * The manifest's `pages` field is the count these markers produce. It is
 * documentation of the author's intent, not an input to this file.
 *
 * ---------------------------------------------------------------------------
 * 2. MEASUREMENT IS A SAFETY NET, AND IT CAN ONLY EVER ADD BREAKS.
 *
 * The hard rule for phase 4 is that nothing scrolls inside a letter, and that
 * is not a rule CSS can keep — `overflow: hidden` does not prevent overflow,
 * it only stops you seeing it, and a letter whose last line is silently cut
 * off is worse than one that scrolls.
 *
 * So each authored page is then measured against the real page box, and split
 * again if it genuinely does not fit — on a small phone, or at a large text
 * size, or in a letter that simply ran long. What measurement must never do
 * is *join* two authored pages because they would both fit on one sheet.
 * Deciding a beat the author put there was unnecessary is not a decision this
 * code gets to make.
 *
 * This module knows nothing about the DOM. The caller supplies `fits`, which
 * is the only thing that has to touch a real element — see Letter.tsx.
 */

/** `<!-- page -->` alone on a line. Tolerant of spacing, nothing else. */
const PAGE_BREAK = /^[ \t]*<!--[ \t]*page[ \t]*-->[ \t]*$/gm;

/** Any other HTML comment: authoring notes, never for her eyes. */
const COMMENT = /<!--[\s\S]*?-->/g;

/**
 * Un-hard-wraps a letter body.
 *
 * The .md files are wrapped at ~76 characters, which is right for writing and
 * wrong for reading: rendered as-is with `white-space: pre-wrap`, every one
 * of those authoring line-breaks becomes a hard break on the page and the
 * letter comes out as ragged free verse.
 *
 * Single newlines are therefore joined back into flowing text, and only blank
 * lines survive as real paragraph breaks. Everything downstream — the
 * measuring, the page splitting, the rendering — then agrees that "\n\n" is
 * the one meaningful break, which is what lets the rest of this stay simple.
 */
export function normaliseBody(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(COMMENT, '')
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim())
    .filter((paragraph) => paragraph.length > 0)
    .join('\n\n');
}

/** Whitespace that contains a blank line, i.e. a real paragraph break. */
function isParagraphBreak(token: string): boolean {
  return /\n\s*\n/.test(token);
}

/**
 * Splits one already-normalised block into as many pages as it needs.
 *
 * `fits` must be monotonic: if some text fits, any prefix of it also fits.
 * That is true of ordinary text flow, and it is what lets this binary-search
 * rather than grow the page one word at a time. A three-page letter costs
 * roughly thirty measurements instead of several hundred, which is the
 * difference between pagination being invisible and being a stutter at the
 * exact moment the letter opens.
 */
function splitToFit(text: string, fits: (candidate: string) => boolean): string[] {
  if (text === '') return [];
  /* The common case by far: it already fits, and costs one measurement. */
  if (fits(text)) return [text];

  /* Odd indices are the whitespace runs, so slice().join('') is lossless. */
  const tokens = text.split(/(\s+)/);
  const pages: string[] = [];

  let start = 0;

  while (start < tokens.length) {
    /* A page never opens on the whitespace left behind by the previous one. */
    while (start < tokens.length && tokens[start].trim() === '') start += 1;
    if (start >= tokens.length) break;

    let low = start + 1;
    let high = tokens.length;
    let last = start + 1;

    while (low <= high) {
      const mid = (low + high) >> 1;
      if (fits(tokens.slice(start, mid).join(''))) {
        last = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    /*
     * Guard against a single word that cannot fit on an empty page — a very
     * narrow box, or her text size turned all the way up. Taking it anyway
     * lets it overflow one page rather than looping here forever. Losing the
     * bottom of one line is survivable; a hung tab is not.
     */
    if (last <= start) last = start + 1;

    let end = last;

    /*
     * Prefer to end a page on a paragraph break if one is reasonably close to
     * where the text ran out. Cutting a sentence in half across a page turn
     * reads as a bug; ending on a paragraph reads as a pause. Only the last
     * third is considered, so this never leaves a page half empty just to
     * find a tidy break.
     */
    if (end < tokens.length) {
      const floor = start + Math.floor((end - start) * 0.66);
      for (let i = end - 1; i > floor; i -= 1) {
        if (isParagraphBreak(tokens[i])) {
          end = i;
          break;
        }
      }
    }

    pages.push(tokens.slice(start, end).join('').trim());
    start = end;
  }

  return pages;
}

/**
 * The whole job: raw file contents in, finished pages out.
 *
 * Always returns at least one page, so the reader never has to handle an
 * empty letter as a special case.
 */
export function paginate(raw: string, fits: (candidate: string) => boolean): string[] {
  const pages = raw
    /* The author's breaks first, and they are absolute. */
    .split(PAGE_BREAK)
    .map(normaliseBody)
    .filter((block) => block !== '')
    /* Then, and only then, split anything that still does not fit. */
    .flatMap((block) => splitToFit(block, fits));

  return pages.length > 0 ? pages : [''];
}
