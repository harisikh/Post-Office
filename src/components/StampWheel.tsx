import type { KeyboardEvent, PointerEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useAnimationControls,
  useIsPresent,
  useMotionValue,
} from 'framer-motion';

import styles from './StampWheel.module.css';

/**
 * THE STAMP-WHEEL (BRIEF §8.1).
 *
 * A small brass machine standing on the counter: a row of letter wheels she
 * turns to spell the word, and a press she pushes down on top of them, the way
 * a clerk cancels a postage stamp. Get it right and the clasp releases into the
 * ordinary opening sequence. Get it wrong and the press lifts back and nothing
 * else happens at all.
 *
 * It replaces a text box and a browser submit button — the one thing in this
 * project that still looked like a website.
 *
 * ---------------------------------------------------------------------------
 * IT KNOWS THE LENGTH OF THE WORD, AND THAT IS NOT A LEAK.
 *
 * `wheels` comes from wall.json and is the password's length. A machine has as
 * many wheels as it has; there is no honest way to build one that hides how many
 * letters it spells, and the dishonest way — always six, one of which must be
 * left blank — is a text field wearing brass. The full argument is in
 * tools/build-wall.mjs, which is what publishes the number.
 *
 * ---------------------------------------------------------------------------
 * NOTHING HERE IS TOLD WHETHER SHE WAS RIGHT.
 *
 * This component has no success path and no failure path. It presses, and then
 * it lifts. If the word was right, the letter decrypts, the phase moves on, and
 * this whole machine is unmounted mid-press — so the lift never happens and what
 * she sees is the clasp giving way under the press. If it was wrong, the press
 * comes back up and the machine is exactly as she left it, wheels still set.
 *
 * The only thing it is told is `working`: whether an attempt is currently in
 * flight. That is identical for a right word and a wrong one — it goes true when
 * the press makes contact and false when the browser has finished deriving,
 * whatever the answer was — so it carries no information about the outcome. It
 * exists for the reason in the next paragraph.
 *
 * ---------------------------------------------------------------------------
 * THE PRESS IS THE PROGRESS BAR.
 *
 * Deriving the key is 600,000 rounds of PBKDF2, which on an older phone is a
 * real pause — comfortably over a second. Something has to happen during it, and
 * a spinner would be an admission that the site is a site.
 *
 * So the mechanism absorbs it. The press falls quickly to the point of contact,
 * and then BITES: the last sixth of its travel is taken slowly, under load, for
 * exactly as long as the browser needs. A press straining against a clasp is a
 * completely legible reason for a machine to be taking a moment, and it is also
 * true — that is precisely what is happening.
 *
 * The wait has a floor as well as a ceiling. `working` can be false almost
 * immediately (she pressed twice with the same word, and the fetch was already
 * settled), and a press that snapped straight back would read as the machine
 * refusing to even try. DWELL is what a lever weighs.
 */

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LETTERS = ALPHABET.length;

/**
 * The height of one letter on the barrel, in pixels, and therefore also how far
 * her finger travels to turn the wheel by one — the drag is 1:1 with the metal.
 *
 * It is the pitch of the letters on the drum, NOT their size, and the gap
 * between the two is what does the work. Against a 58px window a 22px pitch put
 * three whole letters in the slot and the wheel read as a stack of three tiles;
 * at 27 the one in the window is whole and the two either side are cut by the
 * frame, which is what a dial looks like.
 *
 * MUST match the height and line-height of .letter in StampWheel.module.css.
 * CSS cannot read this constant and JavaScript is what positions the cells, so
 * the two are one measurement written twice. If they disagree the letters drift
 * out of the window a little further with every step.
 */
const CELL = 27;

/**
 * How many letters are rendered either side of the one in the window.
 *
 * Only about two are ever visible through the slot. The rest exist so a flick
 * has something to show while it spins: the barrel can be thrown up to MAX_FLICK
 * letters at once, and every cell it travels past has to already be in the DOM
 * or the wheel spins through a blank gap.
 */
const VISIBLE = 10;

/** A flick can throw the wheel this many letters. Kept inside VISIBLE. */
const MAX_FLICK = 9;

/** Pixels per millisecond, turned into letters. */
const FLICK_GAIN = 4;

/** Under this much movement, a finger was tapping rather than turning. */
const TAP_SLOP = 6;

/** How far the press travels before it touches the envelope, as a fraction. */
const CONTACT = 0.84;

/**
 * The shortest a press can take once it has made contact, in milliseconds.
 *
 * Not a fake delay dressed up as weight — it is the floor under a mechanism
 * whose real duration varies from about 300ms on a laptop to well over a second
 * on an old phone. Without it the same machine feels like a different object
 * depending on what she is holding.
 */
const DWELL = 620;

const wrap = (n: number): number => ((n % LETTERS) + LETTERS) % LETTERS;

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

/* ===========================================================================
 * ONE WHEEL.
 *
 * Its own component rather than a loop body, because each wheel owns a motion
 * value for its barrel and hooks cannot be called in a loop. That turned out to
 * be the right shape anyway: a wheel is a thing, and all three ways of turning
 * one live together in here.
 * ========================================================================= */

interface WheelProps {
  value: number;
  /** Which wheel this is, 1-based, and how many there are — for the label. */
  ordinal: number;
  total: number;
  /** True while the press is down. Brass does not turn under a press. */
  locked: boolean;
  prefersReduced: boolean;
  onChange: (next: number) => void;
  /** Move the focus ring to the wheel this many places along. */
  onMoveFocus: (delta: number) => void;
  register: (node: HTMLDivElement | null) => void;
}

function Wheel({
  value,
  ordinal,
  total,
  locked,
  prefersReduced,
  onChange,
  onMoveFocus,
  register,
}: WheelProps) {
  /**
   * How far the barrel sits from its detent, in pixels.
   *
   * A motion value rather than state, and that is the entire reason a drag on
   * this thing feels like metal: it is written on every pointer move and never
   * re-renders React. The letter only becomes state when the barrel crosses a
   * whole cell, which happens a handful of times a second rather than sixty.
   */
  const shift = useMotionValue(0);

  /** The live value, for handlers that must not close over a stale render. */
  const current = useRef(value);
  current.current = value;

  const drag = useRef<{
    from: number;
    at: number;
    moved: number;
    lastY: number;
    lastT: number;
    velocity: number;
  } | null>(null);

  /** Settles the barrel back onto its detent, spinning through any distance. */
  const settle = useCallback(
    (distance: number) => {
      shift.set(shift.get() + distance);
      if (prefersReduced) {
        shift.set(0);
        return;
      }
      void animate(shift, 0, {
        /* Longer for a longer throw, so a big spin does not arrive early. */
        duration: 0.26 + Math.min(Math.abs(distance) / CELL, MAX_FLICK) * 0.035,
        ease: [0.16, 1, 0.3, 1],
      });
    },
    [shift, prefersReduced],
  );

  const step = useCallback(
    (delta: number) => {
      if (locked) return;
      onChange(wrap(current.current + delta));
      /*
       * The barrel is put back where it WAS and then animated home, so a step
       * is a turn rather than a swap. Without this the letter in the window
       * would simply become a different letter, which is what a label does.
       */
      settle(delta * CELL);
    },
    [locked, onChange, settle],
  );

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (locked) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = {
        from: current.current,
        at: event.clientY,
        moved: 0,
        lastY: event.clientY,
        lastT: performance.now(),
        velocity: 0,
      };
    },
    [locked],
  );

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const state = drag.current;
      if (state === null) return;

      const dy = event.clientY - state.at;
      state.moved = Math.max(state.moved, Math.abs(dy));

      const now = performance.now();
      if (now > state.lastT) {
        state.velocity = (event.clientY - state.lastY) / (now - state.lastT);
        state.lastY = event.clientY;
        state.lastT = now;
      }

      /*
       * Pulling the face of the wheel DOWN brings earlier letters into the
       * window, the way turning a real drum toward you does. Hence the minus:
       * downward travel counts backward through the alphabet.
       */
      const steps = Math.round(dy / CELL);
      const next = wrap(state.from - steps);
      if (next !== current.current) onChange(next);

      /* Whatever is left over after the whole cells — the barrel between two
       * detents, following her finger exactly. */
      shift.set(dy - steps * CELL);
    },
    [onChange, shift],
  );

  const onPointerUp = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const state = drag.current;
      drag.current = null;
      if (state === null) return;

      /*
       * SHE TAPPED RATHER THAN TURNED — BRIEF's other way in, and on a 390px
       * phone with six wheels the one she will mostly use.
       *
       * Above the window's middle steps forward, below it steps back, which is
       * the same direction the drag means: the top of the wheel is going away
       * from her.
       */
      if (state.moved < TAP_SLOP) {
        const box = event.currentTarget.getBoundingClientRect();
        shift.set(0);
        step(event.clientY < box.top + box.height / 2 ? 1 : -1);
        return;
      }

      /*
       * A WHEEL IS A WHEEL, SO IT CARRIES ON WHEN SHE LETS GO.
       *
       * Without this, crossing the alphabet is a 570-pixel drag — further than
       * the screen is tall. With it, one committed flick covers a third of it
       * and lands somewhere she can finish by tapping. It is also simply what
       * a spun drum does.
       */
      const thrown = Math.round(-state.velocity * FLICK_GAIN);
      const extra = Math.max(-MAX_FLICK, Math.min(MAX_FLICK, thrown));

      if (extra !== 0) onChange(wrap(current.current + extra));
      settle(extra * CELL);
    },
    [onChange, settle, step, shift],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      /*
       * A PHYSICAL KEYBOARD TURNS THE WHEELS, AND THAT IS ALL IT DOES.
       *
       * There is no input element anywhere in this machine and nothing that
       * looks like one. Typing a letter does not fill a field, it turns the
       * wheel under the cursor to that letter and moves along — which is both
       * the fastest way to set the word and exactly what the object does.
       */
      if (event.key === 'ArrowUp') {
        step(1);
      } else if (event.key === 'ArrowDown') {
        step(-1);
      } else if (event.key === 'ArrowRight') {
        onMoveFocus(1);
      } else if (event.key === 'ArrowLeft') {
        onMoveFocus(-1);
      } else if (event.key === 'Home') {
        step(-current.current);
      } else if (event.key === 'End') {
        step(LETTERS - 1 - current.current);
      } else if (/^[a-zA-Z]$/.test(event.key)) {
        const target = ALPHABET.indexOf(event.key.toUpperCase());
        step(target - current.current);
        onMoveFocus(1);
      } else {
        return;
      }
      event.preventDefault();
    },
    [step, onMoveFocus],
  );

  /* The letters rendered on the barrel, centred on the one in the window. */
  const cells: { key: number; letter: string; offset: number }[] = [];
  for (let k = -VISIBLE; k <= VISIBLE; k += 1) {
    cells.push({ key: k, letter: ALPHABET[wrap(value + k)], offset: k * CELL });
  }

  return (
    <div
      ref={register}
      className={styles.wheel}
      /*
       * A spinbutton, which is what this is: one value, stepped up and down.
       * Announced as a letter rather than a number, so a screen reader says
       * "C" and not "3 of 26".
       */
      role="spinbutton"
      tabIndex={0}
      aria-label={`Letter wheel ${ordinal} of ${total}`}
      aria-valuetext={ALPHABET[value]}
      aria-valuenow={value + 1}
      aria-valuemin={1}
      aria-valuemax={LETTERS}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      <span className={styles.drum} aria-hidden="true">
        <motion.span className={styles.barrel} style={{ y: shift }}>
          {cells.map((cell) => (
            <span
              key={cell.key}
              className={styles.letter}
              style={{ top: `calc(50% + ${cell.offset - CELL / 2}px)` }}
            >
              {cell.letter}
            </span>
          ))}
        </motion.span>

        {/* The reading line engraved on the frame, either side of the window. */}
        <span className={styles.index} />
      </span>
    </div>
  );
}

/* ===========================================================================
 * THE MACHINE.
 * ========================================================================= */

interface StampWheelProps {
  /** How many letter wheels are on the spindle. The password's length. */
  wheels: number;
  /**
   * True while an attempt is being derived and tried. NOT whether it worked —
   * see the note at the top. It is the same for both answers.
   */
  working: boolean;
  /** She has asked for the envelope to go back; the machine withdraws. */
  leaving: boolean;
  prefersReduced: boolean;
  /** The measured height of the envelope lying on the bed, in pixels. */
  envHeight: number;
  /** The press has made contact. Here is the word the wheels were set to. */
  onPress: (word: string) => void;
}

export default function StampWheel({
  wheels,
  working,
  leaving,
  prefersReduced,
  envHeight,
  onPress,
}: StampWheelProps) {
  /*
   * Every wheel starts at A.
   *
   * A real date-stamp is left wherever it was last set, which would be lovely
   * and would also mean six wheels each an average of thirteen letters from
   * where they need to be. This machine is standing between her and a letter I
   * wrote her; it can afford to be found tidy.
   */
  const [letters, setLetters] = useState<number[]>(() => Array<number>(wheels).fill(0));

  const head = useAnimationControls();
  const [pressing, setPressing] = useState(false);

  /*
   * THE PRESS LETS GO BEFORE THE MACHINE IS TAKEN AWAY.
   *
   * When the word is right the phase advances the moment the letter decrypts,
   * which is very often while the press is still biting down — so this whole
   * component is unmounted mid-stroke and AnimatePresence lowers it out of
   * frame. Without this the head went down WITH it, still bearing on the
   * envelope, and swept across the paper on its way off the screen. Worse, the
   * clasp is directly underneath it: the one thing this entire step exists to
   * show was hidden under the press for the first third of its swing.
   *
   * `useIsPresent` flips false the instant the exit begins, which is the only
   * signal available here — and it says nothing about WHY, so the rule against
   * this component knowing whether she was right is intact. It lifts on the way
   * out for the same reason a real one would: the job is done either way.
   *
   * Faster than the exit, so the head is clear of the paper well before the
   * machine has finished lowering, and the clasp is in the open the whole time
   * it is swinging.
   */
  const present = useIsPresent();
  useEffect(() => {
    if (present) return;
    void head.start({
      y: 0,
      transition: prefersReduced ? { duration: 0 } : { duration: 0.3, ease: [0.16, 1, 0.3, 1] },
    });
  }, [present, head, prefersReduced]);

  /* Refs, because the press below is one long await and cannot see re-renders. */
  const busy = useRef(false);
  const mounted = useRef(true);
  const live = useRef({ working, letters });
  live.current = { working, letters };

  /*
   * SET TRUE ON THE WAY IN AS WELL AS FALSE ON THE WAY OUT.
   *
   * Written first as cleanup only — `useEffect(() => () => { … = false }, [])`
   * — which is the usual shorthand and is wrong under StrictMode. React mounts,
   * runs the cleanup, and mounts again; the cleanup latched the ref to false and
   * nothing ever put it back. The press then aborted at its very first `await`,
   * which meant it fell to the point of contact, never called onPress, never
   * bit, and never lifted. The machine took one word, silently did nothing with
   * it, and was dead for the rest of the session.
   *
   * It was invisible in a production build, where StrictMode does not
   * double-invoke, and broken every time in development — the worst possible
   * split, and the reason this is spelled out rather than tidied.
   */
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /*
   * The wheels, so focus can walk along them. A real spindle is one object and
   * the arrow keys should treat it as one.
   */
  const spindle = useRef<(HTMLDivElement | null)[]>([]);

  const moveFocus = useCallback((from: number, delta: number) => {
    const next = spindle.current[from + delta];
    next?.focus();
  }, []);

  const setLetter = useCallback((at: number, next: number) => {
    setLetters((previous) => {
      if (previous[at] === next) return previous;
      const copy = previous.slice();
      copy[at] = next;
      return copy;
    });
  }, []);

  /**
   * How far the press falls. Taken from the envelope it is falling onto, so the
   * head always lands on the paper rather than short of it or through it.
   */
  const travel = envHeight * 0.34;

  const push = useCallback(async () => {
    if (busy.current || leaving) return;
    busy.current = true;
    setPressing(true);

    /*
     * try/finally rather than a run of early returns, so that the machine
     * cannot be left jammed. `busy` is what stops a second press starting while
     * one is running; if any await in here throws or is interrupted and it is
     * never cleared, the press stops answering and the letter behind it becomes
     * unopenable for the rest of the session — with no error, because there is
     * deliberately nothing in this component that could report one. A stuck
     * clasp has to be impossible rather than unlikely.
     */
    try {
      /* Down to the paper. Quick, weighted, and entirely hers. */
      await head.start({
        y: travel * CONTACT,
        transition: prefersReduced ? { duration: 0 } : { duration: 0.4, ease: [0.4, 0.14, 0.3, 1] },
      });
      if (!mounted.current) return;

      /* Contact. Everything from here to the lift is the wait. */
      onPress(live.current.letters.map((index) => ALPHABET[index]).join(''));

      /*
       * The bite: the last of the travel, taken slowly and under load.
       *
       * Deliberately not awaited. Its duration is a long outside estimate of
       * the derive rather than a promise about it — what actually ends the
       * press is the loop below. If the browser finishes early the head is
       * still creeping when the clasp gives and this component is unmounted
       * mid-animation, which is correct: she never sees the press bottom out,
       * she sees it win.
       */
      void head.start({
        y: travel,
        transition: prefersReduced ? { duration: 0 } : { duration: 2.4, ease: 'linear' },
      });

      await delay(prefersReduced ? 0 : DWELL);
      while (mounted.current && live.current.working) await delay(70);
      if (!mounted.current) return;

      /*
       * And back up, having done nothing. There is no branch here and nothing
       * to report — BRIEF §8.1's refusal is a machine that simply lifts off
       * again.
       */
      await head.start({
        y: 0,
        transition: prefersReduced ? { duration: 0 } : { duration: 0.52, ease: [0.16, 1, 0.3, 1] },
      });
    } finally {
      busy.current = false;
      if (mounted.current) setPressing(false);
    }
  }, [head, travel, prefersReduced, onPress, leaving]);

  const onPressKey = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      void push();
    },
    [push],
  );

  return (
    <motion.div
      className={styles.machine}
      /*
       * It comes up out of the counter as she brings the envelope down to it,
       * and goes back down when she is finished with it. Never a panel that
       * appears: a machine that was always on the counter, arriving under the
       * thing she is holding.
       */
      initial={{ y: '100%' }}
      animate={{ y: leaving ? '100%' : '0%' }}
      exit={{ y: '100%' }}
      transition={
        prefersReduced ? { duration: 0 } : { duration: 0.72, ease: [0.32, 0.08, 0.24, 1] }
      }
    >
      {/* The cast body, standing on the counter, carrying the wheels. */}
      <div className={styles.body}>
        <div className={styles.wheels}>
          {letters.map((value, at) => (
            /* Keyed by position, because a wheel IS its position on the
             * spindle — the third wheel is the third wheel. There is no other
             * identity to key it by and it never reorders. */
            <Wheel
              key={at}
              value={value}
              ordinal={at + 1}
              total={wheels}
              locked={pressing}
              prefersReduced={prefersReduced}
              onChange={(next) => setLetter(at, next)}
              onMoveFocus={(delta) => moveFocus(at, delta)}
              register={(node) => {
                spindle.current[at] = node;
              }}
            />
          ))}
        </div>
      </div>

      {/* The bed the envelope lies on, lapping over its lower edge. */}
      <div className={styles.bed} aria-hidden="true" />

      {/* The two uprights the press slides on. */}
      <div className={`${styles.post} ${styles.postLeft}`} aria-hidden="true" />
      <div className={`${styles.post} ${styles.postRight}`} aria-hidden="true" />

      {/* ----------------------------------------------------------------
        THE PRESS.

        A button, because it is the one thing here that is pushed and it has to
        answer a keyboard. Everything a browser would give it is taken back off
        in the stylesheet — there is no radius, no system font and no focus ring
        that is not brass.

        It commits on pointer DOWN rather than on click, and that is not a
        shortcut. A press that waited for her to lift her finger would be a
        button; this one starts travelling the moment she leans on it, which is
        what a lever does and what makes the whole gesture read as weight rather
        than as a tap being acknowledged.
      ---------------------------------------------------------------- */}
      <motion.button
        type="button"
        className={styles.head}
        animate={head}
        onPointerDown={() => void push()}
        onKeyDown={onPressKey}
        aria-label="Press"
      >
        <span className={styles.knurl} aria-hidden="true" />
        <span className={styles.face} aria-hidden="true" />
      </motion.button>
    </motion.div>
  );
}
