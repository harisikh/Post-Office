import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { WallEntry } from '../data/types';
import { bySlot, deriveSlotState } from '../data/slotState';
import type { SlotState } from '../data/slotState';
import Pigeonhole from './Pigeonhole';
import styles from './ShelfWall.module.css';

/*
 * THE WALL NO LONGER KNOWS WHICH ENVELOPES ARE OPENABLE, BECAUSE THEY ALL ARE.
 *
 * This component used to take a `published` set — the blob UUIDs whose keys had
 * been published in public/keys.json — and that set was the only thing
 * separating a sealed envelope from a ready one. The file is gone and so is the
 * distinction: under BRIEF §8 every item on the wall can be opened, either
 * under the site key baked into the bundle or by the person who has its word.
 *
 * The refusal machinery went with it. A tap on a sealed envelope used to make
 * it jolt in its slot and settle back; there is no longer any tap that a
 * pigeonhole answers with a refusal, because a clasped envelope comes out of
 * its box like any other and only stops at the clasp — where the wrong word
 * gets the same silence, in her hand rather than on the wall. See
 * OpeningSequence.tsx.
 *
 * ---------------------------------------------------------------------------
 * AND THEN IT CAME BACK, FOR THE ONE THING THAT GENUINELY CANNOT OPEN.
 *
 * BRIEF §7's in-transit docket is a promise, not a piece of mail: there is
 * nothing sealed behind it and nothing a password would help with. So it is the
 * one object on this wall that answers a tap by not moving.
 *
 * It answers WORDLESSLY, and that is the whole design. She is going to tap
 * these — repeatedly, on purpose, over months — because §2 makes them the one
 * honest reason to come back and check. That tap is her checking, not a mistake
 * to be corrected, so what it gets is the same physical refusal a wrong
 * password gets at the clasp: the card catches, does not come, and settles. No
 * toast, no "not yet", no counter. A sentence explaining itself would turn
 * every future visit into a conversation with an error message.
 */

/** BRIEF §10: roughly 120 pigeonholes. Slots are numbered 1–120. */
const SLOT_COUNT = 120;

const SLOTS = Array.from({ length: SLOT_COUNT }, (_, index) => index + 1);

/**
 * How long the docket's jolt runs for, in milliseconds.
 *
 * It matches --dur-slow in tokens.css, which is what the keyframes in
 * MailObject.module.css are timed to. Held as a number here because this side
 * only needs to know when to stop CLAIMING the card is refusing — if the two
 * ever drift, the visible cost is a class that outlives its animation by a few
 * milliseconds and nothing at all happens on screen. Worth a duplicated
 * constant rather than a layout read on every tap.
 */
const REFUSAL_MS = 640;

interface ShelfWallProps {
  /** Every published item, or null while wall.json is still in flight. */
  entries: WallEntry[] | null;
  /** Items she has already opened, by blob. They have left the wall for good. */
  openedBlobs: Set<string>;
  onOpenLetter: (entry: WallEntry) => void;
}

/**
 * The shelf wall behind the counter, and the 120 pigeonholes in it.
 *
 * Phase 1 built the empty cabinet — cornice, frame, recess. Phase 3 fills the
 * recess with the boxes. Phase 4 makes tapping one mean something. Phase 5
 * takes the data away again: the wall no longer fetches anything or decides
 * what happens to a letter once she has it, because the drawer needs the same
 * facts and they now live in the room. See PostOffice.tsx.
 *
 * What is left here is exactly the wall's own business: which box she is
 * touching, and how a box that will not open says so.
 *
 * The wall is taller than an iPhone, so the recess scrolls. It scrolls only
 * when she moves it: no snapping, no scroll-triggered animation, and nothing
 * anywhere in the project calls scrollIntoView. The room around the cabinet
 * stays perfectly still — she is looking up and down inside a piece of
 * furniture, not scrolling a page.
 */
export default function ShelfWall({ entries, openedBlobs, onOpenLetter }: ShelfWallProps) {
  const [selected, setSelected] = useState<number | null>(null);

  /*
   * Which docket is currently jolting, if any. One slot at a time: she has one
   * finger on the glass, and two cards refusing at once would be two answers to
   * one question.
   */
  const [refusing, setRefusing] = useState<number | null>(null);
  const refusalTimer = useRef<number | undefined>(undefined);

  /* A tap that lands while the room is unmounting must not set state into a
   * component that has gone. */
  useEffect(() => () => window.clearTimeout(refusalTimer.current), []);

  /*
   * There is deliberately no loading spinner and no error message. If
   * wall.json is slow or missing, she sees a wall of empty pigeonholes —
   * which is a perfectly ordinary thing for this wall to be, and does not
   * break the room. A banner saying "Failed to load" would.
   */
  const slotEntries = useMemo(() => bySlot(entries), [entries]);

  /*
   * The tapped pigeonhole passes its own state in, rather than this handler
   * looking the entry up. That keeps the callback's identity as stable as its
   * dependencies allow, so a tap re-renders the two boxes whose props actually
   * changed and not all 120 of them.
   */
  const handleSelect = useCallback(
    (slot: number, state: SlotState) => {
      setSelected((current) => (current === slot ? null : slot));

      /*
       * Every piece of real mail on the wall comes out when she taps it,
       * clasped or not, whatever kind it is. A protected one goes to its clasp
       * a moment later — in her hand, at the stage, not here. BRIEF §10 counts
       * it as Available and §11 puts the clasp at step 4 of the opening, after
       * the mail has been removed.
       */
      if (state === 'ready') {
        const entry = slotEntries.get(slot);
        if (entry !== undefined) onOpenLetter(entry);
        return;
      }

      /*
       * A DOCKET CATCHES AND DOES NOT COME.
       *
       * Restarted rather than ignored if she taps again mid-jolt. A card that
       * refused to acknowledge the second tap would be a card that had stopped
       * responding, which is the one reading this must never have — she is
       * allowed to keep asking, and the answer is allowed to keep being the
       * same. Clearing the class for a frame first is what makes the animation
       * actually replay; re-setting the same value would not re-trigger it.
       */
      if (state === 'in-transit') {
        window.clearTimeout(refusalTimer.current);
        setRefusing(null);
        window.requestAnimationFrame(() => setRefusing(slot));
        refusalTimer.current = window.setTimeout(() => setRefusing(null), REFUSAL_MS);
        return;
      }

      /*
       * A Read pigeonhole does nothing at all. It is bare — the mail is in the
       * drawer — and a bare box that answered a tap would be a box with
       * something invisible in it.
       */
    },
    [slotEntries, onOpenLetter],
  );

  return (
    <section className={styles.cabinet} aria-label="Shelf wall">
      <header className={styles.cornice}>
        <h1 className={styles.plate}>Post Office</h1>
      </header>

      <div className={styles.carcass}>
        <div className={styles.recess}>
          <div className={styles.scroller}>
            <div className={styles.grid}>
              {SLOTS.map((slot) => {
                const entry = slotEntries.get(slot);
                return (
                  <Pigeonhole
                    key={slot}
                    number={slot}
                    entry={entry}
                    state={deriveSlotState({
                      entry,
                      /*
                       * `blob` is optional now, because an in-transit docket
                       * has no sealed payload to name. A missing one simply
                       * cannot be in her opened history, which is the correct
                       * answer rather than a special case.
                       */
                      isRead: entry?.blob !== undefined && openedBlobs.has(entry.blob),
                    })}
                    selected={selected === slot}
                    refusing={refusing === slot}
                    onSelect={handleSelect}
                  />
                );
              })}
            </div>
          </div>

          {/*
            The hollow's own shadow, held still over the scrolling boxes so
            the light in the recess belongs to the cabinet rather than sliding
            around with the contents. It also darkens the top and bottom
            edges, which is what tells her the wall continues past the frame.
          */}
          <div className={styles.shade} aria-hidden="true" />
        </div>

        <span className={`${styles.bracket} ${styles.bracketTopLeft}`} />
        <span className={`${styles.bracket} ${styles.bracketTopRight}`} />
        <span className={`${styles.bracket} ${styles.bracketBottomLeft}`} />
        <span className={`${styles.bracket} ${styles.bracketBottomRight}`} />
      </div>
    </section>
  );
}
