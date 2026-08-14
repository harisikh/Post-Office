import { useCallback, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';

import type { WallEntry } from '../data/types';
import { useWall } from '../data/useWall';
import { useSavedState } from '../data/useSavedState';
import { todayISO } from '../data/savedState';
import ArchiveDrawer from './ArchiveDrawer';
import Counter from './Counter';
import DateStamp from './DateStamp';
import LetterStage from './LetterStage';
import PendantLamp from './PendantLamp';
import ReadingGlass from './ReadingGlass';
import ShelfWall from './ShelfWall';
import styles from './PostOffice.module.css';

/**
 * The post office interior.
 *
 * ---------------------------------------------------------------------------
 * WHY THE ROOM HOLDS THE STATE AND NOT THE WALL.
 *
 * Through phase 4 the shelf wall owned everything: it fetched the wall, it
 * knew which letter was being opened, and it rendered the stage. That was
 * right while the wall was the only place a letter could come from.
 *
 * It stops being right the moment the drawer exists, because now there are two
 * pieces of furniture that need the same three facts — what has been published,
 * what she has opened, and which letter is currently in her hands — and they
 * have to agree about all three at every instant. A letter opened at the wall
 * has to be in the drawer before she closes it. There is exactly one honest
 * place for a fact two siblings share, and it is their parent.
 *
 * The alternative, each of them calling useWall for itself, is two fetches of
 * the same file and two copies of the answer that can be a frame apart. That
 * is the bug where a letter is opened, the wall forgets it, and the drawer does
 * not — and it would show up months in, on her phone, once.
 *
 * ---------------------------------------------------------------------------
 * ONE STAGE, TWO DOORS INTO IT.
 *
 * There is a single LetterStage here, and both the wall and the drawer open
 * it. What differs is one flag: whether this is the first time.
 */

/** A letter currently in her hands, and how it got there. */
interface Reading {
  entry: WallEntry;
  /**
   * True when she is opening it for the first time and the full ceremony is
   * owed. False when it came out of the drawer — see BRIEF §10 and the note on
   * `ceremony` in LetterStage.tsx.
   */
  ceremony: boolean;
}

export default function PostOffice() {
  const { entries } = useWall();
  /*
   * There is no second fetch here any more.
   *
   * The room used to also load public/keys.json, because which items had a
   * published key was the only thing separating a sealed envelope from an
   * openable one. That file is gone (BRIEF §8.1/§8.2) and with it the whole
   * question: every item on the wall can be opened, and what a clasped one
   * wants is asked for later, in her hand. See src/data/slotState.ts.
   */
  /* What she has opened, and when. Read synchronously, before the first paint. */
  const saved = useSavedState();

  const [reading, setReading] = useState<Reading | null>(null);

  /* The room's own box, so the reading glass cannot be dragged out of it. */
  const roomRef = useRef<HTMLElement>(null);

  /*
   * TODAY, READ ONCE.
   *
   * Held in state with a lazy initialiser rather than called during render, so
   * it is stable for the life of the visit. Only the dater reads it now — the
   * seven-day window that used to be the other consumer is gone — but it is
   * still read once rather than per render, because nothing in this room should
   * be able to change under her mid-visit.
   *
   * Nothing re-reads it. There is no interval anywhere in this project and the
   * dater is explicitly not a clock; see DateStamp.tsx.
   */
  const [today] = useState(todayISO);

  /* From the wall: she has never seen this one. The whole ceremony is owed. */
  const openFresh = useCallback((entry: WallEntry) => {
    setReading({ entry, ceremony: true });
  }, []);

  /* From the drawer: she already owns it. Straight to the page. */
  const openFiled = useCallback((entry: WallEntry) => {
    setReading({ entry, ceremony: false });
  }, []);

  const close = useCallback(() => setReading(null), []);

  /*
   * The wall needs to know which slots are spent. Passed as a Set rather than
   * as the whole history: 120 pigeonholes ask this question on every render,
   * and a Set answers it without any of them having to reach into her data.
   */
  const openedBlobs = useMemo(() => new Set(Object.keys(saved.opened)), [saved.opened]);

  /*
   * What is actually standing on the wall right now, for the reading glass to
   * look through. Archived letters are removed here rather than inside the
   * glass, because "has she opened it" is the room's fact and the glass should
   * not be able to hold a second opinion about what is in a pigeonhole.
   */
  const visibleBySlot = useMemo(() => {
    const map = new Map<number, WallEntry>();
    if (entries === null) return map;
    for (const entry of entries) {
      /*
       * An in-transit docket has no blob — there is no sealed payload for it to
       * name — so it can never be in her opened history and is always still on
       * the wall. That is exactly what the glass should find under it, and it
       * falls out of the check rather than needing a clause of its own.
       */
      if (entry.blob === undefined || !openedBlobs.has(entry.blob)) map.set(entry.slot, entry);
    }
    return map;
  }, [entries, openedBlobs]);

  /*
   * Recording an opening is now just the blob.
   *
   * It used to need the wall as well: opening a Heart Letter also started the
   * seven-day window, so this room kept `entries` in a ref purely so it could
   * look up what KIND of letter was being recorded without that lookup changing
   * identity every render. The cooldown is gone and the ref, the effect that
   * maintained it and the wrapper callback went with it.
   *
   * `markOpened` is passed straight down. It is stable for the life of the
   * hook, which is what LetterStage's effect depends on.
   */
  const { markOpened } = saved;

  return (
    <main className={styles.room} ref={roomRef}>
      <div className={styles.halo} aria-hidden="true" />

      <PendantLamp />

      <ShelfWall entries={entries} openedBlobs={openedBlobs} onOpenLetter={openFresh} />

      <Counter>
        {/*
          The dater, on the empty end of the counter top. It answered "when"
          while the seven-day window existed; now it is a brass object set to
          today. See DateStamp.tsx.
        */}
        <DateStamp today={today} />

        <ArchiveDrawer
          entries={entries}
          opened={saved.opened}
          onOpenLetter={openFiled}
          slip={saved.slip}
          onRestore={saved.restore}
        />
      </Counter>

      {/*
        The reading glass. Rendered as a sibling of the wall and the counter
        rather than inside either, because it is used against one and kept on
        the other, and it has to be able to travel between them.

        It sits above both in the stack and is transparent to a finger
        everywhere except its handle — so it can lie over the wall without ever
        being in the way of it. See ReadingGlass.tsx.
      */}
      <ReadingGlass visibleBySlot={visibleBySlot} bounds={roomRef} />

      <div className={styles.pool} aria-hidden="true" />
      <div className={styles.vignette} aria-hidden="true" />

      {/*
        The letter she is holding. Rendered here rather than inside either
        piece of furniture, because it belongs to neither — and portalled to
        <body> in any case, so its position in this tree decides nothing about
        where it appears. See LetterStage.tsx.
      */}
      <AnimatePresence>
        {reading !== null && (
          <LetterStage
            key={reading.entry.blob}
            entry={reading.entry}
            ceremony={reading.ceremony}
            /*
             * Recorded the moment the letter is actually in front of her, not
             * when she closes it — see the note on `onRead` in LetterStage.
             *
             * Passed straight through rather than wrapped in a fresh arrow,
             * because this identity is what LetterStage's effect depends on.
             * A new function every render would re-run that effect every
             * render; `markOpened` is stable for the life of the hook.
             */
            onRead={markOpened}
            onClose={close}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
