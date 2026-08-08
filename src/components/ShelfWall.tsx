import { useCallback, useMemo, useState } from 'react';

import type { WallEntry } from '../data/types';
import { bySlot, deriveSlotState } from '../data/slotState';
import type { SlotState } from '../data/slotState';
import Pigeonhole from './Pigeonhole';
import styles from './ShelfWall.module.css';

/** BRIEF §9: roughly 120 pigeonholes. Slots are numbered 1–120. */
const SLOT_COUNT = 120;

const SLOTS = Array.from({ length: SLOT_COUNT }, (_, index) => index + 1);

interface ShelfWallProps {
  /** Every published item, or null while wall.json is still in flight. */
  entries: WallEntry[] | null;
  /**
   * The blob UUIDs whose keys have been published. This is the ONLY thing that
   * separates a sealed envelope from an openable one. See the note at the top
   * of slotState.ts.
   */
  published: Set<string>;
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
export default function ShelfWall({
  entries,
  published,
  openedBlobs,
  onOpenLetter,
}: ShelfWallProps) {
  const [selected, setSelected] = useState<number | null>(null);
  /** Bumped on every tap of a sealed envelope, to replay its refusal. */
  const [refusal, setRefusal] = useState<{ slot: number; nonce: number } | null>(null);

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

      if (state === 'ready') {
        const entry = slotEntries.get(slot);
        if (entry !== undefined) onOpenLetter(entry);
        return;
      }

      /*
       * A sealed envelope answers, it just does not open — it shifts in the
       * slot and settles back, and that is the whole of the reply. No error
       * text, no explanation: BRIEF §8.1 asks for the same physical refusal a
       * sealed envelope gives, and being told off would make a refusal feel
       * like a failure rather than a locked thing.
       */
      if (state === 'sealed') {
        setRefusal((current) => ({ slot, nonce: (current?.nonce ?? 0) + 1 }));
      }

      /*
       * A Read pigeonhole does nothing at all. It is bare — the letter is in
       * the drawer — and a bare box that answered a tap would be a box with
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
                      isPublished: entry !== undefined && published.has(entry.blob),
                      isRead: entry !== undefined && openedBlobs.has(entry.blob),
                    })}
                    selected={selected === slot}
                    refuseNonce={refusal?.slot === slot ? refusal.nonce : 0}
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
