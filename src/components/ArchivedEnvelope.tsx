import type { CSSProperties } from 'react';

import { envelopeVars } from '../data/envelope';
import styles from './ArchivedEnvelope.module.css';

/**
 * AN ENVELOPE THAT HAS BEEN OPENED, LYING IN THE DRAWER.
 *
 * ---------------------------------------------------------------------------
 * THIS IS NOT A PICTURE OF THE ENVELOPE. IT IS THE ENVELOPE.
 *
 * Third consumer of src/data/envelope.ts, on exactly the terms the note at the
 * top of that file sets out: every trait that decides the silhouette — the
 * folds, the apexes, the lopsided wax outline, the line the seal broke along —
 * comes from the same seeded function the wall and the hand both read. Nothing
 * here is redrawn and nothing here may contradict. If the seal on the envelope
 * in her drawer broke along a different line than the one she watched give way,
 * the drawer stops holding her letters and starts holding pictures of them.
 *
 * Two things about it have changed, and both are consequences of her having
 * opened it rather than decorations added afterwards:
 *
 *   THE TWINE IS GONE. She pulled it off. It is not somewhere else in the
 *   drawer, it is simply not part of this object any more.
 *
 *   THE SEAL IS BROKEN, AND STAYS BROKEN. The same two halves, parted along
 *   the same seeded crack, at rest where they fell. Not animated: the breaking
 *   already happened, months ago, and replaying it every time she opens the
 *   drawer would turn the one irreversible moment in the whole ceremony into a
 *   loop.
 *
 * On top of that it is WORN — see the stylesheet. Wear is the drawer's own
 * addition and the only thing here that is not inherited.
 *
 * ---------------------------------------------------------------------------
 * IT LIES FLAT, AND THAT IS NOT A THIRD SHAPE.
 *
 * On the wall it stands on its short edge, because that is how mail waits in a
 * sorting frame. In her hand it is landscape. Here it is landscape too, lying
 * in a tray, because that is how filed mail sits. The object is 1.4:1 in all
 * three places; what changes is which way up the furniture holds it, which is
 * the same rule Envelope.module.css already states.
 *
 * Deliberately no Framer Motion, no state, no effects — same budget discipline
 * as the wall envelope. A drawer may hold a great many of these one day.
 */

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/**
 * "2026-08-07" → { day: "7", month: "AUG", year: "2026" }.
 *
 * Split rather than parsed through Date. `new Date("2026-08-07")` is read as
 * UTC midnight and then displayed in her timezone, which west of Greenwich
 * silently prints the day before — a letter postmarked one day earlier than
 * the evening she actually opened it. The string is already the local date we
 * wrote (see savedState.ts); taking it apart is both correct and cheaper.
 */
function postmarkDate(on: string): { day: string; month: string; year: string } | null {
  const parts = on.split('-');
  if (parts.length !== 3) return null;

  const month = MONTHS[Number(parts[1]) - 1];
  if (month === undefined) return null;

  return { day: String(Number(parts[2])), month, year: parts[0] };
}

interface ArchivedEnvelopeProps {
  /** The style token from wall.json — every trait, exactly as everywhere else. */
  seed: string;
  /** The day she opened it, "YYYY-MM-DD". Struck across it as a postmark. */
  openedOn: string;
}

export default function ArchivedEnvelope({ seed, openedOn }: ArchivedEnvelopeProps) {
  const date = postmarkDate(openedOn);

  return (
    <span className={styles.envelope} style={envelopeVars(seed) as CSSProperties}>
      {/*
        The back of the envelope, folded in the order a person folds it. The
        two side flaps are ::before and ::after on the parent, as on the wall.
      */}
      <span className={styles.bottomFlap} />
      <span className={styles.flap} />

      {/* The seal, in the two pieces it broke into. No twine holding it now. */}
      <span className={`${styles.wax} ${styles.waxLeft}`} />
      <span className={`${styles.wax} ${styles.waxRight}`} />

      {/* Handling: a soft crease across one corner, and the paper's own fibre. */}
      <span className={styles.crease} />
      <span className={styles.fibre} />

      {/*
        THE POSTMARK.

        BRIEF §12 asks for two things on an archived envelope — the date it was
        opened, and a faded postal stamp. This is both of them, because on real
        mail they are one object: a postmark IS a date, struck in ink, and
        printing the date a second time as a caption underneath would be a
        label on a museum case rather than a mark on a letter.

        Struck at a seeded angle, over the paper AND over the broken wax, the
        way a real cancellation lands on whatever is under it.
      */}
      {date !== null && (
        <span className={styles.postmark} aria-hidden="true">
          <span className={styles.postmarkRing} />
          <span className={styles.postmarkDay}>{date.day}</span>
          <span className={styles.postmarkMonth}>{date.month}</span>
          <span className={styles.postmarkYear}>{date.year}</span>
        </span>
      )}
    </span>
  );
}
