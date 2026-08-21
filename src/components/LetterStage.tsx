import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

import type { SealedAsset, WallEntry } from '../data/types';
import { isObjectItem, itemTypeOf } from '../data/types';
import { useSealed } from '../data/useSealed';
import { spools, useDeck } from '../data/useDeck';
import OpeningSequence from './OpeningSequence';
import Letter from './Letter';
import HeldObject from './HeldObject';
import Machine, { Projection } from './Machine';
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
 * So five of the steps are gestures she makes:
 *
 *   3. the envelope is removed  →  she lifts it out of the slot
 *   4. the clasp is released    →  she gives it the word (protected only)
 *   5. the thread unties        →  she pulls the loose end
 *   7. the envelope opens       →  she lifts the flap
 *   8. the letter unfolds       →  she draws the page out
 *
 * The rest are consequences, and consequences are the one thing that
 * legitimately plays on its own: the box sliding out when she taps it (2),
 * the wax giving way once the thread stops holding it (6), the page unfolding
 * once it is clear of the envelope, and the ink arriving.
 *
 * ---------------------------------------------------------------------------
 * THE CLASP IS A STEP IN OPENING, NOT A DOOR IN FRONT OF IT.
 *
 * BRIEF §11 puts it at step 4, and where it sits is the whole of its meaning. A
 * protected letter is not a letter she is refused — it is a letter she takes
 * out of the wall, holds, reads the hint on, and then gives the word to. The
 * pigeonhole does not behave differently; the envelope does not stay in its
 * box; nothing about the wall says "you may not have this one". §10 counts it
 * as Available for exactly that reason.
 *
 * And when the word is wrong, nothing happens. Not a message, not a shake, not
 * a count — the clasp holds, the way a real one would, and she can try again
 * as many times as she likes. See the effect below.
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

/**
 * The last phase used to be called 'reading', which was true while a letter was
 * the only thing in these pigeonholes. BRIEF §5 puts a cassette and a bouquet in
 * them too, and neither is read — so the phase is named for what is actually the
 * case at that point, which is that what was inside is now in her hands. What
 * happens next is decided by which of the four it is, and by nothing else.
 */
export type OpeningPhase =
  | 'presenting'
  | 'lift'
  | 'clasp'
  | 'thread'
  | 'flap'
  | 'draw'
  | 'inHand';

/**
 * The ceremony, in order. Never skipped; only ever stepped through.
 *
 * `clasp` is BRIEF §11 step 4 — "if it's protected, the brass clasp is released
 * first" — and it sits exactly where the brief puts it: after the envelope is
 * out of the slot and before the thread unties. An unprotected envelope walks
 * straight past it (see `next` below), so there is one list rather than two and
 * no branch anywhere that could put the steps in a different order.
 */
const PHASES: OpeningPhase[] = ['presenting', 'lift', 'clasp', 'thread', 'flap', 'draw', 'inHand'];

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

  const clasped = entry.protected === true;

  /*
   * THE WORD SHE TYPED, AND WHERE IT LIVES.
   *
   * Here, in component state, for as long as this stage is mounted, and
   * absolutely nowhere else. It is not saved, not put in her history, not
   * cached between openings, and not lifted into the room. Closing the letter
   * unmounts this component and the word goes with it — so re-opening a
   * protected letter from the archive asks for it again, which is correct: BRIEF
   * §8.1 gives the key no storage of any kind, and a "remember this" would be
   * exactly that storage wearing a friendlier name.
   *
   * Null means she has not tried yet. An unprotected letter never leaves null.
   */
  const [password, setPassword] = useState<string | null>(null);

  /*
   * A clasped envelope fetches nothing until she has typed something. Passing
   * null here is the hook's "nothing selected" case — see useSealed.ts —
   * so an unopened protected item does not touch the network at all, and the
   * blob it names is never even requested.
   */
  /*
   * `blob` is optional on a WallEntry now, because an in-transit docket has no
   * sealed payload to name. Nothing can route a docket here — the wall only
   * opens a slot in the Available state, and a docket is never in it — so a
   * missing blob is not a case to handle so much as one to refuse to invent a
   * fetch for. Null means "nothing to ask for", which is the hook's own idle.
   */
  const { payload, status } = useSealed(
    clasped && password === null ? null : (entry.blob ?? null),
    password,
  );

  /*
   * WHERE THE STAGE OPENS.
   *
   *   first time            → 'presenting', and the whole ceremony follows
   *   re-read, unprotected  → 'inHand'. She owns it; see the note above.
   *   re-read, PROTECTED    → 'clasp'. She owns it, and she still has to give
   *                           it the word.
   *
   * That last case is not a ceremony being re-imposed on her, and the
   * distinction matters. The gestures are skipped exactly as they are for any
   * other re-read — no lifting, no thread, no flap. What cannot be skipped is
   * the word, because BRIEF §8.1 gives the derived key no storage of any kind:
   * it existed in memory while she was reading and it is genuinely gone now.
   * There is nothing this component could do to remember it that would not be
   * the storage the brief forbids.
   */
  const [phase, setPhase] = useState<OpeningPhase>(
    ceremony ? 'presenting' : clasped ? 'clasp' : 'inHand',
  );
  const [leaving, setLeaving] = useState(false);

  /**
   * The next phase after this one, skipping the clasp on an envelope that has
   * no clasp on it.
   *
   * A single list with one skip rather than two lists, so there is no way for
   * the protected and unprotected ceremonies to drift into different orders.
   */
  const next = useCallback(
    (current: OpeningPhase): OpeningPhase => {
      const step = PHASES[Math.min(PHASES.indexOf(current) + 1, PHASES.length - 1)];
      return step === 'clasp' && !clasped ? 'thread' : step;
    },
    [clasped],
  );

  const advance = useCallback(() => setPhase(next), [next]);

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

  /* ------------------------------------------------------------------
   * THE CLASP GIVES WAY, OR NOTHING HAPPENS.
   *
   * This is the entire wrong-password behaviour, and its whole design is in
   * what it does NOT contain. There is no else branch. There is no error state
   * read anywhere, no counter, no timeout, no message, no shake. A wrong word
   * produces exactly one thing: the phase does not change, so the clasp is
   * still there and the envelope is still shut.
   *
   * BRIEF §8.1 asks for "the same physical refusal a sealed envelope gives —
   * the seal simply doesn't break", and a real clasp does not tell you it was
   * the wrong key. She can try as many times as she likes; nothing counts, and
   * nothing gets worse.
   *
   * The right word is recognised by the only thing that could honestly
   * recognise it: the payload actually decrypting. AES-GCM is authenticated, so
   * "the letter came out" and "the key was correct" are the same event, and
   * there is nothing here comparing her word to a stored one — there is no
   * stored one to compare it to.
   * ---------------------------------------------------------------- */
  useEffect(() => {
    if (phase !== 'clasp' || status !== 'ready') return;
    /*
     * On a first opening the clasp hands over to the thread, which is BRIEF
     * §11's order. On a re-read there is no thread to untie and no flap to
     * lift — the word was the only thing left between her and a letter she
     * already owns, so the page is what comes next.
     */
    setPhase(ceremony ? 'thread' : 'inHand');
  }, [phase, status, ceremony]);

  /*
   * She has the page. That is what "read" means, and it is recorded here
   * rather than on close — see the note on `onRead` above.
   *
   * Safe to fire on every render that lands in this phase: the store bails out
   * when the letter is already recorded, so a re-read costs one comparison and
   * never touches storage or the date she first opened it.
   */
  useEffect(() => {
    if (phase === 'inHand' && entry.blob !== undefined) onRead?.(entry.blob);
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
  const canDraw = status === 'ready' && payload !== null;

  /*
   * WHAT IS INSIDE — BRIEF §11 step 8, "what's inside decides what happens next".
   *
   * This is the only place in the project where that decision is taken, and it
   * amounts to two lines: a letter unfolds into a page, and the other three come
   * free of their wrapping as objects she is holding. Everything before this
   * point is identical for all four — the same box, the same lift, the same
   * clasp, the same untying, the same paper falling open.
   */
  const type = itemTypeOf(entry);
  const held = isObjectItem(type);

  /* ------------------------------------------------------------------
   * THE MACHINE (BRIEF §5.3).
   *
   * WHAT IT CAN PLAY IS DECIDED BY THE PAYLOAD, NOT BY THE MANIFEST.
   *
   * A tape looks for the first audio asset it was sealed with and a disc for
   * the first video, and if there is not one the machine never arrives. That is
   * taken from the decrypted contents rather than from `itemType` on the wall
   * deliberately: itemType is published and is only what KIND of mail this is,
   * and a cassette drawn on a wall is not a promise that a recording came with
   * it. The bytes are.
   *
   * It also means a tape whose payload is still in flight — which is the case
   * for about half a second when she reopens one from the drawer — simply has
   * no machine yet. That is the whole of how the wait is covered, and it is why
   * there is no spinner here and nothing to disable: a cabinet rising out of the
   * counter when the recording is ready reads as the room getting on with it,
   * where a brass lever that refuses to move would read as a broken machine.
   * ---------------------------------------------------------------- */
  const wants: SealedAsset['kind'] | null =
    type === 'tape' ? 'audio' : type === 'disc' ? 'video' : null;

  const asset = useMemo(() => {
    if (wants === null || payload === null) return null;
    return payload.assets.find((one) => one.kind === wants) ?? null;
  }, [wants, payload]);

  const deck = useDeck(asset);

  /*
   * Whether the cabinet is standing up out of the counter.
   *
   * It comes up on its own the moment there is something to play and goes back
   * down when she presses eject — see the note in Machine.tsx about why those
   * are the only two states and why that is what keeps "downward" meaning one
   * thing. Held here rather than in the machine because the object in her hand
   * has to know it too: it is what the drag hands the tape to.
   */
  const [deckUp, setDeckUp] = useState(true);
  const lower = useCallback(() => setDeckUp(false), []);

  /* A machine on the counter, with its slot open and nothing in it. */
  const machine = asset !== null && phase === 'inHand';
  const reels = spools(deck.position);

  /*
   * THE ROOM GOING DARK FOR THE PICTURE.
   *
   * Follows the LAMP and not the transport — `started`, not `running`. A room
   * that came back up every time she paused would flash the whole post office
   * on and off around her, and a projectionist does not put the house lights up
   * between reels. So it happens exactly twice: down when she first pulls the
   * lever, and up when she takes the disc off the spindle.
   */
  const projecting = type === 'disc' && deck.started;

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
  const filed = phase === 'inHand';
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
        animate={{
          opacity: leaving ? 0 : 1,
          /*
           * The room itself, going down for the picture and coming back after
           * (BRIEF §5.3). Not a second scrim laid over the first — the same
           * darkness this stage already has, drawn deeper, so there is one
           * thing dimming the room rather than two that have to agree.
           */
          backgroundColor: projecting ? 'rgba(6, 3, 1, 0.95)' : 'rgba(12, 7, 3, 0.72)',
        }}
        transition={{ duration: prefersReduced ? 0 : 0.9, ease: [0.16, 1, 0.3, 1] }}
        /*
         * Tapping the room around the letter sets it down. Also physical.
         *
         * NOT WHILE SOMETHING IS IN THE MACHINE, and that exception is not a
         * special case so much as the same rule read correctly. A letter in her
         * hand is put down by putting it down; a tape in a deck is not hers to
         * put down until she has taken it out, and the eject key is how she
         * does that. Without this, a stray touch on the wall halfway through a
         * projected film — which is most of the screen, deliberately, because
         * §5.3 wants it filling the frame — would end the whole thing.
         *
         * Escape still closes, from a keyboard, which is the one hand that
         * cannot press a brass key.
         */
        onPointerDown={deck.loaded ? undefined : close}
        aria-hidden="true"
      />

      {/*
        THE PICTURE, ON THE WALL BEHIND THE MACHINE.

        Here, between the darkened room and everything she is holding, because
        that is where a thrown picture actually is — the cabinet and the disc
        are in the foreground and the wall is behind them. See the long note in
        Machine.tsx about the fit and about why the element is moved here rather
        than created here.
      */}
      {type === 'disc' && (
        <Projection video={deck.video} lit={deck.started} prefersReduced={prefersReduced} />
      )}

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
        /*
         * IT GOES OUT WITH THE ROOM WHILE THE PROJECTOR IS RUNNING.
         *
         * Not a z-index fix dressed up as a mood. The box is a 270px slab of
         * dark timber standing between her and the wall, and the picture is
         * thrown ONTO that wall — so with it lit, the drawer would take a bite
         * out of the bottom of the image, which is the one outcome §5.3 rules
         * out by name when it chose projection over a peephole.
         *
         * Going dark is also simply what happens. The room has been taken down
         * for the film and the drawer is part of the room; a piece of furniture
         * that stayed lit while everything around it went out would be the only
         * thing in here not obeying the lamp.
         */
        animate={{
          y: leaving ? '46%' : '0%',
          opacity: leaving || projecting ? 0 : 1,
        }}
        transition={{
          duration: prefersReduced ? 0 : projecting ? 0.9 : 0.62,
          ease: [0.32, 0.08, 0.24, 1],
        }}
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
        {phase !== 'inHand' ? (
          <OpeningSequence
            key="envelope"
            entry={entry}
            /*
             * What is written on the object inside, once it has decrypted. It
             * reaches the wrap so that a cassette's label is already written on
             * by the time she draws it out — the tape does not acquire its
             * handwriting in the half-second after it leaves the sleeve.
             *
             * Undefined until the payload arrives, and on a clasped item that
             * means until she has given it the word. A label filling itself in
             * while the clasp was still shut would be the contents leaking past
             * the lock.
             */
            title={payload?.title}
            phase={phase}
            leaving={leaving}
            canDraw={canDraw}
            prefersReduced={prefersReduced}
            /*
             * The attempt goes straight into state and nothing comes back.
             * There is no return value to inspect and no callback saying
             * whether it worked, because "whether it worked" is not a thing
             * this component is allowed to report — the effect above watches
             * for the letter arriving, and silence is the other outcome.
             */
            onTryPassword={setPassword}
            /*
             * WHETHER THE MACHINE IS STILL TURNING — not whether it worked.
             *
             * This is the one thing about an attempt that goes back down to the
             * envelope, and it is safe to send precisely because it is the same
             * for both answers: 'loading' begins when the press makes contact
             * and ends when the browser has finished deriving and trying the
             * key, whether that key opened anything or not. A right word and a
             * wrong one are identical through this prop.
             *
             * It is emphatically NOT `status === 'error'`, which is the thing
             * that must never leave this component. useSealed sets that,
             * and the note in it is clear that nothing may render it — see also
             * the effect above, which has no else branch for the same reason.
             *
             * What it buys is that the press holds down for as long as the
             * 600,000 PBKDF2 rounds actually take on her phone instead of for a
             * number somebody guessed, so the pause reads as a machine under
             * load rather than as a site that has stopped responding.
             */
            working={status === 'loading'}
            onAdvance={advance}
            onPutBack={close}
            onGone={onClose}
          />
        ) : held ? (
          /*
           * FLOWERS, A CASSETTE OR A DISC — out of its wrapping and in her hand.
           *
           * This is where the session that built the four item types stops, on
           * purpose. BRIEF §5.3 sends a tape and a disc to a machine that lives
           * in the room, and that machine is the next session's work; half of
           * one would be worse than none, because an `<audio>` tag standing in
           * until the brass cabinet arrives is exactly the "media player
           * embedded in a page" that §5.3 and §9 both forbid — and the fastest
           * way for a placeholder to become permanent is for it to work.
           *
           * So the seam is here, and it is a real one rather than a comment: the
           * object is in her hand, fully drawn, with its handwritten label
           * readable, and the only thing she can do with it is put it down. What
           * the machine will add is one more thing she can do with it — carry it
           * to the counter — and nothing about this component has to be undone
           * for that to happen. See the note in HeldObject.tsx.
           */
          <HeldObject
            key="object"
            entry={entry}
            payload={payload}
            ceremony={ceremony}
            leaving={leaving}
            prefersReduced={prefersReduced}
            /*
             * The slot is open below her hands only while the cabinet is
             * actually up and empty. The moment it is loaded, or the moment she
             * has pressed eject and the cabinet is on its way down, the
             * downward gesture goes back to meaning what it means everywhere
             * else in this project.
             */
            mouthOpen={machine && deckUp && !deck.loaded}
            loaded={deck.loaded}
            spoolL={deck.loaded ? reels.left : undefined}
            spoolR={deck.loaded ? reels.right : undefined}
            onLoad={deck.load}
            onPutBack={close}
            onGone={onClose}
          />
        ) : (
          <Letter
            key="letter"
            entry={entry}
            body={payload?.body ?? ''}
            ceremony={ceremony}
            leaving={leaving}
            prefersReduced={prefersReduced}
            onPutBack={close}
            onGone={onClose}
          />
        )}
      </AnimatePresence>

      {/* ----------------------------------------------------------------
        THE MACHINE, ON THE COUNTER BELOW HER HANDS.

        Rendered outside the AnimatePresence above rather than inside it,
        because it is not one of the things that swap over at the handoff — the
        envelope leaving and the object arriving are alternatives to each other
        and this is neither. It arrives when there is something to play and
        lowers itself when she is done, on its own clock.

        It sits above the held object in the stage's stack (see z-index in
        Machine.module.css), which is what makes the cassette disappear into the
        slot with no clipping anywhere. Same trick as the pigeonhole's lip.
      ---------------------------------------------------------------- */}
      {machine && (
        <Machine
          kind={type === 'disc' ? 'disc' : 'tape'}
          deck={deck}
          raised={deckUp}
          leaving={leaving}
          prefersReduced={prefersReduced}
          onEject={lower}
        />
      )}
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
