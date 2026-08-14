import type { CSSProperties, PointerEvent } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import type { PanInfo } from 'framer-motion';
import { motion } from 'framer-motion';

import type { SealedPayload, WallEntry } from '../data/types';
import { itemTypeOf } from '../data/types';
import { parcelStyle } from '../data/objects';
import { Cassette, DiscFace } from './MailObject';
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
 * THIS IS THE SEAM, AND IT IS SUPPOSED TO BE VISIBLE.
 *
 * BRIEF §5.3 does not end here. A tape and a disc go to a machine that lives in
 * the room — a brass cabinet whose slot swallows the cassette with a mechanical
 * click, and a lantern that throws the picture onto the wall of the post office
 * itself. That machine is the next session's work, and this session builds no
 * part of it.
 *
 * The restraint is the point rather than a shortfall. The obvious way to make
 * this feel finished today is an `<audio>` tag under the cassette, and it is
 * precisely what §5.3 forbids — "never a `<video>` or `<audio>` tag sitting on
 * top of the page" — and §9 forbids again for collectibles. A stand-in that
 * works is a stand-in that stays.
 *
 * So what she gets today is honest and complete on its own terms: the object,
 * at hand size, lit, with the handwriting on its label finally legible. That
 * label is a real thing to have arrived at — BRIEF §5.3 puts the title or the
 * date there, so a tape she has opened tells her what it is even before there
 * is anything to play it on.
 *
 * WHAT THE NEXT SESSION HAS TO ADD, AND WHAT IT DOES NOT.
 *
 * It adds one more thing she can do with what she is holding: carry it to the
 * counter. Everything below stays — the object, its arrival, the put-back
 * gesture, the spoken description. The decrypted bytes are already waiting in
 * `payload.assets`, and src/data/sealed.ts has the one function that turns one
 * into a Blob the browser will play. Nothing here has to be undone.
 */

/** How far she has to drag before putting it back takes. */
const PUT_BACK = 0.3;
const FLICK = 420;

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
function spoken(entry: WallEntry, title: string | undefined): string {
  const named = title === undefined ? '' : `, labelled “${title}”`;

  switch (itemTypeOf(entry)) {
    case 'bouquet':
      return 'A bunch of flowers, unwrapped. Drag it down to put it back.';
    case 'tape':
      return `A cassette${named}. There is nothing in the room to play it on yet. Drag it down to put it back.`;
    case 'disc':
      return `A disc${named}. There is nothing in the room to play it on yet. Drag it down to put it back.`;
    default:
      return 'Drag it down to put it back.';
  }
}

export default function HeldObject({
  entry,
  payload,
  ceremony,
  leaving,
  prefersReduced,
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
      if (info.offset.y > height * PUT_BACK || info.velocity.y > FLICK) onPutBack();
    },
    [onPutBack],
  );

  const stopBubble = useCallback((event: PointerEvent) => event.stopPropagation(), []);

  return (
    <motion.div
      ref={ref}
      className={`${styles.held} ${styles[type]}`}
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
        leaving ? { y: 260, scale: 0.8, opacity: 0 } : { y: 0, scale: 1, opacity: 1 }
      }
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: ceremony ? 0.72 : 0.34, ease: [0.22, 0.61, 0.36, 1] }
      }
      drag={leaving ? false : true}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.16}
      dragMomentum={false}
      onDragEnd={onDragEnd}
      onPointerDown={stopBubble}
    >
      <div className={styles.object}>
        {type === 'tape' && (
          <Cassette seed={entry.seed} detail title={payload?.title} />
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
      <p className={styles.spoken}>{spoken(entry, payload?.title)}</p>
    </motion.div>
  );
}

/**
 * The bunch, with the paper gone.
 *
 * Built from the same `parcelStyle` call the wrapped version uses, so these are
 * the identical flowers in the identical arrangement — she is looking at what
 * was inside the paper, not at a second bouquet that resembles it. What changes
 * is only that the stems are now visible all the way down to where her hand is,
 * because there is nothing covering them.
 */
function Blooms({ entry }: { entry: WallEntry }) {
  const { vars, blooms, sprigs } = parcelStyle(entry.seed);

  return (
    <span className={styles.bunch} style={vars as CSSProperties} aria-hidden="true">
      {/* The gathered stems, below the heads and above her hand. */}
      <span className={styles.stems} />

      {sprigs.map((sprig, i) => (
        <span
          key={`sprig-${i}`}
          className={styles.sprig}
          style={
            {
              left: sprig.x,
              top: sprig.y,
              height: sprig.length,
              '--sprig-angle': sprig.angle,
            } as CSSProperties
          }
        />
      ))}

      {blooms.map((bloom, i) => (
        <span
          key={`bloom-${i}`}
          className={`${styles.bloom}${bloom.open ? ` ${styles.bloomOpen}` : ''}`}
          style={
            {
              left: bloom.x,
              top: bloom.y,
              width: bloom.size,
              '--bloom': bloom.colour,
              '--bloom-angle': bloom.angle,
            } as CSSProperties
          }
        >
          {bloom.open && <span className={styles.bloomEye} />}
        </span>
      ))}
    </span>
  );
}
