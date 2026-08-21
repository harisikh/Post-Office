import type { CSSProperties, PointerEvent } from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PanInfo } from 'framer-motion';
import { AnimatePresence, motion } from 'framer-motion';

import type { WallEntry } from '../data/types';
import { letterVars } from '../data/envelope';
import { paginate } from '../data/paginate';
import styles from './Letter.module.css';

/**
 * READING A LETTER.
 *
 * One sheet of paper, held in the hand. Not a card, not a sheet floating over
 * a page, and nothing anywhere in here that reads as a dialog — no chrome, no
 * close button, no scrollbar, because BRIEF §11 asks for a letter and none of
 * those things exist on a letter.
 *
 * ---------------------------------------------------------------------------
 * NOTHING SCROLLS. THAT MEANS IT HAS TO PAGINATE.
 *
 * Pagination is built in from the first version of this component rather than
 * added when a letter eventually runs long, because it changes the shape of
 * everything around it: how the text is measured, what a page turn is, where
 * the eye rests. Retrofitting it later would mean rewriting this file.
 *
 * The count comes from measuring, not from the manifest's `pages` field. That
 * field is what the letter was *written* as; this is what it *is* on her
 * phone, at her text size, in her orientation. See src/data/paginate.ts.
 *
 * A one-page letter shows no page affordance whatsoever: no numeral, no
 * stacked edge under the sheet, no hint that turning is a thing that exists.
 * Most of these letters are one page — several are two sentences — and a
 * pagination control on a two-sentence letter would be the single most
 * web-app thing in the entire project.
 */

/** How far across the sheet she has to drag before a page turn takes. */
const TURN_COMMIT = 0.22;
const FLICK = 420;

interface LetterProps {
  entry: WallEntry;
  /** The raw body text, straight from the .md file. */
  body: string;
  /**
   * False when she has read this letter before and it came out of the archive
   * drawer.
   *
   * Steps 7 and 8 of BRIEF §10 — the page unfolding, and the ink arriving —
   * live in this component, and they are ceremony just as much as the four
   * gestures are. A letter she opened in March is not folded any more and the
   * ink on it is not new, so re-playing either would be a small lie, and a
   * second and a half of one every single time she goes back to a letter she
   * loves. What she gets instead is the page, in her hand, written on.
   */
  ceremony: boolean;
  leaving: boolean;
  prefersReduced: boolean;
  onPutBack: () => void;
  onGone: () => void;
}

export default function Letter({
  entry,
  body,
  ceremony,
  leaving,
  prefersReduced,
  onPutBack,
  onGone,
}: LetterProps) {
  const sheetRef = useRef<HTMLDivElement>(null);
  const columnRef = useRef<HTMLDivElement>(null);
  const rulerRef = useRef<HTMLDivElement>(null);

  const [pages, setPages] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  /* Which way the last turn went, so the leaving page exits the right side. */
  const [direction, setDirection] = useState(1);
  /* On a re-read the ink is already dry. It starts on, and never turns on. */
  const [inked, setInked] = useState(!ceremony);
  /*
   * Where the two creases fall, once the page has been measured.
   *
   * Thirds of the sheet until then, which is where a letter is folded and
   * where these used to sit permanently. See snapToLine() below for why they
   * do not stay there.
   */
  const [creases, setCreases] = useState<[string, string]>(['33%', '66%']);

  /* ------------------------------------------------------------------
   * MEASURING THE LETTER INTO PAGES.
   *
   * The ruler is a real element with exactly the column's width and exactly
   * the column's typography, left out of the accessibility tree and painted
   * nowhere. Text is poured into it and its height read back. That is the
   * only honest way to know where a page ends: font metrics, her text-size
   * setting, and how the browser breaks lines are not things this code is
   * entitled to guess at.
   * ---------------------------------------------------------------- */
  useLayoutEffect(() => {
    const column = columnRef.current;
    const ruler = rulerRef.current;
    if (column === null || ruler === null) return undefined;

    const remeasure = () => {
      const limit = column.clientHeight;
      const width = column.clientWidth;
      if (limit <= 0 || width <= 0) return;

      ruler.style.width = `${width}px`;

      setPages(
        paginate(body, (candidate) => {
          ruler.textContent = candidate;
          return ruler.scrollHeight <= limit;
        }),
      );

      /*
       * WHERE THE CREASES FALL — in the gaps, never through the words.
       *
       * A letter is folded in thirds, so the obvious place for the two creases
       * is a third and two thirds of the way down the sheet, and that is where
       * they were. It is also wrong, and visibly so: a third of the way down
       * lands wherever it lands, which on a phone was straight through a line
       * of writing. Paper does not do that. It is folded flat and the crease
       * runs through whatever gap it happens to meet, because the person
       * folding it can see the lines.
       *
       * So each crease is moved to the nearest line boundary. That is exact
       * rather than approximate, because the column really is a uniform grid:
       * `pre-wrap` means the blank lines between paragraphs are line boxes of
       * the same height as the written ones, so every gap in the letter sits
       * at columnTop + n x lineHeight, with no exceptions to find.
       *
       * Half a line is the furthest either one can move — about 14px on this
       * phone — which is well inside the slop a real fold has anyway.
       */
      const sheet = sheetRef.current;
      const lineHeight = Number.parseFloat(getComputedStyle(ruler).lineHeight);
      if (sheet !== null && Number.isFinite(lineHeight) && lineHeight > 0) {
        const lines = Math.floor(limit / lineHeight);
        const snapToLine = (fraction: number) => {
          const wanted = sheet.offsetHeight * fraction - column.offsetTop;
          /* Never on the column's own first or last edge, where it would read
           * as a rule under the top line rather than as a fold. */
          const step = Math.min(Math.max(Math.round(wanted / lineHeight), 1), lines - 1);
          return `${column.offsetTop + step * lineHeight}px`;
        };
        setCreases([snapToLine(0.33), snapToLine(0.66)]);
      }
      /*
       * Rotating the phone re-flows the letter, so the old page number no
       * longer points at the same words. Going back to the first page is the
       * honest answer — silently landing her somewhere in the middle of a
       * re-cut letter is worse than starting the page again.
       */
      setIndex(0);
    };

    remeasure();

    /*
     * Safe against a feedback loop: the column's height is fixed by the
     * sheet, and its overflow is hidden, so what is poured into it can never
     * change its size and re-trigger this.
     */
    const observer = new ResizeObserver(remeasure);
    observer.observe(column);
    return () => observer.disconnect();
  }, [body]);

  /*
   * BRIEF §10.8 — the writing appears last, and only once the page is open.
   * The unfold has to finish first; ink arriving on a folded page would give
   * away that the page was never really folded.
   *
   * Skipped entirely on a re-read, where `inked` started true — see the note
   * on `ceremony` above.
   */
  useEffect(() => {
    if (!ceremony) return undefined;
    const timer = window.setTimeout(() => setInked(true), prefersReduced ? 0 : 780);
    return () => window.clearTimeout(timer);
  }, [ceremony, prefersReduced]);

  const settle = prefersReduced
    ? { duration: 0 }
    : { duration: 0.64, ease: [0.16, 1, 0.3, 1] as const };

  /* Going home: the sheet drops back toward the slot and the stage unmounts. */
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = window.setTimeout(onGone, prefersReduced ? 0 : 620);
    return () => window.clearTimeout(timer);
  }, [leaving, prefersReduced, onGone]);

  const total = pages.length;
  const multiPage = total > 1;

  const turn = useCallback(
    (delta: number) => {
      setIndex((current) => {
        const next = current + delta;
        if (next < 0 || next >= total) return current;
        setDirection(delta);
        return next;
      });
    },
    [total],
  );

  /* ------------------------------------------------------------------
   * ONE SHEET, TWO GESTURES.
   *
   *   sideways  turn the page
   *   downward  put the letter back in its pigeonhole
   *
   * Free dragging on both axes rather than one locked direction, because a
   * held sheet moves with the hand — and the meaning is decided at the end,
   * from whichever way she actually went, not from an axis chosen in advance.
   *
   * On a one-page letter the sideways branch simply finds nothing to turn to
   * and the sheet settles back. That is not a dead control; it is a page with
   * nothing on the other side of it, which is exactly what it is.
   * ---------------------------------------------------------------- */
  const onDragEnd = useCallback(
    (_event: unknown, info: PanInfo) => {
      const width = sheetRef.current?.offsetWidth ?? 320;
      const horizontal = Math.abs(info.offset.x) > Math.abs(info.offset.y);

      if (horizontal) {
        if (info.offset.x < -width * TURN_COMMIT || info.velocity.x < -FLICK) turn(1);
        else if (info.offset.x > width * TURN_COMMIT || info.velocity.x > FLICK) turn(-1);
        return;
      }

      if (info.offset.y > width * 0.3 || info.velocity.y > FLICK) onPutBack();
    },
    [turn, onPutBack],
  );

  /* The sheet is the thing being handled; taps on it must not close the stage. */
  const stopBubble = useCallback((event: PointerEvent) => event.stopPropagation(), []);

  const paper = letterVars(entry.seed) as CSSProperties;

  return (
    <motion.div
      ref={sheetRef}
      className={styles.sheet}
      style={paper}
      /*
       * THE UNFOLD (BRIEF §10.7). A letter comes out of an envelope folded,
       * so it arrives short and opens out to full height. Scaling from the
       * bottom edge is what makes that read as a fold falling open rather
       * than a box being resized.
       *
       * On a re-read there is no fold to fall open: the page simply comes up
       * out of the drawer, already flat. It still ARRIVES — a page that
       * appeared with no travel at all would read as a screen being replaced
       * rather than as something being picked up — but it arrives in a third
       * of the time and at full size.
       */
      initial={ceremony ? { scaleY: 0.34, y: 120, opacity: 0 } : { scaleY: 1, y: 54, opacity: 0 }}
      animate={leaving ? { scaleY: 0.3, y: 260, opacity: 0 } : { scaleY: 1, y: 0, opacity: 1 }}
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: ceremony ? 0.86 : 0.34, ease: [0.22, 0.61, 0.36, 1] }
      }
      drag={leaving ? false : true}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.16}
      dragMomentum={false}
      onDragEnd={onDragEnd}
      onPointerDown={stopBubble}
    >
      {/*
        The creases the letter was folded along. They fade as it opens, the
        way a fold relaxes but never quite disappears from real paper.

        On a re-read they start where they ended up. The relaxing already
        happened; what is left is the mark it left behind, which is why the
        rested value is not zero.
      */}
      <motion.span
        className={styles.crease}
        style={{ top: creases[0] }}
        initial={{ opacity: ceremony ? 0.5 : 0.14 }}
        animate={{ opacity: 0.14 }}
        transition={settle}
        aria-hidden="true"
      />
      <motion.span
        className={styles.crease}
        style={{ top: creases[1] }}
        initial={{ opacity: ceremony ? 0.5 : 0.14 }}
        animate={{ opacity: 0.14 }}
        transition={settle}
        aria-hidden="true"
      />

      {/*
        The edges of the pages underneath. This is the entire page affordance:
        a real stack of paper, seen side-on. It does not exist at all on a
        one-page letter, which is the point.
      */}
      {multiPage && index < total - 1 && <span className={styles.understack} aria-hidden="true" />}

      <div className={styles.column} ref={columnRef}>
        <AnimatePresence initial={false} custom={direction} mode="popLayout">
          <motion.div
            key={index}
            className={styles.body}
            custom={direction}
            initial={{ x: direction > 0 ? '18%' : '-18%', opacity: 0 }}
            animate={{ x: 0, opacity: inked ? 1 : 0 }}
            exit={{
              x: direction > 0 ? '-46%' : '46%',
              opacity: 0,
              rotate: direction > 0 ? -1.6 : 1.6,
            }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : /*
                   * Shaped like the sound it does not yet have (phase 9 adds
                   * that): a sharp catch as the sheet is picked up, then a
                   * long settle as it comes down. Paper, not a slide.
                   */
                  { duration: 0.52, ease: [0.22, 0.61, 0.36, 1] }
            }
          >
            {pages[index] ?? ''}
          </motion.div>
        </AnimatePresence>
      </div>

      {/*
        The page number, in ink, in the corner — where a person writing three
        pages by hand would have put it. Only when there is more than one.
      */}
      {multiPage && (
        <span className={styles.folio} aria-hidden="true">
          {index + 1}
        </span>
      )}

      {/*
        The ruler. Never painted, never read aloud, never in the tab order —
        but a real laid-out element, because that is the only thing that knows
        how this font breaks these words at this width.
      */}
      <div className={styles.ruler} ref={rulerRef} aria-hidden="true" />

      {/*
        Spoken, not shown. A sighted reader has the stacked edge and the
        numeral; without this a screen reader would have no way to know the
        letter continues. Kept off the paper itself, where it would be chrome.
      */}
      <p className={styles.spoken}>
        {multiPage
          ? `Page ${index + 1} of ${total}. Swipe sideways to turn the page, or drag the letter down to put it back.`
          : 'Drag the letter down to put it back in its pigeonhole.'}
      </p>
    </motion.div>
  );
}
