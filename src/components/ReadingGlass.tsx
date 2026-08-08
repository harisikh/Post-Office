import type { RefObject } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

import type { WallEntry } from '../data/types';
import Envelope from './Envelope';
import styles from './ReadingGlass.module.css';

/**
 * THE READING GLASS.
 *
 * A brass-rimmed magnifier with a turned wooden grip, lying on the counter
 * where a postmaster would leave one. She picks it up by the handle and moves
 * it over the wall, and whatever envelope is under it is enlarged to the size
 * it would be in her hand — close enough to read what is written on the front.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS AT ALL.
 *
 * BRIEF §5.2 asks for two things that fight each other:
 *
 *   she must be able to read every Heart Letter's situation and CHOOSE
 *   the wall must stay a wall of mail
 *
 * The measurement decides it. On an iPhone the wall is six columns, so a
 * pigeonhole is about 47px across and the envelope inside it about 33px on its
 * short edge. There is no typography that fits "Open when you're proud of
 * yourself" into that and leaves it readable. So the line cannot be read on the
 * wall, and the two ordinary ways out are both worse than the problem:
 *
 *   - Typeset the labels next to the boxes at UI size. Now she can read them,
 *     and the wall is a list. Every envelope becomes a row, the pigeonholes
 *     become bullet points, and the thing she is looking at is a menu of
 *     feelings rendered on wood. That is the failure the brief is most afraid
 *     of, because it cannot be undone by making it prettier.
 *
 *   - Pull the envelope out on tap to show what it says. Now the wall survives,
 *     and CHOOSING does not: she has to take a letter out to find out whether
 *     it is the one she wanted, which turns a considered decision into a
 *     shell game, and does it at the exact moment she is most likely to be
 *     upset and least able to enjoy being teased.
 *
 * The glass refuses both trades. The writing stays on the envelope at its
 * honest size, so the wall is never a list; and she can read any of it whenever
 * she likes, without a letter moving a millimetre. Nothing is revealed, nothing
 * is hidden behind a gesture, and no letter has to leave its box to tell her
 * what it says. It is also, of all the objects that could have solved this, the
 * one most likely to already be lying on that counter.
 *
 * ---------------------------------------------------------------------------
 * IT MUST NOT COME BETWEEN HER AND THE WALL.
 *
 * A glass she has to move out of the way before she can tap a pigeonhole would
 * be a worse wall than one with no glass at all. So the disc is
 * `pointer-events: none` and only the HANDLE takes input — which is both the
 * fix and what a magnifier is actually like. Taps go straight through the lens
 * to the box underneath, and `document.elementFromPoint` at the lens centre
 * therefore returns that box rather than the glass itself, which is what makes
 * the sampling below work at all.
 */

interface ReadingGlassProps {
  /**
   * What is standing in each pigeonhole right now — already filtered to what is
   * actually on the wall, so an archived letter cannot reappear under the lens
   * after leaving its box. Built in the room; see PostOffice.tsx.
   */
  visibleBySlot: Map<number, WallEntry>;
  /** The room, so the glass cannot be dragged out of it. */
  bounds: RefObject<HTMLElement | null>;
}

export default function ReadingGlass({ visibleBySlot, bounds }: ReadingGlassProps) {
  const lensRef = useRef<HTMLSpanElement>(null);
  const [slot, setSlot] = useState<number | null>(null);

  /**
   * What is under the middle of the lens.
   *
   * Asking the document rather than doing the arithmetic. The wall scrolls
   * inside its own recess, the grid reflows at four breakpoints, and the glass
   * is positioned by a drag transform — reproducing all of that as a coordinate
   * calculation would be a second, subtly wrong copy of the layout. The browser
   * already knows; `elementFromPoint` asks it.
   *
   * The state is only touched when the answer CHANGES. This runs on every frame
   * of a drag, and setting state to the value it already holds 60 times a
   * second would re-render the magnified envelope 60 times a second for no
   * reason at all.
   */
  const sample = useCallback(() => {
    const lens = lensRef.current;
    if (lens === null) return;

    const box = lens.getBoundingClientRect();
    const under = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const hole = under?.closest('[data-slot]');
    const next = hole === null || hole === undefined ? null : Number(hole.getAttribute('data-slot'));

    setSlot((current) => (current === next ? current : next));
  }, []);

  /*
   * The wall moves under the glass as often as the glass moves over the wall,
   * and a lens still showing the envelope that used to be beneath it is a lens
   * that is lying. Captured, because the scroll happens on the recess inside
   * the cabinet and scroll events do not bubble.
   *
   * Sampling once on mount as well, so the glass is honest about whatever it is
   * already resting on before she has touched it.
   */
  useEffect(() => {
    sample();
    window.addEventListener('scroll', sample, { capture: true, passive: true });
    window.addEventListener('resize', sample, { passive: true });
    return () => {
      window.removeEventListener('scroll', sample, { capture: true });
      window.removeEventListener('resize', sample);
    };
  }, [sample]);

  const entry = slot === null ? undefined : visibleBySlot.get(slot);

  return (
    <motion.div
      className={styles.glass}
      drag
      dragConstraints={bounds}
      dragElastic={0.04}
      dragMomentum={false}
      onDrag={sample}
      /*
       * It stays where she puts it. A glass that sprang back to the counter on
       * release would be a control; a glass that stays on the shelf where she
       * left it is an object she has been using. It is also how she reads two
       * envelopes in the same column without carrying it back and forth.
       */
      whileDrag={{ scale: 1.02 }}
    >
      <span ref={lensRef} className={styles.lens} aria-hidden="true">
        {/*
          THE FIELD OF VIEW.

          Three times the lens across, so the envelope inside comes out at
          roughly the size it is in her hand — see the note in the stylesheet on
          why this is a big box behind a small hole rather than a small box
          scaled up.
        */}
        <span className={styles.field}>
          {entry !== undefined && (
            <Envelope
              seed={entry.seed}
              /*
               * ALWAYS LIT, EVEN WHEN THE ENVELOPE ON THE WALL IS NOT.
               *
               * Sealed dims the paper because the envelope is sitting at the
               * back of an unlit box, and during the seven-day window every
               * Heart Letter is dimmed that way. Carrying that through the
               * glass would mean the writing is hardest to read in precisely
               * the week she most needs to read it and decide what to save for
               * Tuesday.
               *
               * A lens gathers light. That is what it is for, and it is why you
               * reach for one in a dim room. So the glass shows the paper lit,
               * and leaves saying whether the letter will open to the wall,
               * which says it by where the envelope is standing.
               */
              sealed={false}
              upright
              line={entry.heart === true ? entry.label : undefined}
            />
          )}
        </span>

        {/* The curve of the glass catching the lamp, and the bevel under it. */}
        <span className={styles.shine} />
      </span>

      <span className={styles.rim} aria-hidden="true" />

      {/*
        THE HANDLE — the only part of this that takes a finger.

        A button rather than a bare span: it is the one interactive thing here,
        and it has to be reachable by something other than a drag. There is
        nothing for a keyboard to do with it — the glass reveals writing that a
        screen reader is already given directly on each pigeonhole (see
        Pigeonhole.tsx) — so it is labelled and focusable and deliberately does
        nothing on Enter, rather than pretending to offer a second way to read
        the wall that would be worse than the one already there.
      */}
      <button type="button" className={styles.handle} aria-label="Reading glass">
        <span className={styles.ferrule} aria-hidden="true" />
        <span className={styles.grip} aria-hidden="true" />
      </button>
    </motion.div>
  );
}
