import { memo } from 'react';

import type { WallEntry } from '../data/types';
import type { SlotState } from '../data/slotState';
import Envelope from './Envelope';
import styles from './Pigeonhole.module.css';

/**
 * ONE PIGEONHOLE.
 *
 * A box cut into the cabinet, with a brass number plate screwed to the lip at
 * the front. Most of the 120 on the wall hold nothing, and that is correct —
 * BRIEF §9. The wall should feel full of possibility, not full of letters.
 *
 * Wrapped in memo because there are 120 of these. Selecting one should
 * re-render exactly two boxes (the one leaving selection and the one
 * entering it), never the whole wall.
 */

const DESCRIPTION: Record<SlotState, string> = {
  empty: 'empty',
  sealed: 'a sealed envelope',
  ready: 'an envelope you can open',
  read: 'empty',
};

interface PigeonholeProps {
  /** The engraved number, 1–120. */
  number: number;
  entry: WallEntry | undefined;
  state: SlotState;
  selected: boolean;
  /**
   * Bumped by the wall each time she taps *this* sealed box, and 0 otherwise.
   *
   * A CSS animation will not replay just because a class was re-applied to an
   * element that never went away, and she is going to tap a sealed envelope
   * more than once. Using this as the envelope's React key remounts it, which
   * is what actually restarts the refusal. It costs three spans, and only for
   * the single box she is touching.
   */
  refuseNonce: number;
  onSelect: (slot: number, state: SlotState) => void;
}

function Pigeonhole({ number, entry, state, selected, refuseNonce, onSelect }: PigeonholeProps) {
  const showEnvelope = state === 'sealed' || state === 'ready';

  /*
   * WHATEVER IS WRITTEN ON THE ENVELOPE, IF ANYTHING IS.
   *
   * This used to read `entry?.heart === true`, and that was not a style choice
   * — it was the whole of the old requirement that a Surprise Letter be
   * indistinguishable from a Time Letter. A label was the only field either
   * could have carried, so publishing one would have sorted the wall into kinds
   * on sight, and Time Letters lost their situation lines to protect Surprise
   * Letters. Both categories are gone (BRIEF §0) and so is the suppression.
   *
   * A line is now drawn wherever the manifest wrote one. That is BRIEF §5.1 as
   * intended: the situation stays on the envelope, in ink, readable with the
   * reading glass, and she decides for herself whether today is the day.
   * Envelopes with nothing written on them are simply envelopes with nothing
   * written on them.
   *
   * Gated on the envelope actually being IN the box. A Read pigeonhole still
   * has an entry — that is how we know it once held something — but the mail
   * itself is in the drawer, and a bare box that still announces what is
   * written on the envelope is describing an object that is not there. Sighted
   * visitors never saw it, because the ink is drawn on the envelope and the
   * envelope has gone; without this a screen reader would have been the only
   * thing in the room still reading it.
   */
  const line = showEnvelope ? entry?.label : undefined;

  return (
    <button
      type="button"
      className={`${styles.hole} ${styles[state]}${selected ? ` ${styles.selected}` : ''}`}
      /*
       * The slot number, for the reading glass to hit-test against as she moves
       * it over the wall. An attribute rather than a registry of element refs
       * because the glass needs to answer "what is under this point" — which is
       * a question the document can already answer, and a lookup table would
       * only be a second copy of the layout that could disagree with the first.
       */
      data-slot={number}
      /*
       * Never "3 letters waiting". A screen reader gets exactly what an eye
       * gets from one box: this box, and what is in it.
       *
       * The situation line is said here rather than left inside the envelope
       * drawing, and this is the accessible half of the reading glass. A screen
       * reader cannot use a magnifier, so if the line existed only as ink it
       * would be information available to sighted visitors and to nobody else.
       * Said here it arrives the same way it does on the wall: one box at a
       * time, when she reaches it, never as a list read out in advance.
       */
      aria-label={
        line === undefined
          ? `Pigeonhole ${number}, ${DESCRIPTION[state]}`
          : `Pigeonhole ${number}, ${DESCRIPTION[state]}, marked “${line}”`
      }
      aria-pressed={selected}
      onClick={() => onSelect(number, state)}
    >
      {showEnvelope && entry !== undefined && (
        <Envelope
          key={refuseNonce}
          seed={entry.seed}
          sealed={state === 'sealed'}
          refusing={refuseNonce > 0}
          line={line}
        />
      )}

      {/*
       * The plate sits in front of the envelope, like the retaining rail on a
       * real sorting frame — the envelope is tucked in behind it.
       */}
      <span className={styles.plate}>{number}</span>
    </button>
  );
}

export default memo(Pigeonhole);
