import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

import type { ItemType, WallEntry } from '../data/types';
import { itemTypeOf } from '../data/types';
import type { OpenedRecord } from '../data/savedState';
import ArchivedItem from './ArchivedItem';
import ArchiveSlip from './ArchiveSlip';
import styles from './ArchiveDrawer.module.css';

/**
 * THE ARCHIVE DRAWER (BRIEF §12).
 *
 * ---------------------------------------------------------------------------
 * IT IS A DRAWER IN THE COUNTER. IT IS NOT A PAGE.
 *
 * The obvious build is a second screen — a route, or a modal, with her opened
 * letters listed in it. That would be the moment this stops being a post
 * office. A place you navigate TO is a website; a drawer you pull out is a
 * piece of the room you are already standing in. So it never leaves the room:
 * the counter is still there, the wall is still there behind it, the lamp is
 * still on. She has simply opened a drawer.
 *
 * Two things follow, and they are both refusals:
 *
 *   NOTHING IS DIMMED AND NOTHING IS TRAPPED. The letter stage dims the room
 *   because she is holding one thing and the rest of the world should go
 *   quiet. A drawer is not that. The wall stays lit and stays tappable with
 *   the drawer open, exactly as a real open drawer does not stop you reaching
 *   the shelves above it. There is deliberately no backdrop catching taps.
 *
 *   IT IS NOT A DASHBOARD. No search, no filter, no sort, no tabs, no count.
 *   One drawer, one order, everything in it. The order is most-recent-first
 *   because that is where a thing you filed last week actually is — at the
 *   front, where your hand lands.
 *
 * ---------------------------------------------------------------------------
 * WHY IT OPENS AND CLOSES ON A TAP, WITH NO DRAG.
 *
 * Every other object in this project is dragged, and the grammar governing
 * those drags is absolute: DOWN MEANS PUT IT BACK (see LetterStage.tsx). A
 * drawer breaks that grammar, and not by accident — a drawer is pulled toward
 * you to open and pushed away to close, so its natural drag is the exact
 * inverse of every other drag in the room. Down would mean "bring it out"
 * here and "put it away" everywhere else.
 *
 * There is no version of that which is not confusing, so the drawer does not
 * take a directional gesture at all. She taps the pull. A tap has no
 * direction, so it cannot contradict anything, and grabbing a brass cup handle
 * is exactly what you do to a drawer in any case. The one rule in the project
 * that everything else is built on is worth more than one more drag.
 *
 * ---------------------------------------------------------------------------
 * AN EMPTY DRAWER IS A NORMAL DRAWER.
 *
 * For her first days here the archive is empty, and it must not feel like a
 * failure or an instruction. So there is no empty state: no "nothing here
 * yet", no illustration, no prompt to go and read something. There is a drawer
 * with a liner and dividers in it, and the slip of paper that lives at the
 * back. That is what an empty drawer in a real counter looks like — and it
 * quietly promises that things go in it.
 */

interface ArchiveDrawerProps {
  /** Every published letter. Archived ones are looked up in here by id. */
  entries: WallEntry[] | null;
  /** Her history: letter id → the day she opened it. */
  opened: Record<string, OpenedRecord>;
  /** Re-open a letter she already owns. No ceremony — see LetterStage. */
  onOpenLetter: (entry: WallEntry) => void;
  slip: string;
  onRestore: (text: string) => boolean;
}

/** "2026-08-07" → "7 August 2026", for a screen reader. */
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * What an unlabelled item is called when it is spoken aloud.
 *
 * Only ever a fallback: anything the manifest gave a label to is announced by
 * that label, because what she wrote on it is a better name than what it is.
 * 'in-transit' is unreachable here — a docket has no blob, so it can never be
 * in her opened history — and is present because the map is exhaustive rather
 * than because the case occurs.
 */
const FILED_AS: Record<ItemType, string> = {
  letter: 'A letter',
  bouquet: 'A bouquet',
  tape: 'A tape',
  disc: 'A disc',
  'in-transit': 'A docket',
};

function spokenDate(on: string): string {
  const [year, month, day] = on.split('-');
  const name = MONTH_NAMES[Number(month) - 1];
  if (name === undefined) return on;
  return `${Number(day)} ${name} ${year}`;
}

export default function ArchiveDrawer({
  entries,
  opened,
  onOpenLetter,
  slip,
  onRestore,
}: ArchiveDrawerProps) {
  const prefersReduced = useReducedMotion() ?? false;
  const [open, setOpen] = useState(false);

  const toggle = useCallback(() => setOpen((current) => !current), []);

  /*
   * Reduce Motion takes the travel away, not the drawer. It still opens and it
   * still closes — it simply arrives. Removing the state change instead of the
   * movement would leave her with a pull that does nothing.
   */
  const slide = prefersReduced
    ? { duration: 0 }
    : { duration: 0.52, ease: [0.32, 0.08, 0.24, 1] as const };

  /* A keyboard has no drawer pull to reach for. Escape shuts it. */
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  /*
   * What is actually in the drawer.
   *
   * Driven by her history, then looked up in the published wall — not the
   * other way round. A letter she has opened but which is no longer in
   * wall.json simply does not appear, rather than rendering as a hole. That
   * should never happen, but "should never" is not a rendering strategy for
   * something she will still be opening in a year.
   *
   * Sorted newest first. Reversed before sorting so that letters opened on the
   * SAME day also come out newest first: Array.prototype.sort is stable, so
   * equal dates keep the order they arrive in, and the order they arrive in is
   * the order she opened them.
   */
  const filed = useMemo(() => {
    if (entries === null) return [];

    /*
     * `blob` is optional now — an in-transit docket has no sealed payload to
     * name — so the index is built only from things that have one. A docket
     * could never appear in her opened history in any case; skipping it here
     * means the map's keys are all genuine blob UUIDs rather than one of them
     * being `undefined`, which would have matched any entry that also lacked a
     * blob and filed a promise as though she had opened it.
     */
    const byBlob = new Map(
      entries.flatMap((entry) => (entry.blob === undefined ? [] : [[entry.blob, entry] as const])),
    );

    return Object.entries(opened)
      .flatMap(([blob, record]) => {
        const entry = byBlob.get(blob);
        return entry === undefined ? [] : [{ entry, record }];
      })
      .reverse()
      .sort((a, b) => b.record.on.localeCompare(a.record.on));
  }, [entries, opened]);

  return (
    <div className={styles.drawer}>
      {/* ----------------------------------------------------------------
        THE INSIDE OF THE DRAWER.

        Always laid out at its full size and revealed by a clip rather than by
        growing. That is what makes the opening read as a drawer coming out
        toward her instead of a panel inflating: the contents never move, never
        reflow, and never re-measure — she simply sees more of them. It is also
        the only version of this that stays smooth with a drawer full of
        envelopes on a phone, because nothing here touches layout.
      ---------------------------------------------------------------- */}
      <motion.div
        className={styles.tray}
        initial={false}
        animate={{ clipPath: open ? 'inset(0% 0% 0% 0%)' : 'inset(100% 0% 0% 0%)' }}
        transition={slide}
        /* Handed back against the blanket `pointer-events: none` on .drawer,
         * and only while the drawer is actually open. */
        style={{ pointerEvents: open ? 'auto' : 'none' }}
        /*
         * `inert` rather than `aria-hidden`.
         *
         * The tray is always in the DOM at full size — that is what makes the
         * opening smooth — so a closed drawer still contains a row of buttons
         * and a textarea. aria-hidden alone would take them out of the
         * accessibility tree while LEAVING THEM TABBABLE, which is the worst
         * of both: tabbing through the room would land on controls inside a
         * shut drawer that a screen reader has been told do not exist.
         *
         * `inert` removes them from the tab order, from the accessibility
         * tree, and from hit-testing, in one attribute — and it takes their
         * whole subtree with it, so nothing added to the drawer later can
         * escape it by accident.
         */
        inert={!open}
      >
        <div className={styles.liner}>
          <div className={styles.rail}>
            {filed.map(({ entry, record }) => (
              <button
                key={entry.blob}
                type="button"
                className={styles.filed}
                /*
                 * Never a count and never a position. One item, what it is,
                 * and when it arrived — the same thing an eye gets from
                 * looking at it, which is the rule the wall follows too.
                 */
                /*
                 * "A letter" is no longer the right fallback for something
                 * with no label, because it is no longer true — a drawer holds
                 * four kinds of mail now (BRIEF §13). Named for what the thing
                 * actually is, and still never a count and never a position:
                 * one item, what it is, and when it arrived, which is the same
                 * rule the wall follows.
                 */
                aria-label={`${entry.label ?? FILED_AS[itemTypeOf(entry)]}, opened ${spokenDate(record.on)}`}
                onClick={() => onOpenLetter(entry)}
              >
                <ArchivedItem entry={entry} openedOn={record.on} />

                {/*
                  Written on the liner under the envelope, the way a card index
                  is labelled — not printed on the envelope itself, which would
                  contradict the object she opened. An item with no label gets
                  none here either: the drawer describes what it holds, it does
                  not invent a name for it.
                */}
                {entry.label !== undefined && (
                  <span className={styles.label}>{entry.label}</span>
                )}
              </button>
            ))}

            <ArchiveSlip slip={slip} onRestore={onRestore} />
          </div>
        </div>
      </motion.div>

      {/* ----------------------------------------------------------------
        THE DRAWER FRONT.

        Sits in the counter's front panel when closed, and comes forward and
        down when open — the near edge of the drawer, closer to her than the
        counter now is. It is the only control, and it is a brass cup pull.
      ---------------------------------------------------------------- */}
      <motion.button
        type="button"
        className={styles.face}
        initial={false}
        animate={{ y: open ? 6 : 0 }}
        transition={slide}
        onClick={toggle}
        aria-expanded={open}
        aria-label={open ? 'Close the drawer' : 'Open the drawer'}
      >
        <span className={styles.pull} aria-hidden="true">
          <span className={styles.pullCup} />
        </span>
      </motion.button>
    </div>
  );
}
