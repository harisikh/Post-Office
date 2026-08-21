import type { KeyboardEvent } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';

import type { Deck } from '../data/useDeck';
import styles from './Machine.module.css';

/**
 * THE MACHINE (BRIEF §5.3) — a brass cabinet standing on the counter.
 *
 * ---------------------------------------------------------------------------
 * ONE CABINET WITH TWO WAYS IN, NOT TWO CABINETS.
 *
 * The brief proposes it and this build takes it, for a reason that is not
 * aesthetic. A tape and a disc are the same walk: she carries an object she is
 * holding to a thing on the counter and loads it. What differs is only what
 * happens after — a horn on one side, a lamphouse on the other. That is a
 * cabinet with two functions, not two cabinets.
 *
 * The load-bearing argument is memory. BRIEF §9 is explicit that inlined media
 * is four or five copies of itself on a phone, and the rule that keeps that
 * survivable is "one decrypted asset at a time". One cabinet means one
 * useDeck, which means one Blob and one object URL, which means that rule is
 * structural instead of an agreement two components have to keep. Two cabinets
 * is exactly where that goes wrong six months in, quietly, on her phone.
 *
 * ---------------------------------------------------------------------------
 * DOWN STILL MEANS ONE THING.
 *
 * LetterStage's rule is that downward means put it back, everywhere, at every
 * step. This machine does not break it — it extends it honestly: DOWN MEANS
 * GIVE IT TO WHATEVER IS BELOW YOU. While the cabinet is up, the thing below
 * her hands is an open brass well with a mouth in it, and pushing a cassette
 * down into an open cassette well is not an act anybody mistakes for filing.
 * While it is down, the thing below her is the drawer, and down files it.
 *
 * So the cabinet is never up at the same time as a put-back target, and there
 * is exactly one meaning for the gesture at any instant. The eject key is what
 * moves between the two states, and it works on an empty machine as well as a
 * loaded one — pressing it with nothing inside simply lowers the deck, which is
 * how she puts a tape back without playing it.
 *
 * ---------------------------------------------------------------------------
 * NOTHING HERE IS A CONTROL.
 *
 * There is no <audio> tag in this file and none anywhere in the project: a
 * tape's element is built with `new Audio()` inside useDeck and never enters
 * the document. There is no progress bar. Where the tape has got to is told by
 * the two spools on the cassette itself, one emptying as the other fills, which
 * is the indicator a machine of this age has and the only one it needs.
 *
 * The lever and the eject key are <button>s because they are pushed and a
 * keyboard has to reach them, exactly as the stamp-wheel's press is. Every
 * default a browser puts on one is taken back off in the stylesheet.
 *
 * ---------------------------------------------------------------------------
 * THE LEVER COMMITS ON POINTER DOWN, AND THAT IS NOT A FLOURISH.
 *
 * Safari on an iPhone will only begin playback inside a direct user gesture,
 * and a gesture is spent by the first await. `deck.toggle()` calls .play() on
 * its first line — see the long note in useDeck.ts — and this handler calls it
 * straight out of onPointerDown with nothing in between. A click handler would
 * still work; an async wrapper, an effect watching a state flag, or a `await`
 * before the call would all work perfectly on this laptop and fail silently on
 * hers.
 */

interface MachineProps {
  /** Which of the two ways in is open. It decides the top of the cabinet and
   *  nothing else — the case, the lever and the eject key are shared. */
  kind: 'tape' | 'disc';
  /** The transport. This component draws it and owns none of it. */
  deck: Deck;
  /** False while the cabinet is on its way back down into the counter. */
  raised: boolean;
  /** She has asked for the item to go back; the machine withdraws with it. */
  leaving: boolean;
  prefersReduced: boolean;
  /** The eject key was pressed. The stage lowers the cabinet. */
  onEject: () => void;
}

export default function Machine({
  kind,
  deck,
  raised,
  leaving,
  prefersReduced,
  onEject,
}: MachineProps) {
  const arm = useAnimationControls();

  /*
   * THE LEVER. Down is running, up is stopped, and it is a real two-position
   * lever rather than a button that changes its label.
   *
   * `deck.toggle()` is the first statement, synchronously, for the reason in the
   * note above. The arm's swing is started afterwards and deliberately not
   * awaited — the sound has already begun by the time the brass has moved,
   * which is the correct order for a machine and the only safe one on iOS.
   */
  const pull = useCallback(() => {
    if (!deck.loaded) return;
    deck.toggle();
  }, [deck]);

  /*
   * THE ARM FOLLOWS THE TRANSPORT, NOT THE FINGER.
   *
   * Written first as part of the press handler, which was wrong in a way that
   * only shows up at the end of a tape: the transport also stops by itself when
   * the recording runs out, and it stops when the phone takes a call or the page
   * goes to the background. A lever driven by her finger would have stayed down
   * through all three, and a lever left down on a machine that is not running is
   * the one thing in this room that would read as a broken control.
   *
   * So the arm is a picture of `deck.running` and nothing else. Every way the
   * transport can start or stop moves it, including the ones she did not do.
   */
  useEffect(() => {
    void arm.start({
      rotate: deck.running ? 26 : 0,
      transition: prefersReduced ? { duration: 0 } : { duration: 0.34, ease: [0.4, 0.14, 0.3, 1] },
    });
  }, [deck.running, arm, prefersReduced]);

  const onKey = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      pull();
    },
    [pull],
  );

  const eject = useCallback(() => {
    deck.eject();
    onEject();
  }, [deck, onEject]);

  return (
    <motion.div
      className={styles.machine}
      /*
       * It comes up out of the counter, the same way the stamp-wheel does and
       * with the same ease. Never a panel that appears: a machine that was
       * always on the counter, arriving under the thing she is holding.
       */
      initial={{ y: '100%' }}
      animate={{ y: leaving || !raised ? '100%' : '0%' }}
      exit={{ y: '100%' }}
      transition={prefersReduced ? { duration: 0 } : { duration: 0.72, ease: [0.32, 0.08, 0.24, 1] }}
    >
      {/* The cast body. Everything below the deck plate is this. */}
      <div className={styles.body}>
        {/*
          THE MOUTH — the dark slot the cassette stands in.

          It is drawn on the body rather than behind the cassette, because the
          whole machine sits above the held object in the stack: the object
          simply disappears at the plate line, which is what going into a slot
          looks like. Same trick as the pigeonhole's front lip.
        */}
        {kind === 'tape' ? (
          <div className={styles.mouth} aria-hidden="true">
            <span className={styles.mouthLip} />
          </div>
        ) : (
          <div className={styles.well} aria-hidden="true" />
        )}

        {/* The maker's bead cast across the front of the case. */}
        <span className={styles.bead} aria-hidden="true" />

        {/* ------------------------------------------------------------
          THE EJECT KEY.

          Always present, loaded or not. With a cassette in it, it gives the
          cassette back and lowers the cabinet; with nothing in it, it just
          lowers the cabinet — which is how she puts a tape back without ever
          having played it. One key, one meaning: I am done with this machine.
        ------------------------------------------------------------ */}
        <button
          type="button"
          className={styles.key}
          onPointerDown={eject}
          aria-label={
            deck.loaded
              ? kind === 'tape'
                ? 'Eject the tape'
                : 'Take the disc off the spindle'
              : 'Put the machine away'
          }
        >
          <span className={styles.keyFace} aria-hidden="true" />
        </button>
      </div>

      {/* ----------------------------------------------------------------
        THE HORN.

        A small brass speaker on the left of the deck, the way a dictaphone
        has one. It is scenery and it never moves: a horn that pulsed with the
        sound would be decorative animation serving nothing, which BRIEF §4
        rules out, and the lever and the turning spools already say plainly
        that the machine is running.
      ---------------------------------------------------------------- */}
      {kind === 'tape' ? (
        <div className={styles.horn} aria-hidden="true">
          <span className={styles.hornNeck} />
          <span className={styles.hornBell}>
            <span className={styles.hornMouth} />
          </span>
        </div>
      ) : (
        /* ----------------------------------------------------------------
          THE LAMPHOUSE — the same corner of the cabinet, doing the other job.

          It stands exactly where the horn stands, because it is the same
          cabinet with another function rather than a second object (see the
          note at the top of this file). A brass box with a lens in it, aimed
          up and across at the wall of the post office.

          The lens is lit while the lamp is on and dark when it is not. That is
          not decoration: it is the one place on the machine that says the lamp
          is burning, and it follows `started` rather than `running` for the
          same reason the picture does — a projector whose lamp went out every
          time the film was paused would strobe the room.
        ---------------------------------------------------------------- */
        <div className={styles.lamphouse} aria-hidden="true">
          <span className={styles.vent} />
          <span className={`${styles.lens}${deck.started ? ` ${styles.lit}` : ''}`} />
        </div>
      )}

      {/*
        THE SPINDLE, through the hole in the middle of the disc.

        Drawn by the machine and therefore in front of the disc, which is
        exactly right for a spindle: what she sees is the brass boss standing
        proud through the hole. HeldObject seats the disc so its hole lands on
        this line — see SEAT_Y there.
      */}
      {kind === 'disc' && (
        <div className={styles.spindle} aria-hidden="true">
          <span className={styles.spindleTip} />
        </div>
      )}

      {/* ----------------------------------------------------------------
        THE LEVER, on the right of the well.

        A pivoted brass arm with a turned knob on the end. It rests upright and
        swings forward when the transport runs, and it is the only thing in the
        room that starts a recording.
      ---------------------------------------------------------------- */}
      <div className={styles.gate} aria-hidden="true">
        <span className={styles.pivot} />
      </div>

      <motion.button
        type="button"
        className={styles.lever}
        animate={arm}
        initial={{ rotate: 0 }}
        onPointerDown={pull}
        onKeyDown={onKey}
        disabled={!deck.loaded}
        aria-label={
          kind === 'tape'
            ? deck.running
              ? 'Stop the tape'
              : 'Start the tape'
            : deck.running
              ? 'Stop the projector'
              : 'Start the projector'
        }
      >
        <span className={styles.leverArm} aria-hidden="true" />
        <span className={styles.leverKnob} aria-hidden="true" />
      </motion.button>
    </motion.div>
  );
}

/* ===========================================================================
 * THE PICTURE, ON THE WALL OF THE POST OFFICE.
 *
 * BRIEF §5.3 chose projection over a peephole for one reason and states it
 * plainly: "a video of me is the one item on the wall where size is the whole
 * point; a peephole would shrink it to a coin she squints at". So this fills
 * the frame, and everything about how it is sized follows from that.
 *
 * ---------------------------------------------------------------------------
 * IT IS A SEPARATE COMPONENT BECAUSE IT LIVES ON THE OTHER SIDE OF THE ROOM.
 *
 * The cabinet is in the foreground, above the disc, at the bottom of the stage.
 * The picture is on the wall BEHIND both of them. They cannot be the same
 * element — a projector that drew its own picture would be drawing it in front
 * of itself.
 *
 * So LetterStage renders this between the darkened room and the machine, which
 * is where a thrown picture actually is.
 *
 * ---------------------------------------------------------------------------
 * `object-fit: contain`, AND THAT IS WHAT FILLING THE FRAME MEANS.
 *
 * The one video this was built for is portrait phone footage, 720 by 1280, and
 * the brief promises landscape has to work too. Those two want opposite things
 * from `cover`: on a portrait phone, a portrait film under `cover` is nearly
 * right and a landscape film has most of itself cropped away — which is the one
 * outcome §5.3 rules out by name.
 *
 * `contain` is also what a projector does. A beam is the shape of what is in
 * the gate; it does not crop the film to fit the wall, it throws the whole
 * frame as large as the wall allows. The letterboxing is transparent rather
 * than black, so what she sees is a lit rectangle of picture on a dark wall and
 * no bars anywhere. A portrait film lands about 370 by 660 on a phone. A
 * landscape one lands full width. Both are as large as the room permits, which
 * is the promise.
 *
 * ---------------------------------------------------------------------------
 * THE ELEMENT IS MOVED HERE, NOT CREATED HERE.
 *
 * useDeck built it, because `load()` has to set `src` synchronously and owns
 * the one object URL. This appends that element into the beam and takes it out
 * again on the way past. It never creates one, never sets a source on one, and
 * never revokes anything — there is exactly one place in this project that
 * holds decrypted bytes and this is not it.
 *
 * It carries no `controls` attribute and it never will. `playsInline` is set on
 * it in useDeck, twice, because without it iOS takes the video fullscreen and
 * puts Apple's own transport bar over it — which is precisely the visible media
 * control §5.3 forbids, arriving by default, on the one device that matters.
 * ========================================================================= */

interface ProjectionProps {
  /** The element the picture comes out of, or null before a disc is loaded. */
  video: HTMLVideoElement | null;
  /** The lamp. Not the transport — see `started` in useDeck.ts. */
  lit: boolean;
  prefersReduced: boolean;
}

export function Projection({ video, lit, prefersReduced }: ProjectionProps) {
  const beam = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = beam.current;
    if (box === null || video === null) return undefined;

    box.appendChild(video);
    return () => {
      /* Guarded, because React owns this div and something else may already
       * have taken the element back — removing a child that is not ours throws,
       * and a throw in a cleanup takes the whole stage down with it. */
      if (video.parentNode === box) box.removeChild(video);
    };
  }, [video]);

  return (
    <motion.div
      ref={beam}
      className={styles.screen}
      initial={{ opacity: 0 }}
      animate={{ opacity: lit ? 1 : 0 }}
      /*
       * A lamp coming up to temperature, not a fade-in. Slow enough to feel
       * like something warming, and it happens exactly twice — once when she
       * first pulls the lever and once when she takes the disc off the spindle.
       */
      transition={prefersReduced ? { duration: 0 } : { duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      aria-hidden="true"
    />
  );
}
