import { memo } from 'react';

import type { ItemType, WallEntry } from '../data/types';
import { itemTypeOf } from '../data/types';
import type { SlotState } from '../data/slotState';
import MailObject from './MailObject';
import styles from './Pigeonhole.module.css';

/**
 * ONE PIGEONHOLE.
 *
 * A box cut into the cabinet, with a brass number plate screwed to the lip at
 * the front. Most of the 120 on the wall hold nothing, and that is correct —
 * BRIEF §10. The wall should feel full of possibility, not full of letters.
 *
 * Wrapped in memo because there are 120 of these. Selecting one should
 * re-render exactly two boxes (the one leaving selection and the one
 * entering it), never the whole wall.
 *
 * ---------------------------------------------------------------------------
 * IT NO LONGER KNOWS WHAT AN ENVELOPE IS.
 *
 * Until this session a pigeonhole rendered `<Envelope>` directly, which was
 * fine while every piece of mail was one. BRIEF §5 puts four kinds in these
 * boxes and there is no version of that where the box picks between them: a
 * `switch` here would be one of four such switches — the wall, the reading
 * glass, the hand and the drawer all draw mail — and four switches are four
 * chances to disagree about what a tape looks like.
 *
 * So the box asks for "whatever is in this slot" and MailObject answers. What
 * is left here is exactly the box's own business: how deep it is, what is
 * screwed to its lip, and what it says to a screen reader.
 */

/**
 * What a screen reader is told is in the box.
 *
 * Each is a THING, described the way you would describe it if she asked what
 * was in that pigeonhole — never a type name and never a status word. "An
 * envelope you can open" rather than "available"; "flowers, wrapped in paper"
 * rather than "bouquet".
 *
 * A clasped envelope gets its own wording rather than a suffix, because "an
 * envelope you can open, clasped" describes two things and a clasped envelope
 * is one thing. It still says she can open it — BRIEF §10 counts a protected
 * item as Available, and the clasp is a step in opening it, not a refusal.
 */
const CONTENTS: Record<ItemType, string> = {
  letter: 'an envelope you can open',
  bouquet: 'flowers, wrapped in paper and tied',
  tape: 'a cassette in a paper sleeve',
  disc: 'a disc in a paper sleeve',
  /*
   * BRIEF §7: no date and no name. That is a rule about the CARD, and it has to
   * be a rule about this sentence too — a screen reader that was told what was
   * coming would be told something the card itself does not say, and the promise
   * would be kept for one visitor and broken for another.
   */
  'in-transit': 'a postal docket — something is on its way',
};

const CLASPED = 'held with a brass clasp';

interface PigeonholeProps {
  /** The engraved number, 1–120. */
  number: number;
  entry: WallEntry | undefined;
  state: SlotState;
  selected: boolean;
  /**
   * She has just tapped this box and it did not open. True for one animation
   * only, and only ever on an in-transit docket — see ShelfWall.tsx.
   */
  refusing: boolean;
  onSelect: (slot: number, state: SlotState) => void;
}

function Pigeonhole({ number, entry, state, selected, refusing, onSelect }: PigeonholeProps) {
  /*
   * Something is standing in this box. True for mail she can open AND for a
   * docket that she cannot — the card is an object in a pigeonhole exactly as
   * an envelope is, and the difference between them is what happens on a tap,
   * not whether anything is drawn.
   */
  const occupied = state === 'ready' || state === 'in-transit';

  const type = itemTypeOf(entry);
  const clasped = state === 'ready' && entry?.protected === true;

  /*
   * WHATEVER IS WRITTEN ON THE ENVELOPE, IF ANYTHING IS.
   *
   * Gated on the mail actually being IN the box. A Read pigeonhole still has an
   * entry — that is how we know it once held something — but the mail itself is
   * in the drawer, and a bare box that still announces what is written on the
   * envelope is describing an object that is not there.
   *
   * A docket carries no line at all, because it has nothing to say: BRIEF §7
   * gives it no date and no name.
   */
  const line = state === 'ready' ? entry?.label : undefined;

  /*
   * THE HINT IS SAID OUT LOUD, for the same reason the situation line is.
   *
   * BRIEF §8.1 says she should be able to read a hint without holding the
   * password, and §10.1 makes the reading glass the way she does it. A screen
   * reader cannot use a magnifier — so if the hint existed only as ink on the
   * envelope, it would be information available to sighted visitors and to
   * nobody else, and the clasped envelopes would be the ones she had no way in
   * to. It is said here, one box at a time, when she reaches it.
   */
  const hint = clasped ? entry?.hint : undefined;

  const parts = [`Pigeonhole ${number}`];
  if (occupied) {
    parts.push(CONTENTS[type]);
    if (clasped) parts.push(CLASPED);
  } else {
    parts.push('empty');
  }
  if (line !== undefined) parts.push(`marked “${line}”`);
  if (hint !== undefined) parts.push(`the hint reads “${hint}”`);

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
       * Never "3 letters waiting". A screen reader gets exactly what an eye gets
       * from one box: this box, and what is in it.
       */
      aria-label={parts.join(', ')}
      aria-pressed={selected}
      /*
       * A docket is not a button that fails; it is a card that cannot be
       * opened, and `aria-disabled` says exactly that while leaving it
       * focusable and readable. `disabled` would have taken it out of the tab
       * order altogether, and a promise she cannot even reach is worse than one
       * that does not open.
       */
      aria-disabled={state === 'in-transit' || undefined}
      onClick={() => onSelect(number, state)}
    >
      {occupied && entry !== undefined && <MailObject entry={entry} refusing={refusing} />}

      {/*
       * The plate sits in front of whatever is in the box, like the retaining
       * rail on a real sorting frame — the mail is tucked in behind it.
       */}
      <span className={styles.plate}>{number}</span>
    </button>
  );
}

export default memo(Pigeonhole);
