import type { PointerEvent } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import type { PanInfo } from 'framer-motion';
import { motion } from 'framer-motion';

import type { SealedPayload, WallEntry } from '../data/types';
import { itemTypeOf } from '../data/types';
import { Bunch, Cassette, DiscFace } from './MailObject';
import styles from './HeldObject.module.css';

/**
 * WHAT SHE IS HOLDING, ONCE IT IS OUT OF ITS WRAPPING.
 *
 * The last beat of BRIEF §11 for the three kinds of mail that are objects
 * rather than words: the flowers are unwrapped, the cassette is out of its
 * sleeve, the disc is out of its. Letter.tsx is this component's opposite
 * number and the two are deliberately parallel — same arrival, same single
 * downward gesture to put it away, same refusal to be a dialog.
 *
 * ---------------------------------------------------------------------------
 * THE SEAM THAT WAS LEFT HERE IS NOW CLOSED, AND IT COST ONE PROP.
 *
 * This file used to end with the object in her hand and nowhere to take it,
 * because BRIEF §5.3's machine had not been built. That note promised the
 * machine would add exactly one thing she could do with what she is holding —
 * carry it to the counter — and that nothing here would have to be undone.
 *
 * That is what happened. The object is unchanged, its arrival is unchanged, the
 * put-back gesture is unchanged, and the spoken description gained a clause.
 * What is new is that when a machine is standing open below her hands, the same
 * downward gesture hands the object to the machine instead of to the box.
 *
 * ---------------------------------------------------------------------------
 * WHY THAT IS NOT DOWN MEANING TWO THINGS.
 *
 * LetterStage's rule is that downward means put it back, and it is the rule the
 * whole opening ceremony rests on. This does not add a second meaning to it; it
 * states the rule the way it was always true: DOWN MEANS GIVE IT TO WHATEVER IS
 * BELOW YOU.
 *
 * The machine and the box are never below her at the same time. While the
 * cabinet is up, the thing under her hands is an open brass well with a slot in
 * it. While it is down, the thing under her hands is the drawer. The eject key
 * is what moves between those two states — and it works on an empty machine as
 * well as a loaded one, so putting a tape back without playing it is one press
 * and then the same downward gesture as everything else.
 *
 * ---------------------------------------------------------------------------
 * THE CASSETTE IS NEVER HANDED OVER TO ANOTHER COMPONENT.
 *
 * It would have been natural for the machine to draw the tape once it is
 * loaded, and it would have been wrong: two components drawing the same object
 * at the same place is one frame of the wrong one, some day, on her phone.
 *
 * So this element keeps the cassette for its whole life. Loading is this
 * element animating down and back — scaling as it goes, because it is moving
 * away from her into the machine — and the machine's case is simply drawn OVER
 * its lower edge, which is the same trick the pigeonhole plays with its front
 * lip and the stamp-wheel plays with its bed. There is no clip, no overflow and
 * no handoff. See --deck-plate in LetterStage.module.css, which is the one line
 * both components solve against.
 */

/** How far she has to drag before putting it back takes. */
const PUT_BACK = 0.3;
const FLICK = 420;

/**
 * How far she has to push before the machine takes it.
 *
 * Shorter than PUT_BACK on purpose. Putting a thing away is a decision and
 * should want a committed gesture; pushing a cassette into a slot that is
 * already open under it is a nudge, and a well that demanded a third of the
 * object's height before it would accept anything would feel like a machine
 * fighting her.
 */
const LOAD = 0.18;

/**
 * WHERE THE CASSETTE COMES TO REST IN THE WELL, AND WHY IT IS A PERCENTAGE.
 *
 * Both numbers are of the object's own height, so they hold on any screen
 * without a measurement, a media query or a resize listener anywhere. The
 * arithmetic behind the 24, in fractions of --env-w:
 *
 *   resting bottom          0.420          (--env-w * 0.42, see .held below)
 *   the deck plate          0.320          (--deck-plate, LetterStage.module.css)
 *   object height           0.608
 *   height once seated      0.608 * 0.62 = 0.377
 *   swallowed by the slot   0.377 * 0.12 = 0.045
 *   seated bottom           0.320 - 0.045 = 0.275
 *   therefore it drops      0.420 - 0.275 = 0.145  =  24% of 0.608
 *
 * The 12% swallow is not a guess either. It has to be deep enough to read as
 * inside the machine — it comes to about the depth of the mouth's own cut — and
 * shallow enough that the two hub windows stay above the plate, because those
 * are the position indicator (BRIEF §5.3) and a machine that hides its own
 * indicator inside itself would be a machine with no indicator.
 *
 * The scale is not a cassette shrinking. It is a cassette moving away from her
 * into a machine standing further off than her hands are, which is the same
 * thing the letter does when it goes back to the slot.
 */
const SEAT_SCALE = 0.62;

/**
 * The two differ because the two machines hold them differently, and both fall
 * out of the same arithmetic.
 *
 * A CASSETTE stands in a slot and is swallowed by about a fifth, deep enough to
 * read as inside the machine and shallow enough that its two hub windows stay
 * above the plate — those are the position indicator (BRIEF §5.3), and a
 * machine that hid its own indicator inside itself would have none.
 *
 * A DISC goes on a spindle, and the spindle passes through the hole in its
 * middle. So it is not "a bit swallowed" at all: the hole has to arrive exactly
 * at the plate line, which puts the whole lower half of the disc behind the
 * brass and leaves the top half standing out of it — a bright arc rising out of
 * the machine, which is the one thing in this room that catches the lamp.
 *
 *   object height (of --env-w)     tape 0.608     disc 0.795
 *   height once seated (x 0.62)         0.377          0.493
 *   how far its bottom must fall        0.145          0.347
 *   as a percentage of its height        24%            44%
 *
 * Percentages of the object's own height, so both hold on any screen with no
 * measurement, no media query and no resize listener anywhere.
 */
const SEAT_Y: Record<string, string> = { tape: '24%', disc: '44%' };

interface HeldObjectProps {
  entry: WallEntry;
  /** The decrypted payload, or null if it somehow never arrived. */
  payload: SealedPayload | null;
  /**
   * False when it came out of the archive drawer. She has held this before, so
   * it arrives rather than being unwrapped at her — see the note on `ceremony`
   * in Letter.tsx, which makes the same distinction for the same reason.
   */
  ceremony: boolean;
  leaving: boolean;
  prefersReduced: boolean;
  /**
   * True while a machine is standing open below her hands (BRIEF §5.3). It
   * changes exactly one thing: what the downward gesture hands the object to.
   * Absent or false and this component behaves precisely as it did before the
   * machine existed, which is what a bouquet always gets.
   */
  mouthOpen?: boolean;
  /** True once it is seated in the machine. It stops being draggable. */
  loaded?: boolean;
  /** How full each spool is, while the transport is running. Tapes only. */
  spoolL?: string;
  spoolR?: string;
  /** She pushed it into the slot. */
  onLoad?: () => void;
  onPutBack: () => void;
  onGone: () => void;
}

/**
 * What a screen reader is told she is holding.
 *
 * A description of the object, never a type name and never a status. The tape
 * and the disc mention that there is nothing to play them on yet, because that
 * is a fact a sighted visitor gets for free from the room — she can see there
 * is no machine on the counter — and withholding it here would leave a screen
 * reader hunting for a control that does not exist.
 */
function spoken(
  entry: WallEntry,
  title: string | undefined,
  mouthOpen: boolean,
  loaded: boolean,
): string {
  const named = title === undefined ? '' : `, labelled “${title}”`;
  const type = itemTypeOf(entry);

  if (type === 'bouquet') return 'A bunch of flowers, unwrapped. Drag it down to put it back.';

  const thing = type === 'tape' ? `A cassette${named}` : `A disc${named}`;

  /*
   * Once it is in the machine this element is no longer the thing she acts on —
   * the lever and the eject key are, and both are ordinary buttons a screen
   * reader will find and announce for itself. Saying anything more here would
   * be describing controls that are already described.
   */
  if (loaded) return `${thing}, loaded in the machine.`;

  if (mouthOpen) {
    return `${thing}. The machine is open below it. Drag it down to load it.`;
  }

  return `${thing}. Drag it down to put it back.`;
}

export default function HeldObject({
  entry,
  payload,
  ceremony,
  leaving,
  prefersReduced,
  mouthOpen = false,
  loaded = false,
  spoolL,
  spoolR,
  onLoad,
  onPutBack,
  onGone,
}: HeldObjectProps) {
  const ref = useRef<HTMLDivElement>(null);
  const type = itemTypeOf(entry);

  /* Going home: it drops back toward the slot and the stage unmounts. Timed
   * exactly as the letter's departure is, because it is the same journey. */
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = window.setTimeout(onGone, prefersReduced ? 0 : 620);
    return () => window.clearTimeout(timer);
  }, [leaving, prefersReduced, onGone]);

  /*
   * ONE GESTURE, AND IT IS THE SAME ONE AS EVERYWHERE ELSE.
   *
   * Downward means put it back, at every step of every opening, on every kind
   * of mail — see the long note in LetterStage.tsx. There is deliberately no
   * sideways gesture here: a letter turns pages sideways and an object has no
   * pages, so a sideways drag finds nothing and the object settles back, which
   * is what a thing in your hand does when you move it and let go.
   */
  const onDragEnd = useCallback(
    (_event: unknown, info: PanInfo) => {
      const height = ref.current?.offsetHeight ?? 300;
      /*
       * ONE GESTURE, AND WHAT IS BELOW HER DECIDES WHAT IT MEANS.
       *
       * There is no second gesture here and no modifier on the first. The
       * downward drag is the same drag it always was; when a machine is
       * standing open under her hands it is the machine that receives the
       * object, and when there is no machine it is the box. See the note at the
       * top of this file about why that is the rule holding rather than the
       * rule being bent.
       */
      const threshold = mouthOpen ? LOAD : PUT_BACK;
      if (info.offset.y <= height * threshold && info.velocity.y <= FLICK) return;

      if (mouthOpen) onLoad?.();
      else onPutBack();
    },
    [mouthOpen, onLoad, onPutBack],
  );

  const stopBubble = useCallback((event: PointerEvent) => event.stopPropagation(), []);

  return (
    <motion.div
      ref={ref}
      className={`${styles.held} ${styles[type]}${loaded ? ` ${styles.seated}` : ''}`}
      /*
       * It comes UP, out of the wrapping it was in, and settles. The travel is
       * short and the ease is the paper one, because this is the same hand
       * finishing the same movement it started at the slot — not a new thing
       * appearing.
       *
       * On a re-read it arrives faster and from less far away, exactly as the
       * letter does: there is no unwrapping left to finish, and a full-length
       * arrival every time she goes back to a tape she loves would be a second
       * of ceremony charged for nothing.
       */
      initial={ceremony ? { y: 90, scale: 0.84, opacity: 0 } : { y: 40, scale: 1, opacity: 0 }}
      animate={
        leaving
          ? { y: 260, scale: 0.8, opacity: 0 }
          : loaded
            ? /* Into the well. See SEAT_Y above for where these two come from. */
              { y: SEAT_Y[type] ?? '24%', scale: SEAT_SCALE, opacity: 1 }
            : { y: 0, scale: 1, opacity: 1 }
      }
      transition={
        prefersReduced
          ? { duration: 0 }
          : loaded
            ? /* A slot taking a cassette is quick and it ends hard. This is the
               * one movement in the whole opening that is not paper. */
              { duration: 0.4, ease: [0.4, 0.14, 0.3, 1] }
            : { duration: ceremony ? 0.72 : 0.34, ease: [0.22, 0.61, 0.36, 1] }
      }
      /*
       * Once it is in the machine it is the machine's. Dragging a seated
       * cassette back out with a finger would make the eject key decoration,
       * and a key that is decoration is the first thing that stops being
       * pressed.
       */
      drag={leaving || loaded ? false : true}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.16}
      dragMomentum={false}
      onDragEnd={onDragEnd}
      onPointerDown={stopBubble}
    >
      <div className={styles.object}>
        {type === 'tape' && (
          <Cassette
            seed={entry.seed}
            detail
            title={payload?.title}
            /*
             * Undefined until it is running in the machine, and then the two
             * spools are where the recording has got to — see spools() in
             * useDeck.ts. On the wall and in her hand the seeded amounts stand,
             * because a cassette out of a machine is wound wherever it was last
             * left.
             */
            spoolL={spoolL}
            spoolR={spoolR}
          />
        )}

        {type === 'disc' && <DiscFace seed={entry.seed} />}

        {type === 'bouquet' && <Blooms entry={entry} />}
      </div>

      {/* ----------------------------------------------------------------
        THE FLORIST'S CARD, and the one line a bouquet might carry.

        BRIEF §5.2 says a bouquet carries "no text or almost none", and this is
        the "almost": a small card on a stick among the stems, the way a real
        bunch arrives. It is not rendered at all when there is nothing written,
        which is most of the time — an empty card tucked into every bouquet
        would be a caption slot waiting to be filled rather than a note somebody
        wrote.

        The disc and the cassette have nowhere to put a line and do not need
        one; what they have to say is on their labels, in her hand, in ink.
      ---------------------------------------------------------------- */}
      {type === 'bouquet' && payload !== null && payload.body.trim() !== '' && (
        <span className={styles.card} aria-hidden="true">
          <span className={styles.cardInk}>{payload.body.trim()}</span>
        </span>
      )}

      {/*
        Spoken, not shown. Everything a sighted visitor gets from looking at
        this — what it is, what is written on it, and that there is nowhere to
        play it yet — said once, here, off the object itself.
      */}
      <p className={styles.spoken}>{spoken(entry, payload?.title, mouthOpen, loaded)}</p>
    </motion.div>
  );
}

/**
 * The bunch, with the paper gone.
 *
 * Drawn by the same `Bunch` the wrapped version uses, from the same token, so
 * these are the identical flowers in the identical arrangement — she is looking
 * at what was inside the paper, not at a second bouquet that resembles it.
 * What changes is only that the stems are now visible all the way down to the
 * fist, because there is nothing covering them.
 *
 * That works with no argument passed and nothing switched on. Every stem in the
 * drawing converges on a point pinned to the bottom of whatever box `Bunch` is
 * given; in a pigeonhole the paper stands in front of that point, and here it
 * is her hand. The bunch never had to be told which of the two it was in.
 */
function Blooms({ entry }: { entry: WallEntry }) {
  return (
    <span className={styles.bunch} aria-hidden="true">
      <Bunch seed={entry.seed} />
    </span>
  );
}
