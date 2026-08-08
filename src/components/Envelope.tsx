import type { CSSProperties } from 'react';

import { envelopeVars } from '../data/envelope';
import styles from './Envelope.module.css';

/**
 * ONE ENVELOPE, STANDING ON EDGE IN ITS PIGEONHOLE.
 *
 * Everything about how it looks — the paper colour, the lean, the pattern its
 * four flaps were folded to, the slack in its twine, the lopsided blob of wax
 * — comes from src/data/envelope.ts, which is also what the hand-sized
 * envelope in the opening sequence uses. See the note there on why that had to
 * be shared rather than duplicated.
 *
 * The envelope is landscape, like real mail. On the wall it is not reshaped to
 * fit the box, it is turned ninety degrees and stood on its short edge, which
 * is how mail actually sits in a sorting frame. It turns back as she lifts it
 * out — see OpeningSequence.tsx. The object never changes shape, only which
 * way up it is, and she watches it turn.
 *
 * This component stays deliberately plain: no Framer Motion, no state, no
 * effects. There are 120 pigeonholes on this wall and a phone has to paint all
 * of them. Four spans and three pseudo-elements is the entire budget; the two
 * side flaps are pseudo-elements precisely because they cost no DOM. The
 * animation budget for this project is spent entirely on the one envelope she
 * is actually holding.
 */

interface EnvelopeProps {
  /**
   * The style token from wall.json — the palette, the paper, the hand and the
   * per-envelope randomness, packed into one opaque string. Everything this
   * envelope looks like comes out of it. See src/data/envelope.ts.
   */
  seed: string;
  /**
   * The situation written on the face (BRIEF §5.1), where the manifest wrote
   * one. Absent for envelopes that carry no line; that is now an ordinary
   * difference between two pieces of mail rather than the category tell it used
   * to be.
   *
   * It is rendered at true envelope scale, in `cqh` units off the envelope's
   * own box, so the SAME element is a few illegible strokes of ink in a
   * pigeonhole and a readable line under the reading glass. One piece of
   * writing at two sizes, exactly like the wax and the twine — see the note at
   * the top of src/data/envelope.ts.
   */
  line?: string;
  /**
   * Stands the envelope up the way she would hold it, instead of on its short
   * edge the way it is filed.
   *
   * Only the reading glass asks for this, and only because writing turned
   * ninety degrees is not writing she can read. The alternative — leaving it
   * filed and expecting her to tilt her head — is not a reading experience, it
   * is a puzzle. Everything else about the object is untouched, including its
   * seeded lean, so it is plainly the same envelope, just held.
   */
  upright?: boolean;
  /**
   * THE BRASS CLASP (BRIEF §8.1).
   *
   * An ordinary envelope is closed with the string tie. A protected one is
   * additionally closed with a small brass clasp threaded through the flap, and
   * the brief is specific about why it is a physical object rather than a
   * badge: she can see it from across the room, long before she is close enough
   * to read anything.
   *
   * It is drawn from the shared --env-clasp-* variables, like the wax and the
   * twine, so this is the same fitting at the same seeded place and angle as
   * the one on the envelope she ends up holding — and its position is solved
   * from the flap's own crease rather than seeded loose, so it is genuinely
   * threaded through the flap on every fold pattern. See src/data/envelope.ts.
   *
   * At this size it is about three pixels and there is no shape to see. What it
   * has to be out here is a TELL, not a legible fitting: brass is the only
   * metal on a wall of paper, ink, twine and wax, so three pixels of it carries
   * §8.1's "she can see the clasp from across the room" on colour alone. The
   * structure arrives at hand size. See the note in Envelope.module.css.
   */
  clasped?: boolean;
  /**
   * What the clasp wants, in ink beside the situation line.
   *
   * Rendered as ink on the envelope, at true envelope scale, exactly like the
   * situation line above it — so it is a few illegible strokes on the wall and
   * a readable line under the reading glass, with nothing revealed on tap and
   * no second device to learn. That is BRIEF §8.1 and §10.1 agreeing: "no new
   * device, no second glass, just the existing lens brought over a different
   * envelope."
   */
  hint?: string;
}

export default function Envelope({
  seed,
  line,
  upright = false,
  clasped = false,
  hint,
}: EnvelopeProps) {
  return (
    <span
      className={
        `${styles.envelope} ${styles.ready}` + (upright ? ` ${styles.upright}` : '')
      }
      style={envelopeVars(seed) as CSSProperties}
      /*
       * Still hidden from assistive technology, INCLUDING the line — a screen
       * reader gets it from the pigeonhole's own label instead, where it can be
       * said once, in a sentence, rather than as a loose fragment of text
       * floating inside a decorative drawing of an envelope. See Pigeonhole.tsx.
       */
      aria-hidden="true"
    >
      {/*
        The back of a sealed envelope, in the order a person folds it. The two
        side flaps are ::before and ::after on the parent — they are pure
        decoration and 120 boxes cannot afford two more nodes each.
      */}
      <span className={styles.bottomFlap} />
      <span className={styles.flap} />
      {line !== undefined && <span className={styles.ink}>{line}</span>}
      {hint !== undefined && <span className={`${styles.ink} ${styles.hint}`}>{hint}</span>}
      <span className={styles.twine} />
      {clasped && <span className={styles.clasp} />}
      <span className={styles.wax} />
    </span>
  );
}
