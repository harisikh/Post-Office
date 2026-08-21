import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { PanInfo } from 'framer-motion';
import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useMotionValue,
  useTransform,
} from 'framer-motion';

import type { WallEntry } from '../data/types';
import { isObjectItem, itemTypeOf } from '../data/types';
import { envelopeVars } from '../data/envelope';
import { cassetteVars, discVars, parcelStyle } from '../data/objects';
import type { OpeningPhase } from './LetterStage';
import MailObject from './MailObject';
import StampWheel from './StampWheel';
import styles from './OpeningSequence.module.css';

/**
 * THE ENVELOPE IN HER HAND, AND THE THINGS SHE DOES TO IT.
 *
 *   lift    she pulls it up out of the slot          (BRIEF §11.3)
 *   clasp   she gives it the word — protected only   (BRIEF §11.4)
 *   thread  she draws the loose end sideways         (BRIEF §11.5)
 *   flap    she lifts the flap open                  (BRIEF §11.7)
 *   draw    she pulls the page up and out            (BRIEF §11.8)
 *
 * Between thread and flap the wax gives way on its own (BRIEF §11.6). That
 * one is a beat rather than a gesture, and deliberately so: the thread was
 * what held the seal under tension, so the seal breaking is a *consequence*
 * of what she just did, not a separate act. Asking her to also prise the wax
 * apart with a finger would be busywork — the difference between a ceremony
 * and a chore is whether every step is something a person would actually do.
 *
 * ---------------------------------------------------------------------------
 * WHY EVERY GESTURE IS UP OR SIDEWAYS
 *
 * Downward is reserved, everywhere, for putting the envelope back — see the
 * long note in LetterStage.tsx. That reservation is what makes the sequence
 * interruptible without a cancel button: at any of these four steps she can
 * push the envelope back down into its slot and it goes away unopened.
 *
 * It also makes the sequence unskippable, for free. There is no step that can
 * be reached except by performing the one before it, so there is nothing to
 * skip *to*. No timer to wait out and no button that jumps to the end.
 *
 * ---------------------------------------------------------------------------
 * A GESTURE IS NOT THE ONLY WAY IN
 *
 * Every handle below is focusable and answers to Enter and Space. A keyboard
 * and a screen reader cannot drag, and the alternative to this is a letter
 * that simply cannot be opened. The steps stay in the same order and still
 * happen one at a time, so nothing is skipped — it is the same ceremony, made
 * with a different hand.
 *
 * ---------------------------------------------------------------------------
 * FOUR KINDS OF MAIL, ONE CEREMONY.
 *
 * BRIEF §5 puts flowers, a cassette and a disc in these pigeonholes alongside
 * the letters, and §11 gives all four the same eight steps, diverging only at
 * the last one: "what's inside decides what happens next."
 *
 * So this component did not gain a second sequence, and it must not. The five
 * gestures above are unchanged for every kind of mail, in the same order, on
 * the same handles, with the same commit thresholds and the same put-back rule.
 * What is swapped is only WHAT THEY ACT ON:
 *
 *   letter   an envelope. Its thread unties, its wax parts, its flap lifts, and
 *            a page is drawn out of it.
 *   the rest a wrap that is open at one edge — a florist's cone, a paper sleeve.
 *            Its band unties, the paper falls open, and an OBJECT is drawn out.
 *
 * There is no wax on a wrap, and that is not a step skipped. Wax is poured onto
 * a flap and a wrap has none; a band around a sleeve is what actually holds one
 * shut. The untying gesture is the same single gesture either way, so the beat
 * BRIEF §11 spends on the seal giving way is spent here on the paper falling
 * open — a consequence of what she just did, which is what step 6 was for.
 *
 * The two paper motions are driven CONTINUOUSLY, off the same drag values the
 * envelope's flap uses, through two custom properties: `--untied` as the band
 * comes off and `--open` as the wrap falls away. A wrap that snapped open on
 * commit would be the one place in this ceremony where her hand stopped being
 * connected to the paper.
 */

/**
 * How far through a pull she has to get before it takes, as a fraction of the
 * full travel. Low enough that a committed gesture always succeeds; high
 * enough that brushing the screen never opens a letter by accident.
 */
const COMMIT = 0.4;

/** A fast flick counts even if it was short. Pixels per second. */
const FLICK = 460;

/**
 * How far the envelope comes up out of the slot, as a fraction of its long edge.
 *
 * Named rather than written twice, because the layout effect that places an
 * already-lifted envelope has to reach the same answer as `rise` below without
 * going through React state — see the note there. StampWheel.module.css solves
 * for the same number in CSS to place its bed; if this changes, that changes.
 */
const RISE = 0.62;

interface OpeningSequenceProps {
  entry: WallEntry;
  /**
   * What is written on the object inside, once it has been decrypted — the
   * cassette's handwritten label, the disc sleeve's spine.
   *
   * Undefined until the payload arrives, which is correct rather than merely
   * convenient: on a clasped item it never arrives at all until she has given
   * it the word, and a label that filled itself in while the clasp was still
   * shut would be the contents leaking past the lock.
   */
  title?: string;
  phase: OpeningPhase;
  /** True once she has asked for the envelope to go back in its slot. */
  leaving: boolean;
  /** False until the letter body has arrived; the page will not come out. */
  canDraw: boolean;
  prefersReduced: boolean;
  /**
   * Called with a word she wants to try against the clasp.
   *
   * It returns nothing, and there is deliberately no companion callback saying
   * whether it worked. A right word makes the letter arrive and the stage moves
   * on; a wrong one does nothing at all, which is the whole of BRIEF §8.1's
   * refusal. Nothing in this component is told which happened, so nothing in
   * this component can accidentally report it.
   */
  onTryPassword: (password: string) => void;
  /**
   * True while an attempt is being derived and tried.
   *
   * NOT whether it worked, and the distinction is the whole of BRIEF §8.1. This
   * goes true when the press makes contact and false when the browser has
   * finished, and it does exactly that for a right word and a wrong one — the
   * two are indistinguishable through this prop, which is why it is safe for a
   * component forbidden to know the outcome to be given it.
   *
   * The stamp-wheel uses it to hold the press down for as long as the mechanism
   * is actually turning over, rather than for a guessed number of milliseconds.
   * See the note at the top of StampWheel.tsx.
   */
  working: boolean;
  onAdvance: () => void;
  onPutBack: () => void;
  /** Called when the envelope has finished going home and may be unmounted. */
  onGone: () => void;
}

export default function OpeningSequence({
  entry,
  title,
  phase,
  leaving,
  canDraw,
  prefersReduced,
  onTryPassword,
  working,
  onAdvance,
  onPutBack,
  onGone,
}: OpeningSequenceProps) {
  const envelopeRef = useRef<HTMLDivElement>(null);

  /*
   * WHAT SHE IS ACTUALLY HOLDING.
   *
   * `isWrap` is true for the three kinds that arrive in something open at one
   * edge rather than in a sealed envelope. It is the only branch in this
   * component, and everything it governs is a matter of what is drawn — never
   * of which gestures exist, what order they come in, or what commits them.
   */
  const type = itemTypeOf(entry);
  const isWrap = isObjectItem(type);

  /*
   * Every travel distance in this component is a fraction of the envelope's
   * real measured size, not a fixed pixel count. The envelope is sized in vw
   * and capped in px, so on a small phone it is meaningfully smaller than on
   * a large one — and a 120px pull that feels right on a 6.7" screen is most
   * of the way across a 4.7" one. Measuring keeps the *gesture* the same size
   * relative to the object, which is what her hand is actually judging.
   *
   * The placeholder only survives until the layout effect below runs, which
   * is before the first paint.
   */
  const [size, setSize] = useState({ width: 300, height: 214 });

  useLayoutEffect(() => {
    const element = envelopeRef.current;
    if (element === null) return undefined;

    const measure = () => {
      setSize({ width: element.offsetWidth, height: element.offsetHeight });
    };
    measure();

    /* Rotating the phone changes every one of these distances. */
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  /*
   * The envelope is landscape, so its measured WIDTH is its long edge — and
   * while it is standing in the slot that long edge is the vertical one. The
   * rise is therefore taken from the width, not the height.
   *
   * A WRAP IS NOT FILED ON ITS SIDE, so its long edge is already the vertical
   * one and the rise comes off its height instead. Getting this wrong does not
   * look wrong, which is why it is worth stating: it would simply make the lift
   * on a cassette a third of the distance it should be, and the gesture would
   * feel like the object was stuck.
   */
  const rise = (isWrap ? size.height : size.width) * RISE;
  const threadPull = rise;
  const flapPull = size.height * 0.34;
  const drawPull = size.height * 0.52;

  /* --- the envelope's own position, in the slot or in her hand ---------- */
  const envelope = useAnimationControls();

  /*
   * HOW THE ENVELOPE TURNS UPRIGHT.
   *
   * On the wall it is stood on its short edge, the way mail sits in a sorting
   * frame. In her hand it is landscape. It has to get from one to the other,
   * and the way it does that is the single reason the rotation does not feel
   * like a flourish: it is not an animation that plays after the lift, it IS
   * the lift. The angle is derived from the envelope's own travel, so it turns
   * exactly as fast as she pulls, stops when she stops, and turns back down if
   * she lets go without committing.
   *
   * This is why `y` is a motion value owned here rather than left to the
   * animation controls. The drag writes into it, the controls animate it, and
   * the rotation reads it — so all three stay in agreement without any of them
   * knowing about the others. useTransform clamps by default, so the elastic
   * overshoot at either end of the drag cannot push it past upright.
   */
  const envY = useMotionValue(0);
  /*
   * ONLY AN ENVELOPE TURNS.
   *
   * It turns because it is FILED on its short edge, the way mail stands in a
   * sorting frame, and has to come upright to be held. Nothing else on this
   * wall is filed that way: a bouquet stands in its box, a sleeve stands in its
   * box, and turning either of them ninety degrees on the way out would be
   * rotating an object that was never on its side — which reads not as a
   * flourish but as a mistake.
   */
  const envRotate = useTransform(envY, [0, -rise], [isWrap ? 0 : 90, 0]);

  /*
   * ALREADY IN HER HAND, WHEN THE STAGE DID NOT OPEN AT THE BEGINNING.
   *
   * A protected letter re-read from the archive opens straight at the clasp:
   * she owns it, so the lifting gesture is skipped, but the word is not (see
   * LetterStage.tsx). The envelope therefore has to START out of the slot and
   * turned upright — otherwise it would sit filed on its short edge with a
   * clasp entry floating over it, which is a picture of nothing.
   *
   * Written once, on mount, after the layout effect above has measured the
   * envelope and `rise` is a real number. A ref rather than a phase check
   * because during the ordinary sequence `onAdvance` fires in the same tick as
   * `envelope.start`, so there is one render where the phase is past 'lift' and
   * the envelope is still animating up from zero — a phase-based version would
   * snap it to the top mid-flight and eat the whole gesture.
   */
  const startedInHand = useRef(phase !== 'presenting' && phase !== 'lift');
  useLayoutEffect(() => {
    if (!startedInHand.current) return;

    /*
     * MEASURED OFF THE DOM, NOT OFF `rise`.
     *
     * `rise` is derived from the `size` STATE, and on the very first layout
     * pass that state is still the placeholder this component mounts with —
     * 300 by 214, which is nobody's envelope. The measuring effect above runs
     * in the same pass and does call setSize, but a layout effect closes over
     * the render it belongs to, so this one would still read the placeholder,
     * consume its one-shot flag, and never get another chance.
     *
     * The result was a re-read letter hanging about fifty pixels too high for
     * the rest of its life on screen. That was survivable while the clasp step
     * was a floating text box and became obvious the moment there was a machine
     * for the envelope to sit ON: the paper hovered above the bed and the press
     * came down through the top of it.
     *
     * The element itself is already laid out by the time a layout effect runs,
     * so asking it is both correct and available a pass earlier than the state
     * is. Guarded on a real width, because a display:none ancestor would report
     * zero and pin the envelope to the bottom of the slot.
     */
    const element = envelopeRef.current;
    if (element === null || element.offsetWidth === 0) return;

    startedInHand.current = false;
    /* The same edge `rise` is taken from — see the note there. */
    envY.set(-((isWrap ? element.offsetHeight : element.offsetWidth) * RISE));
  }, [rise, envY, isWrap]);

  /* --- the three handles, each reading its own travel ------------------- */
  const threadX = useMotionValue(0);
  const threadControls = useAnimationControls();
  const flapY = useMotionValue(0);
  const flapControls = useAnimationControls();
  const drawY = useMotionValue(0);
  const drawControls = useAnimationControls();

  const [cracked, setCracked] = useState(false);

  /*
   * Two ways paper moves, and only two.
   *
   *   settle    it arrives somewhere and stays: out of the slot, open, gone
   *   snapBack  she did not commit, so it returns to where it was
   *
   * Memoised because half the handlers below close over them. Rebuilt every
   * render, these would quietly defeat every useCallback in the file and put
   * a fresh drag handler on the envelope on each frame of a drag.
   *
   * Reduce Motion collapses both to zero. What she does is unchanged; what
   * plays back at her afterwards is not.
   */
  const settle = useMemo(
    () => (prefersReduced ? { duration: 0 } : { duration: 0.62, ease: [0.16, 1, 0.3, 1] as const }),
    [prefersReduced],
  );
  const snapBack = useMemo(
    () =>
      prefersReduced ? { duration: 0 } : { duration: 0.34, ease: [0.22, 0.61, 0.36, 1] as const },
    [prefersReduced],
  );

  /* ------------------------------------------------------------------
   * Going home.
   *
   * The same journey whether she backed out at the thread or finished the
   * whole letter: the envelope goes back down into the box it came from.
   * ---------------------------------------------------------------- */
  useEffect(() => {
    if (!leaving) return;
    void envelope.start({ y: 0, transition: settle }).then(onGone);
  }, [leaving, envelope, settle, onGone]);

  /*
   * The wax is not touched. It simply stops being held: the thread comes off,
   * and a beat later the seal parts along its own line. Long enough that she
   * reads it as caused by what she did, short enough that she is not waiting.
   */
  useEffect(() => {
    if (phase !== 'flap' || cracked) return undefined;
    const timer = window.setTimeout(() => setCracked(true), prefersReduced ? 0 : 180);
    return () => window.clearTimeout(timer);
  }, [phase, cracked, prefersReduced]);

  /* ------------------------------------------------------------------
   * STEP 3 — she lifts the envelope out of the slot.
   *
   * This is also the step that owns putting it back, at every later step:
   * the envelope stays draggable the whole time, and downward always means
   * the same thing.
   * ---------------------------------------------------------------- */
  const onEnvelopeDragEnd = useCallback(
    (_event: unknown, info: PanInfo) => {
      const wantsOut = info.offset.y < -rise * COMMIT || info.velocity.y < -FLICK;
      const wantsBack = info.offset.y > rise * COMMIT || info.velocity.y > FLICK;

      if (phase === 'lift') {
        if (wantsOut) {
          void envelope.start({ y: -rise, transition: settle });
          onAdvance();
        } else {
          void envelope.start({ y: 0, transition: snapBack });
        }
        return;
      }

      /* Already out. The only thing a drag can now do is put it away. */
      if (wantsBack) {
        onPutBack();
      } else {
        void envelope.start({ y: -rise, transition: snapBack });
      }
    },
    [phase, rise, envelope, settle, snapBack, onAdvance, onPutBack],
  );

  /* ------------------------------------------------------------------
   * STEP 4 — she draws the thread off.
   * ---------------------------------------------------------------- */
  const finishThread = useCallback(() => {
    void threadControls.start({ x: threadPull, opacity: 0, transition: settle });
    onAdvance();
  }, [threadControls, threadPull, settle, onAdvance]);

  const onThreadDragEnd = useCallback(
    (_event: unknown, info: PanInfo) => {
      if (info.offset.x > threadPull * COMMIT || info.velocity.x > FLICK) {
        finishThread();
      } else {
        void threadControls.start({ x: 0, transition: snapBack });
      }
    },
    [threadPull, finishThread, threadControls, snapBack],
  );

  /* ------------------------------------------------------------------
   * STEP 6 — she lifts the flap.
   * ---------------------------------------------------------------- */
  const finishFlap = useCallback(() => {
    void flapControls.start({ y: -flapPull, transition: settle });
    onAdvance();
  }, [flapControls, flapPull, settle, onAdvance]);

  const onFlapDragEnd = useCallback(
    (_event: unknown, info: PanInfo) => {
      if (info.offset.y < -flapPull * COMMIT || info.velocity.y < -FLICK) {
        finishFlap();
      } else {
        void flapControls.start({ y: 0, transition: snapBack });
      }
    },
    [flapPull, finishFlap, flapControls, snapBack],
  );

  /* ------------------------------------------------------------------
   * STEP 7 — she draws the page out.
   *
   * ONE PULL IS ENOUGH, EVEN WHEN THE CONTENTS ARE STILL ARRIVING.
   *
   * `canDraw` is false until the sealed blob has both downloaded and
   * decrypted, and for a letter that is five kilobytes and instant. For the
   * disc it is nearly seventeen megabytes, and on a phone away from wifi that
   * is several seconds — during which this used to answer a completed pull by
   * sliding the contents back down into the sleeve and saying nothing. Pull,
   * nothing; pull again, and now it comes. An object that ignores the first
   * time you do a thing to it is an object that is broken.
   *
   * So the pull is not refused, it is REMEMBERED. The disc stays where she
   * pulled it to — held at the top of its travel, plainly out of the sleeve
   * and plainly not finished — and the step completes itself the moment the
   * contents land. She does the gesture once, which is how many times a person
   * should have to do a gesture.
   *
   * What has not changed is the rule the gate exists for: nothing comes out
   * before the thing inside it has actually arrived. She never gets a blank
   * page or a disc of nothing. She only stops being told to ask twice.
   * ---------------------------------------------------------------- */
  const [drawWanted, setDrawWanted] = useState(false);

  const finishDraw = useCallback(() => {
    if (!canDraw) {
      setDrawWanted(true);
      void drawControls.start({ y: -drawPull, transition: settle });
      return;
    }
    onAdvance();
  }, [canDraw, drawControls, drawPull, settle, onAdvance]);

  /* The contents arrived after she pulled. Finish the pull she already made. */
  useEffect(() => {
    if (!drawWanted || !canDraw || leaving) return;
    setDrawWanted(false);
    onAdvance();
  }, [drawWanted, canDraw, leaving, onAdvance]);

  const onDrawDragEnd = useCallback(
    (_event: unknown, info: PanInfo) => {
      if (info.offset.y < -drawPull * COMMIT || info.velocity.y < -FLICK) {
        finishDraw();
      } else {
        void drawControls.start({ y: 0, transition: snapBack });
      }
    },
    [drawPull, finishDraw, drawControls, snapBack],
  );

  /* ------------------------------------------------------------------
   * Derived motion. These are the parts that follow her finger continuously
   * rather than snapping between states — which is the whole difference
   * between handling a thing and pressing a button that plays a clip.
   * ---------------------------------------------------------------- */

  /* The wrap shortens toward the right as the free end is drawn out. */
  const threadScale = useTransform(threadX, [0, threadPull], [1, 0]);
  const threadFade = useTransform(threadX, [0, threadPull * 0.8, threadPull], [1, 1, 0]);

  /*
   * THE SAME TWO DRAGS, HANDED TO A WRAP AS PLAIN NUMBERS.
   *
   * A wrap has no flap to hinge and no twine element of its own out here — its
   * band and its paper are drawn by MailObject, which is also what draws them
   * on the wall. So instead of animating elements, these two publish how far
   * through each gesture she is, as custom properties, and the wrap's own
   * stylesheet spends them.
   *
   * That indirection is what keeps one object in one place. The alternative was
   * a second copy of a bouquet's paper living in this file for the hand-sized
   * case, which is precisely the duplication src/data/objects.ts exists to
   * prevent — and it would have been the copy that drifted, because it is the
   * one that moves.
   */
  const untied = useTransform(threadX, [0, threadPull], [0, 1]);
  const opened = useTransform(flapY, [0, -flapPull], [0, 1]);
  /*
   * Stops short of flat. A folded-back flap keeps some spring in it — creased
   * card never lies down completely — and the last few degrees are also what
   * would send it sailing up over the wall behind her.
   */
  const flapAngle = useTransform(flapY, [0, -flapPull], [0, -152]);
  const pageRise = useTransform(drawY, [0, -drawPull], [0, -drawPull]);

  /*
   * A handle must not let its drag reach the envelope underneath it, or
   * tugging the thread would also try to put the envelope back in the slot.
   */
  const stopBubble = useCallback((event: PointerEvent) => event.stopPropagation(), []);

  const onHandleKey = useCallback(
    (event: KeyboardEvent, run: () => void) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      run();
    },
    [],
  );

  /* ------------------------------------------------------------------
   * SHE BRINGS IT DOWN TO THE MACHINE.
   *
   * The wheels are on the counter, not on the envelope, so the clasp step is
   * not something that happens TO the letter in mid-air — she lowers it onto
   * the press. That is the whole staging: the machine rises out of the counter,
   * the envelope comes down to meet it, and the two are in contact for as long
   * as the clasp is shut. Nothing appears over the wall and nothing floats.
   *
   * The drop is written onto the hand wrapper rather than onto the envelope,
   * and the long note in OpeningSequence.module.css says why: the envelope's
   * own `y` is the gesture, its rotation is derived from that same value, and
   * adding a resting position to it would turn the envelope back onto its edge.
   *
   * A share of the envelope's own height, like every other distance in this
   * file, so it is the same move on a 4.7" screen as on a 6.7" one. The machine
   * solves for the identical number in CSS — see --bed-drop over there. The two
   * have to agree or the paper hovers above the bed.
   */
  const bedDrop = size.height * 0.3;

  /*
   * It goes down when the machine is there to receive it, and comes back up if
   * she puts the letter away. Every other phase leaves it in her hand.
   */
  const atMachine = phase === 'clasp' && !leaving;

  const dragEnabled = !leaving && phase !== 'presenting';

  /**
   * Still closed the way it came off the wall: twine on, clasp on, writing
   * showing. Everything drawn on the front of the envelope is gated on this,
   * because the moment the flap starts to lift, the paper all of it is written
   * on is swinging up and away — ink that stayed behind would be ink floating
   * off the thing it was written on.
   */
  const tied = phase === 'lift' || phase === 'clasp' || phase === 'thread';

  /**
   * The wrap's own seeded variables, or nothing at all for an envelope.
   *
   * A parcel's are computed by the same call that produces its blooms, and only
   * the variable half is wanted here — the bunch itself is drawn by MailObject
   * further down, from its own call. Both calls are pure functions of one seed,
   * so they cannot disagree; what would disagree is two lists of flowers.
   */
  const wrapVars: Record<string, string> =
    type === 'bouquet'
      ? parcelStyle(entry.seed).vars
      : type === 'tape'
        ? cassetteVars(entry.seed)
        : type === 'disc'
          ? discVars(entry.seed)
          : {};

  return (
    <motion.div
      className={styles.hand}
      /*
       * The envelope's seeded variables live on the WRAPPER, not on the
       * envelope, and that move is what lets the machine be built correctly.
       *
       * The stamp-wheel is a sibling in here and has to size its bed and its
       * uprights against the envelope it is holding — which means it needs
       * --env-width, this envelope's own seeded size. Declared on the envelope
       * those variables would be invisible to it, and the machine would be
       * built for an average envelope and meet the real one somewhere near.
       */
      /*
       * The envelope's variables are spread FIRST and unconditionally, even for
       * a bouquet, and that is not laziness. Two things in this subtree need
       * them regardless of what kind of mail it is: the stamp-wheel sizes its
       * bed against --env-width, and the brass clasp is drawn from the
       * --env-clasp-* set. A wrap's own variables then land on top, overriding
       * the handful they share — --tie-x and --tie-y, which is where the
       * untying handle goes.
       */
      style={{ ...envelopeVars(entry.seed), ...wrapVars } as CSSProperties}
    >
      {/* ----------------------------------------------------------------
        WHAT SHE IS HOLDING — and only that.

        The drop onto the bed lives on this layer rather than on the hand
        itself, and the difference is not tidiness. The machine is a sibling
        inside the hand: it is standing on the counter and it does not move when
        she lowers a letter onto it. Putting the drop one level higher took the
        press and the wheels down with the envelope, which left the wheels
        hanging twenty pixels below the bottom of the screen and the press
        buried in the paper it was supposed to be coming down onto.

        So the hand carries the shared variables and nothing else, this layer
        carries the movement, and the machine stays where the counter is.
      ---------------------------------------------------------------- */}
      <motion.div
        className={styles.held}
        /* Down onto the bed, and back up if she takes it away again. */
        animate={{ y: atMachine ? bedDrop : 0 }}
        transition={
          prefersReduced ? { duration: 0 } : { duration: 0.66, ease: [0.22, 0.61, 0.36, 1] }
        }
      >
        <motion.div
          ref={envelopeRef}
          /*
           * The wrap classes set only two things: how wide the object is in her
           * hand, and its proportion. Everything else on this element — the
           * drag, the position in the slot, the perspective, the container
           * query — is the same for all four kinds of mail, which is why they
           * are modifiers rather than a second element.
           */
          className={`${styles.envelope}${isWrap ? ` ${styles.wrapHost} ${styles[type]}` : ''}`}
          /*
           * `y` and `rotate` are MotionValues and belong to Framer's own style
           * type. Nothing else is set here any more — the custom properties moved
           * up to the wrapper above, which is why the cast that used to be on
           * this object is gone with them.
           */
          style={{ y: envY, rotate: envRotate }}
          animate={envelope}
          exit={{ y: 0, opacity: 0, transition: settle }}
          drag={dragEnabled ? 'y' : false}
          dragConstraints={{ top: -rise, bottom: 0 }}
          dragElastic={0.08}
          dragMomentum={false}
          onDragEnd={onEnvelopeDragEnd}
        >
          {/* ----------------------------------------------------------------
            A WRAP, AND WHAT IS STANDING IN IT.

            The whole object — the paper, its band, and the flowers or the
            cassette or the disc inside — comes from MailObject, which is the
            same component and the same stylesheet that drew it in the
            pigeonhole she took it out of. Not a hand-sized copy of it: the same
            one, at a different size. That is the entire reason the wrap
            silhouettes are described in src/data/objects.ts rather than here.

            The two custom properties are how her hand reaches it. `--untied`
            runs 0 to 1 as she draws the band off and `--open` runs 0 to 1 as
            the paper falls away, both taken continuously off the same drags the
            envelope's thread and flap use — so the paper moves with her finger
            rather than snapping when a threshold is crossed.
          ---------------------------------------------------------------- */}
          {isWrap && (
            <motion.div
              className={styles.wrapLayer}
              style={{ '--untied': untied, '--open': opened } as CSSProperties}
              aria-hidden="true"
            >
              <MailObject entry={entry} detail title={title} contents={phase !== 'inHand'} />
            </motion.div>
          )}

          {!isWrap && (
            <>
          {/* The dark opening along the top edge, seen once the flap is up. */}
          <span className={styles.mouth} aria-hidden="true" />

          {/* ----------------------------------------------------------------
            THE PAGE, STILL INSIDE.

            Sits behind the front panel so it reads as tucked in, and rises up
            through the envelope's mouth as she pulls. It is only a suggestion of
            a page — a few ruled lines and no words. The writing does not exist
            until the letter is open (BRIEF §10.8: "only then does the writing
            appear"), and a page with legible text on it while still inside the
            envelope would give away the ending.
          ---------------------------------------------------------------- */}
          <motion.span className={styles.pageInside} style={{ y: pageRise }} aria-hidden="true">
            <span className={styles.pageRule} />
            <span className={styles.pageRule} />
            <span className={styles.pageRule} />
          </motion.span>

          {/* ----------------------------------------------------------------
            THE BACK OF THE ENVELOPE, in the order a person folds it: the back
            panel, then the two side flaps in, then the bottom flap up over them.
            The diagonal creases where those meet are what make the shape read as
            an envelope rather than as a rectangle with a triangle on it.

            All four are cut with clip-paths from the data layer, so the wall
            envelope is folded to the identical pattern.
          ---------------------------------------------------------------- */}
          <span className={styles.panel} aria-hidden="true" />
          <span className={`${styles.fold} ${styles.sideLeft}`} aria-hidden="true" />
          <span className={`${styles.fold} ${styles.sideRight}`} aria-hidden="true" />
          <span className={`${styles.fold} ${styles.bottomFlap}`} aria-hidden="true" />

          {/* ----------------------------------------------------------------
            THE TOP FLAP, and the wax riding on it.

            The wax is a sibling of the clipped triangle rather than a child,
            because the seal sits *on* the point of the flap and hangs over its
            edge — inside the clip path it would be sliced in half by the paper
            it is supposed to be stuck to.
          ---------------------------------------------------------------- */}
          <motion.span
            className={`${styles.flap} ${phase === 'draw' ? styles.flapBehind : ''}`}
            style={{ rotateX: flapAngle }}
            aria-hidden="true"
          >
            <span className={styles.flapPaper} />
            <span className={`${styles.wax} ${styles.waxRight} ${cracked ? styles.cracked : ''}`} />
          </motion.span>

          {/* The half of the seal that stayed stuck to the body. */}
          <span
            className={`${styles.wax} ${styles.waxLeft} ${cracked ? styles.cracked : ''}`}
            aria-hidden="true"
          />

          {/* The fibre in the paper, tinting every plane at once. */}
          <span className={styles.fibre} aria-hidden="true" />

          {/* ----------------------------------------------------------------
            WHAT IS WRITTEN ON THE FRONT — Heart Letters only (BRIEF §5.2).

            The same words, in the same ink, in the same place on the same paper as
            the envelope she reached for. src/data/envelope.ts is emphatic about
            why: if anything about the object changes between the wall and her hand,
            the illusion that she picked up a physical thing dies in the first half
            second — and a line of handwriting appearing or disappearing is not a
            subtle difference.

            Shown only while the envelope is still tied, which is the same gate the
            twine uses. Once the flap starts to lift, the paper this is written on
            is swinging up and away, and ink that stayed behind on the body would be
            ink floating off the thing it was written on.
          ---------------------------------------------------------------- */}
          {tied && entry.label !== undefined && (
            <span className={styles.ink} aria-hidden="true">
              {entry.label}
            </span>
          )}

          {/* ----------------------------------------------------------------
            AND THE HINT, on the same paper, in the same ink.

            The hint is not a prompt attached to the input below — it is a line
            written on the envelope, which is what BRIEF §8.1 says it is, and it is
            already on this envelope out on the wall where she read it with the
            glass. It has to still be here in her hand for the same reason the
            situation line does: the object may not change between the shelf and
            her hands, or it stops being an object.
          ---------------------------------------------------------------- */}
          {tied && entry.hint !== undefined && (
            <span className={`${styles.ink} ${styles.hint}`} aria-hidden="true">
              {entry.hint}
            </span>
          )}
            </>
          )}

          {/* ----------------------------------------------------------------
            THE TWINE — wound round the envelope, knot resting on the front.

            The band and the knot are siblings rather than nested, and that is
            load-bearing. The band lives inside a clip the width of the envelope so
            it is cut off exactly where it turns the corner, which is what makes it
            read as going around the object. The knot must NOT be clipped: it is
            the handle, and she drags it out past that same edge.
          ---------------------------------------------------------------- */}
          {tied && (
            <>
              {/*
                The drawn twine belongs to the envelope alone. A wrap's band is
                part of the wrap and is drawn by MailObject above, along with
                the knot on it — which is why this half is conditional and the
                HANDLE below is not. One gesture, one handle, four fastenings.
              */}
              {!isWrap && (
                <motion.span
                  className={styles.twineClip}
                  style={{ opacity: threadFade }}
                  aria-hidden="true"
                >
                  <motion.span className={styles.twineBand} style={{ scaleX: threadScale }} />
                </motion.span>
              )}

              <motion.span
                className={styles.threadEnd}
                style={{ x: threadX }}
                drag={phase === 'thread' && !leaving ? 'x' : false}
                dragConstraints={{ left: 0, right: threadPull }}
                dragElastic={0.05}
                dragMomentum={false}
                animate={threadControls}
                onPointerDown={stopBubble}
                onDragEnd={onThreadDragEnd}
                role="button"
                tabIndex={phase === 'thread' ? 0 : -1}
                aria-label={isWrap ? 'Untie the band' : 'Pull the thread'}
                onKeyDown={(event) => onHandleKey(event, finishThread)}
              >
                {/* The visible knot, on an envelope only. A wrap already has
                    one of its own, drawn where its band is tied. */}
                {!isWrap && <span className={styles.threadKnot} aria-hidden="true" />}
              </motion.span>
            </>
          )}

          {/* ----------------------------------------------------------------
            THE BRASS CLASP (BRIEF §8.1, §11.4).

            The text box and the browser button that used to be here are gone. The
            word is not typed onto the envelope any more; it is spelled out on the
            machine below, which is where a post office would keep its wheels.

            What is left is the fastening itself: a small stamped brass fitting
            astride the flap's left-hand crease, the same object at the same seeded
            position and angle as the one she could see from across the room. It is
            drawn from the shared --env-clasp-* variables exactly as the wax and the
            twine are, so the envelope she picked up is the envelope she is holding.

            WHAT THE PLACEHOLDER ASKED TO HAVE SURVIVE IT, AND DID:

              · there is no error text anywhere in this component, and no element
                that could hold one. A wrong word leaves the phase unchanged, and
                what she sees is the press lifting off again. See LetterStage.tsx.
              · there is no attempt counter, no disabling, no throttle. She can
                press it forever, and nothing gets worse.
              · the clasp does not prevent putting the envelope back. The envelope
                is still draggable underneath the machine and downward still means
                the same thing it means at every other step.
              · the hint is NOT rendered down here. It is ink on the envelope,
                above, where it also is on the wall.

            Gated on `tied` with the twine and the writing, because all three are
            fastenings on a closed envelope. Once the flap lifts, the clasp has
            nothing left to hold.
          ---------------------------------------------------------------- */}
          {tied && entry.protected === true && (
            <span
              className={`${styles.clasp} ${phase !== 'clasp' ? styles.claspOpen : ''}`}
              aria-hidden="true"
            >
              <span className={styles.claspTongue} />
            </span>
          )}

          {/* ----------------------------------------------------------------
            The invisible handles for the flap and the page.

            Both are separate elements from the thing they move, because a drag
            writes `y` onto the element it is attached to — and what these two
            gestures need is a *rotation* and a rise on something else. Reading a
            handle's travel and mapping it onto the paper keeps both continuous
            under her finger, which snapping between states would not.
          ---------------------------------------------------------------- */}
          {phase === 'flap' && (
            <motion.span
              className={styles.flapHandle}
              style={{ y: flapY }}
              drag={leaving ? false : 'y'}
              dragConstraints={{ top: -flapPull, bottom: 0 }}
              dragElastic={0.06}
              dragMomentum={false}
              animate={flapControls}
              onPointerDown={stopBubble}
              onDragEnd={onFlapDragEnd}
              role="button"
              tabIndex={0}
              aria-label="Lift the flap"
              onKeyDown={(event) => onHandleKey(event, finishFlap)}
            />
          )}

          {phase === 'draw' && (
            <motion.span
              className={styles.drawHandle}
              style={{ y: drawY }}
              drag={leaving ? false : 'y'}
              dragConstraints={{ top: -drawPull, bottom: 0 }}
              dragElastic={0.06}
              dragMomentum={false}
              animate={drawControls}
              onPointerDown={stopBubble}
              onDragEnd={onDrawDragEnd}
              role="button"
              tabIndex={0}
              aria-label="Draw the letter out"
              onKeyDown={(event) => onHandleKey(event, finishDraw)}
            />
          )}
        </motion.div>
      </motion.div>

      {/* ----------------------------------------------------------------
        THE MACHINE ON THE COUNTER.

        A sibling of the envelope rather than something drawn on it, which is
        the entire staging decision: the wheels belong to the post office, not
        to the letter. It rises out of the counter as the envelope comes down to
        meet it, they are in contact for as long as the clasp is shut, and it
        goes back down when it is done. Nothing appears over the wall, nothing
        floats, and there is no surface here that a scrim could sit on.

        Wrapped in its own AnimatePresence so the withdrawal is a movement
        rather than a disappearance. When the word is right the phase advances
        the instant the letter decrypts — very possibly while the press is still
        biting down — and what she gets is the clasp giving way and the machine
        lowering away underneath it, which is the picture this step is for.

        The fallback of six is for a wall.json cached on her phone from before
        this field existed. Six is the longest a password is allowed to be
        (BRIEF §8.1), so the machine is built with a wheel she does not need
        rather than one short of the word — the second of those cannot be
        spelled at all, and this failure has to degrade to an envelope that
        stays shut rather than one that cannot be tried.
      ---------------------------------------------------------------- */}
      <AnimatePresence>
        {phase === 'clasp' && entry.protected === true && (
          <StampWheel
            key="stamp-wheel"
            wheels={entry.wheels ?? 6}
            working={working}
            leaving={leaving}
            prefersReduced={prefersReduced}
            envHeight={size.height}
            onPress={onTryPassword}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
