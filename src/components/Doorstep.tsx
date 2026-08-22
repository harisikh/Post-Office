import type { KeyboardEvent } from 'react';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PanInfo } from 'framer-motion';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';

import { DOORPLATE } from '../data/doorplate';
import styles from './Doorstep.module.css';

/**
 * THE DOORSTEP — the outside of the post office, on her first visit only.
 *
 * ---------------------------------------------------------------------------
 * WHY THERE IS AN OUTSIDE AT ALL.
 *
 * Every other screen in this project assumes she is already standing at the
 * counter. That is fine on the fiftieth visit and wrong on the first, because
 * a room you are simply placed inside is a web page with wood on it. A room
 * you WALK INTO is somewhere you went. The building has to exist before the
 * counter does, once, for about eight seconds.
 *
 * It also does the only teaching this project is willing to do. Nothing here
 * says "drag"; the door says it, by being a door with a handle on it that
 * moves when she puts a finger on it. What she learns on the doorstep is the
 * whole grammar of the room on the other side: you take hold of the physical
 * thing and you move it with your hand.
 *
 * ---------------------------------------------------------------------------
 * A TAP DOES NOT OPEN IT, AND THAT IS THE ENTIRE DESIGN.
 *
 * If a tap opened the door, the door would have taught her nothing — she would
 * arrive at a wall of pigeonholes with exactly the instinct the wall cannot
 * satisfy, which is that things here happen when you touch them. So a tap
 * makes the door GIVE: it swings a couple of degrees, hangs, and falls shut
 * again. That is what a real door does when you push it without meaning it,
 * and it answers the only question she actually has, which is which way this
 * thing moves.
 *
 * The risk this takes is the obvious one — a person who only ever taps is a
 * person standing outside — and it is why the budge exists rather than a dead
 * tap. A door that visibly moves toward open is an invitation to push it. A
 * door that does nothing is broken.
 *
 * A keyboard cannot push anything, so Enter and Space on the handle open it
 * outright. That is the same accommodation OpeningSequence makes for every
 * gesture in the ceremony indoors, for the same reason.
 *
 * ---------------------------------------------------------------------------
 * IT HAPPENS ONCE, AND "ONCE" IS A FACT ABOUT HER, NOT ABOUT THIS COMPONENT.
 *
 * Whether the door is shown at all is decided by `entered` in her saved state
 * and by nothing here — see src/data/savedState.ts. This component's whole
 * contract is: draw the outside, let her open the door, and call `onEnter`.
 */

/** How far the door swings, in degrees, when it is fully open. */
const OPEN_DEG = 74;

/**
 * How far through the pull she has to get before the door takes, as a fraction
 * of its travel, and how fast a short flick has to be to count anyway.
 *
 * Both are the numbers OpeningSequence uses for the gestures indoors. They are
 * written again rather than imported because that file's constants describe a
 * ceremony this component is not part of, and a shared constant between the
 * two would be a coupling that says they must always agree — which is a claim
 * about the design that nobody has made.
 */
const COMMIT = 0.4;
const FLICK = 460;

/** How far the door has given when she taps it without pushing. */
const BUDGE = 0.09;

interface DoorstepProps {
  /** She is in. Called once, after the scene has finished getting out of the way. */
  onEnter: () => void;
}

export default function Doorstep({ onEnter }: DoorstepProps) {
  const prefersReduced = useReducedMotion() ?? false;

  /*
   * HOW FAR OPEN THE DOOR IS, FROM 0 TO 1.
   *
   * A motion value rather than React state, because this is driven continuously
   * off her finger — at sixty frames a second, for the whole length of the
   * pull. Putting it in state would re-render the scene on every frame of every
   * drag, which is the one thing this project cannot afford on a phone.
   *
   * Everything that has to answer to the swing reads it through a transform:
   * the door's angle, the light coming through the gap, the patch of it that
   * lands on the pavement.
   */
  const swing = useMotionValue(0);
  const angle = useTransform(swing, [0, 1], [0, -OPEN_DEG]);
  /*
   * The light does not follow the angle linearly. A door open by a hair is
   * already a bright line in a dark wall — that is the whole look of a lit
   * doorway at night — so most of the glow arrives in the first tenth of the
   * travel and the rest of the pull only widens it.
   */
  const glow = useTransform(swing, [0, 0.1, 1], [0, 0.45, 1]);

  /* True from the moment the door is open and the scene starts to leave. */
  const [leaving, setLeaving] = useState(false);

  /*
   * A drag that has already been handled must not also be read as a tap. The
   * browser fires click after pointerup on the same element either way, and
   * without this a completed pull would open the door and then immediately ask
   * it to budge.
   */
  const dragged = useRef(false);

  /* ------------------------------------------------------------------
   * HOW FAR SHE HAS TO PULL — measured, not guessed.
   *
   * The travel is the door's own width, near enough, so that the gesture is
   * the size of the object rather than a number that happens to feel right on
   * one phone. Read from the laid-out element, because the door is sized in
   * clamp() against both the viewport width and its height and there is no
   * arithmetic here that could arrive at the same answer.
   * ---------------------------------------------------------------- */
  const doorRef = useRef<HTMLDivElement>(null);
  const [pull, setPull] = useState(150);

  useLayoutEffect(() => {
    const measure = () => {
      const width = doorRef.current?.offsetWidth ?? 0;
      if (width > 0) setPull(Math.max(90, width * 0.9));
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  /*
   * Paper timings, from the room. Nothing out here moves differently.
   *
   * Memoised for the same reason OpeningSequence memoises its pair: the drag
   * handlers below close over them, and rebuilt every render these would put a
   * fresh handler on the door on each frame of a pull.
   */
  const settle = useMemo(
    () => (prefersReduced ? { duration: 0 } : { duration: 0.62, ease: [0.16, 1, 0.3, 1] as const }),
    [prefersReduced],
  );
  const snapBack = useMemo(
    () =>
      prefersReduced ? { duration: 0 } : { duration: 0.38, ease: [0.22, 0.61, 0.36, 1] as const },
    [prefersReduced],
  );

  /* ------------------------------------------------------------------
   * SHE OPENS IT.
   *
   * The door finishes its swing on its own — she got it moving, and a door
   * with weight in it carries the rest of the way — and only then does the
   * scene start to leave. Both halves are skipped under Reduce Motion, which
   * takes away the travel and not the door.
   * ---------------------------------------------------------------- */
  const open = useCallback(() => {
    if (leaving) return;
    void animate(swing, 1, settle).then(() => setLeaving(true));
  }, [leaving, swing, settle]);

  /* She touched it without pushing it. It gives, hangs, and falls shut. */
  const budge = useCallback(() => {
    if (leaving) return;
    void animate(swing, BUDGE, { duration: prefersReduced ? 0 : 0.26, ease: [0.22, 0.61, 0.36, 1] })
      .then(() => animate(swing, 0, { duration: prefersReduced ? 0 : 0.62, ease: [0.16, 1, 0.3, 1] }));
  }, [leaving, swing, prefersReduced]);

  const onDragStart = useCallback(() => {
    dragged.current = true;
  }, []);

  /*
   * The door is not translated by the drag — its constraints pin it in place
   * and its elasticity is zero, so the button stays exactly where it is and
   * only the reported offset moves. That offset is turned into an ANGLE here.
   * A door that slid sideways under her finger would be a panel, not a door.
   */
  const onDrag = useCallback(
    (_event: unknown, info: PanInfo) => {
      swing.set(Math.min(Math.max(-info.offset.x / pull, 0), 1));
    },
    [swing, pull],
  );

  const onDragEnd = useCallback(
    (_event: unknown, info: PanInfo) => {
      /* Cleared on the next tick, so the click this pointerup is about to
       * produce still sees that a drag happened. */
      window.setTimeout(() => {
        dragged.current = false;
      }, 0);

      if (-info.offset.x > pull * COMMIT || info.velocity.x < -FLICK) open();
      else void animate(swing, 0, snapBack);
    },
    [pull, open, swing, snapBack],
  );

  const onClick = useCallback(() => {
    if (dragged.current) return;
    budge();
  }, [budge]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      open();
    },
    [open],
  );

  /*
   * NOTHING IS FOCUSED WHEN THE SCENE ARRIVES.
   *
   * The handle was given focus on mount at first, so that a visitor on a
   * keyboard would already be holding the one thing out here that does
   * anything. That was wrong for the ninety-nine visits out of a hundred that
   * are a thumb on a phone: WebKit treats a programmatic focus as keyboard-ish
   * and paints the focus ring, so the very first thing she saw was a pale
   * rectangle drawn over the door, which is a highlight and not a building.
   *
   * The door is the only focusable thing on the screen, so one press of Tab
   * reaches it and the ring appears then — which is exactly when a ring is
   * wanted and the only time it is.
   */
  const scene = (
    <motion.div
      className={styles.doorstep}
      role="dialog"
      aria-modal="true"
      aria-label="Outside the post office"
      /*
       * No arrival animation. She did not fade in from anywhere — she is
       * standing on the pavement, and she was already there when she opened
       * her phone.
       */
      initial={false}
      /*
       * GOING IN. The scene comes toward her and past her, pivoting on the
       * doorway rather than on the middle of the screen, and the room is
       * already lit underneath it. That is a walk through a door rather than a
       * page transition, and it costs one transform.
       */
      animate={leaving ? { scale: 1.6, opacity: 0 } : { scale: 1, opacity: 1 }}
      transition={
        leaving && !prefersReduced
          ? { duration: 0.9, ease: [0.32, 0.08, 0.24, 1] }
          : { duration: 0 }
      }
      onAnimationComplete={() => {
        if (leaving) onEnter();
      }}
    >
      <div className={styles.ground} aria-hidden="true" />

      <div className={styles.facade} aria-hidden="true">
        <div className={styles.cornice} />
      </div>

      {/* The lit window, and what it throws onto the wall and the stone. */}
      <div className={styles.window} aria-hidden="true">
        <span className={`${styles.bar} ${styles.barV}`} />
        <span className={`${styles.bar} ${styles.barH}`} />
      </div>
      <div className={styles.sill} aria-hidden="true" />
      <div className={styles.spill} aria-hidden="true" />

      {/* The lamp on its bracket above the door — what the plate is read by. */}
      <div className={styles.bracket} aria-hidden="true" />
      <div className={styles.lamp} aria-hidden="true" />
      <div className={styles.lampGlow} aria-hidden="true" />

      <div className={styles.step} aria-hidden="true" />

      {/* ----------------------------------------------------------------
        THE BRASS PLATE.

        Real text, in the accessibility tree, because it is the only thing
        written anywhere out here and a screen reader has no other way to know
        what building this is. Its words live in src/data/doorplate.ts.
      ---------------------------------------------------------------- */}
      <div className={styles.plate}>
        <span className={`${styles.screw} ${styles.screwTL}`} aria-hidden="true" />
        <span className={`${styles.screw} ${styles.screwTR}`} aria-hidden="true" />
        <span className={`${styles.screw} ${styles.screwBL}`} aria-hidden="true" />
        <span className={`${styles.screw} ${styles.screwBR}`} aria-hidden="true" />

        <p className={styles.engraved}>
          {DOORPLATE.house}
          <span className={styles.rule} aria-hidden="true" />
          <span className={styles.dedication}>{DOORPLATE.dedication}</span>
          {DOORPLATE.footing !== '' && (
            <>
              <span className={styles.rule} aria-hidden="true" />
              {DOORPLATE.footing}
            </>
          )}
        </p>
      </div>

      {/* ----------------------------------------------------------------
        THE DOORWAY, WITH THE LIT INSIDE BEHIND IT.
      ---------------------------------------------------------------- */}
      <div className={styles.doorway}>
        <div className={styles.jamb} aria-hidden="true" />

        <div className={styles.threshold} aria-hidden="true">
          <motion.div className={styles.thresholdGlow} style={{ opacity: glow }} />
        </div>

        <motion.div
          ref={doorRef}
          className={styles.door}
          style={{ rotateY: angle }}
          aria-hidden="true"
        >
          <span className={`${styles.panel} ${styles.panelUpper}`} />
          <span className={styles.letterPlate} />
          <span className={`${styles.panel} ${styles.panelLower}`} />
          <span className={styles.handleRose} />
          <span className={styles.handle} />
        </motion.div>

        {/*
          Her hand, over the swinging half of the door. Invisible, much larger
          than the brass it covers, and a real button so that Enter works.

          It is pinned rather than dragged: dragConstraints of zero in both
          directions with no elasticity means it never moves, and the pan
          offset it reports is turned into the door's angle instead.
        */}
        <motion.button
          type="button"
          className={styles.grip}
          drag={leaving ? false : 'x'}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0}
          dragMomentum={false}
          onDragStart={onDragStart}
          onDrag={onDrag}
          onDragEnd={onDragEnd}
          onClick={onClick}
          onKeyDown={onKeyDown}
          aria-label="Open the door and go in"
        />
      </div>

      {/*
        The fanlight over the door, with its bars fanned out from the middle of
        the sill. Five rays at even angles: the two outermost lie close to
        horizontal, which is what makes the shape read as a fan rather than as
        a row of vertical bars in a letterbox.
      */}
      <div className={styles.fanlight} aria-hidden="true">
        {[-64, -32, 0, 32, 64].map((deg) => (
          <span key={deg} className={styles.ray} style={{ transform: `rotate(${deg}deg)` }} />
        ))}
      </div>


      <motion.div className={styles.doorSpill} style={{ opacity: glow }} aria-hidden="true" />

      <div className={styles.grain} aria-hidden="true" />

      <p className={styles.spoken}>Pull the door to the left to open it, and go in.</p>
    </motion.div>
  );

  /*
   * Portalled to <body>, exactly as the letter stage is and for the same
   * reason: a fixed layer inside the room would be trapped by the first
   * ancestor that has a transform on it, and the room is free to use one.
   */
  return createPortal(scene, document.body);
}
