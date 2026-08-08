import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import type { WallEntry } from '../data/types';
import { useLetterBody } from '../data/useLetterBody';
import OpeningSequence from './OpeningSequence';
import Letter from './Letter';
import styles from './LetterStage.module.css';

/**
 * THE STAGE — where a letter is opened and read.
 *
 * ---------------------------------------------------------------------------
 * SHE PERFORMS THE OPENING. SHE DOES NOT WATCH IT.
 *
 * BRIEF §10 lists eight steps. The temptation is to play all eight as a
 * three-second cutscene, and that would be a mistake — a sequence you watch
 * is charming twice and tedious by the fifth time, and this thing has to
 * survive a year (BRIEF §2). A sequence you *perform* is still yours on the
 * fiftieth letter, because your hands are doing it.
 *
 * So four of the eight steps are gestures she makes:
 *
 *   3. the envelope is removed  →  she lifts it out of the slot
 *   4. the thread unties        →  she pulls the loose end
 *   6. the envelope opens       →  she lifts the flap
 *   7. the letter unfolds       →  she draws the page out
 *
 * The other four are consequences, and consequences are the one thing that
 * legitimately plays on its own: the box sliding out when she taps it (2),
 * the wax giving way once the thread stops holding it (5), the page unfolding
 * once it is clear of the envelope (7), and the ink arriving (8).
 *
 * ---------------------------------------------------------------------------
 * DOWN MEANS PUT IT BACK.
 *
 * The pigeonhole is at the bottom of the stage, not the top. She lifts the
 * envelope *up* out of it into the lamplight, and every gesture in the
 * ceremony afterwards is upward or sideways. That leaves "downward" free to
 * mean exactly one thing, everywhere, at every stage: put it back.
 *
 * That single rule is what pays for the two hard rules on this phase. The
 * sequence is interruptible, because down is always available and always
 * returns the envelope to its slot unopened. And closing is physical, because
 * closing *is* that same gesture — there is no X in the corner because there
 * is a shelf to put the letter back on, which is where it went in the first
 * place.
 *
 * ---------------------------------------------------------------------------
 * RE-READING IS NOT A PERFORMANCE.
 *
 * The ceremony above is the argument for why an opening should be slow. It is
 * not an argument for why every opening should be slow, and the difference
 * matters more than it looks.
 *
 * The first time, the gestures ARE the letter: untying the thread is the part
 * where she does not yet know what it says. That tension exists exactly once.
 * On the ninth of November when she goes back to the one about her mother, the
 * envelope is already open, the seal is already broken, and there is nothing
 * left to find out — so four gestures between her and a letter she has read
 * before are not a ceremony, they are a lock on her own belongings. BRIEF §2
 * wants her still coming back in twelve months, and nothing kills that faster
 * than a thing she owns making her ask for it.
 *
 * So `ceremony` is false when the letter came out of the drawer, and the stage
 * opens directly on the page. Nothing else changes: the sequence is untouched,
 * the gestures are untouched, and closing is still the same downward gesture,
 * because putting a letter down is not a performance either time.
 */

export type OpeningPhase = 'presenting' | 'lift' | 'thread' | 'flap' | 'draw' | 'reading';

/** The ceremony, in order. Never skipped; only ever stepped through. */
const PHASES: OpeningPhase[] = ['presenting', 'lift', 'thread', 'flap', 'draw', 'reading'];

interface LetterStageProps {
  entry: WallEntry;
  /**
   * False when she has opened this letter before and it came out of the
   * archive drawer. The stage then starts on the page — see the note above.
   */
  ceremony?: boolean;
  /**
   * Called with the letter's blob UUID at the moment the page is actually in
   * front of her, and not when she closes the stage.
   *
   * That is the honest moment. Backing out at the thread means she never read
   * it, so the envelope must still be on the wall tomorrow; getting as far as
   * the page means she did, and putting it back afterwards does not undo that.
   */
  onRead?: (blob: string) => void;
  /** Called once the letter is back where it lives and the stage is gone. */
  onClose: () => void;
}

export default function LetterStage({
  entry,
  ceremony = true,
  onRead,
  onClose,
}: LetterStageProps) {
  const prefersReduced = useReducedMotion() ?? false;
  const { body, status } = useLetterBody(entry.blob);

  const [phase, setPhase] = useState<OpeningPhase>(ceremony ? 'presenting' : 'reading');
  const [leaving, setLeaving] = useState(false);

  const advance = useCallback(() => {
    setPhase((current) => PHASES[Math.min(PHASES.indexOf(current) + 1, PHASES.length - 1)]);
  }, []);

  const close = useCallback(() => setLeaving(true), []);

  /*
   * Step 2 of BRIEF §10 — the box slides outward. This is the one beat before
   * she can touch anything, and it exists to change the register: the wall
   * stops being a wall of boxes and becomes one box, hers, open. Short enough
   * that it never becomes the thing standing between her and the letter.
   */
  useEffect(() => {
    if (phase !== 'presenting') return undefined;
    const timer = window.setTimeout(() => setPhase('lift'), prefersReduced ? 0 : 620);
    return () => window.clearTimeout(timer);
  }, [phase, prefersReduced]);

  /*
   * She has the page. That is what "read" means, and it is recorded here
   * rather than on close — see the note on `onRead` above.
   *
   * Safe to fire on every render that lands in this phase: the store bails out
   * when the letter is already recorded, so a re-read costs one comparison and
   * never touches storage or the date she first opened it.
   */
  useEffect(() => {
    if (phase === 'reading') onRead?.(entry.blob);
  }, [phase, onRead, entry.blob]);

  /*
   * Escape closes. A keyboard is not a hand and cannot make the put-back
   * gesture, and this costs nothing to honour.
   */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  /*
   * The stage takes focus when it opens and hands it back to the wall when it
   * closes, so a keyboard or screen reader is not left pointing at a
   * pigeonhole behind a letter it cannot see past.
   */
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    stageRef.current?.focus({ preventScroll: true });
  }, []);

  /*
   * The page cannot be drawn out of the envelope until there is something
   * written on it. In practice the body has loaded long before she has
   * finished untying the thread, so this is invisible — but if the network is
   * genuinely gone, the gesture simply does not take, which is a truthful
   * thing for a stuck page to do and needs no error text.
   *
   * Phase 7 landed on exactly this seam, as the note here predicted, and did
   * not have to move it: `ready` now means the payload fetched AND decrypted.
   * A letter that will not decrypt — a corrupt blob, a key that never arrived
   * — is a page that does not come out of its envelope. Note what is NOT here:
   * no error branch, no message, no `status === 'error'` anywhere in this
   * component. Failure had to degrade to an envelope that stays shut, and the
   * way to guarantee that was to leave this line alone.
   */
  const canDraw = status === 'ready' && body !== null;

  /*
   * Whether the box at the bottom of the stage is her pigeonhole or her
   * drawer. It flips the instant the page is out, which on a re-read is
   * immediately — a letter from the archive never shows the pigeonhole,
   * because it did not come from one.
   *
   * The cross-fade is slow and it happens while she is looking at the letter
   * that has just unfolded in front of her, which is the point: she does not
   * watch a box turn into a drawer, she looks up at the end and the drawer is
   * where the box was.
   */
  const filed = phase === 'reading';
  const swap = { duration: prefersReduced ? 0 : 0.9, ease: [0.16, 1, 0.3, 1] as const };

  const stage = (
    <div
      ref={stageRef}
      className={styles.stage}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={entry.label ?? 'A letter'}
    >
      {/*
        The room going quiet around her hands.

        Not a scrim. A scrim is flat black at 50% and reads instantly as a web
        dialog, which BRIEF §4 rules out and the phase brief rules out again.
        This is the room's own darkness closing in from the edges — the same
        vignette the post office already has, drawn tighter, as though the
        lamp had narrowed to what she is holding.

        Deliberately NOT backdrop-filter. A blur here would force the browser
        to re-read the 120-pigeonhole wall underneath on every single frame of
        every gesture, which is exactly the thing that would cost the smooth
        60fps this phase has to hold on a phone.
      */}
      <motion.div
        className={styles.dim}
        initial={{ opacity: 0 }}
        animate={{ opacity: leaving ? 0 : 1 }}
        transition={{ duration: prefersReduced ? 0 : 0.55, ease: [0.16, 1, 0.3, 1] }}
        /* Tapping the room around the letter sets it down. Also physical. */
        onPointerDown={close}
        aria-hidden="true"
      />

      {/*
        THE WAY BACK, AT THE BOTTOM EDGE.

        It stays on screen for the entire sequence, dark and open. That is not
        decoration — it is the way back, permanently visible, so "put it back"
        never needs to be written down anywhere.

        THE SEAM PHASE 4 LEFT HERE. This is where the archive arrives, and it
        arrives as one change: what the front lip of this box IS.

        Until she has read it, the box is the pigeonhole she took it from, and
        it wears that pigeonhole's brass number. From the moment the page is in
        her hands it is the drawer, wearing a drawer's pull — because the
        letter is hers now and the wall is not where it goes any more. She
        never sees a letter travel back into a slot it has already left.

        Everything phase 4 built is untouched by this, exactly as that note
        promised: the dark interior is shared, the geometry is shared, the
        put-back gesture and its direction are shared, and OpeningSequence and
        Letter still animate down to the same place and still call the same
        onClose. Only the lip is swapped, and only under the letter she is
        holding, where she cannot watch it happen.
      */}
      <motion.div
        className={styles.slot}
        initial={{ y: '46%', opacity: 0 }}
        animate={{ y: leaving ? '46%' : '0%', opacity: leaving ? 0 : 1 }}
        transition={{ duration: prefersReduced ? 0 : 0.62, ease: [0.32, 0.08, 0.24, 1] }}
        aria-hidden="true"
      >
        <div className={styles.slotBack} />

        {/* The pigeonhole's lip, with the number she tapped on the wall. */}
        <motion.div
          className={styles.slotLip}
          initial={false}
          animate={{ opacity: filed ? 0 : 1 }}
          transition={swap}
        >
          <span className={styles.slotPlate}>{entry.slot}</span>
        </motion.div>

        {/* The drawer's front, with the same brass cup pull it has downstairs. */}
        <motion.div
          className={`${styles.slotLip} ${styles.drawerLip}`}
          initial={false}
          animate={{ opacity: filed ? 1 : 0 }}
          transition={swap}
        >
          <span className={styles.drawerPull}>
            <span className={styles.drawerPullCup} />
          </span>
        </motion.div>
      </motion.div>

      {/*
        Deliberately the default "sync" mode, not "wait".

        At the handoff she is holding both things for a moment: the page is
        rising out of the envelope as the empty envelope drops back toward the
        slot. "wait" would hold the page off until the envelope had finished
        leaving, and insert a dead beat into the exact moment the letter is
        meant to arrive in her hand.

        `onGone` is what actually unmounts the stage. Both children animate
        their own departure from the `leaving` flag and call it when they have
        finished — if the wall came back the instant she let go, the letter
        would teleport home rather than being put away.
      */}
      <AnimatePresence>
        {phase !== 'reading' ? (
          <OpeningSequence
            key="envelope"
            entry={entry}
            phase={phase}
            leaving={leaving}
            canDraw={canDraw}
            prefersReduced={prefersReduced}
            onAdvance={advance}
            onPutBack={close}
            onGone={onClose}
          />
        ) : (
          <Letter
            key="letter"
            entry={entry}
            body={body ?? ''}
            ceremony={ceremony}
            leaving={leaving}
            prefersReduced={prefersReduced}
            onPutBack={close}
            onGone={onClose}
          />
        )}
      </AnimatePresence>
    </div>
  );

  /*
   * Portalled to <body> rather than rendered where it sits in the tree.
   *
   * `position: fixed` escapes overflow, but it does NOT escape an ancestor
   * with a transform, a filter, or a perspective on it — any of those turn
   * the nearest such ancestor into the containing block and the "fixed" layer
   * quietly becomes a box inside the cabinet. The room components are free to
   * use all three, and should be. The portal makes that entirely their
   * business instead of a coupling this file has to know about.
   */
  return createPortal(stage, document.body);
}
