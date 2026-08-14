import type { WallEntry } from '../data/types';
import { itemTypeOf } from '../data/types';
import ArchivedEnvelope from './ArchivedEnvelope';
import MailObject from './MailObject';
import styles from './ArchivedItem.module.css';

/**
 * ONE PIECE OF MAIL LYING IN THE DRAWER, WHATEVER KIND IT IS.
 *
 * BRIEF §13 is specific about what the archive holds and it is not only
 * letters: "a read letter back in its envelope, a bouquet pressed flat, a tape
 * or disc returned to its sleeve". So the drawer had to stop assuming.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS DOES AND DOES NOT TOUCH.
 *
 * A LETTER IS HANDED STRAIGHT TO ArchivedEnvelope, UNCHANGED. That component is
 * finished, tuned, and the third consumer of src/data/envelope.ts on terms that
 * note sets out at length — it draws the same seeded folds and the same broken
 * seal she watched give way. Nothing about it is altered here, not one value,
 * and a letter in the drawer is byte-for-byte the object it was before this
 * session. This file only catches the three kinds that used to fall through it.
 *
 * The other three are drawn by MailObject, which is the same component and the
 * same stylesheet that drew them in the pigeonhole and in her hand. They arrive
 * back in their wrapping — the paper is folded round them again — because that
 * is what "returned to its sleeve" means and because an archive of naked
 * cassettes would be a shelf rather than a drawer of mail.
 *
 * ---------------------------------------------------------------------------
 * THE POSTMARK IS NOT SHARED WITH ArchivedEnvelope'S, AND THAT IS DELIBERATE.
 *
 * They are two strikes of the same kind of mark rather than one mark used
 * twice, and the reason is arithmetic rather than taste: the envelope's is
 * sized off `--arc-w * --env-width`, the width of an envelope in the drawer,
 * and none of these three is that width — a cassette is a good deal smaller and
 * a bouquet is not the same shape at all. Sharing the element would have meant
 * threading a size in from outside it, which is a parameter that has to be got
 * right at four call sites instead of a mark that measures its own object.
 *
 * It also happens to be true. A cancellation is struck by hand, on whatever is
 * under it, and two of them are never identical.
 */

interface ArchivedItemProps {
  entry: WallEntry;
  /** The day she opened it, "YYYY-MM-DD". Struck across it as a postmark. */
  openedOn: string;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/**
 * "2026-08-07" → { day: "7", month: "AUG", year: "2026" }.
 *
 * Split rather than parsed through Date, for the reason set out in
 * ArchivedEnvelope.tsx: `new Date("2026-08-07")` is read as UTC midnight and
 * displayed in her timezone, which west of Greenwich silently prints the day
 * before — an item postmarked one day earlier than the evening she opened it.
 */
function postmarkDate(on: string): { day: string; month: string; year: string } | null {
  const parts = on.split('-');
  if (parts.length !== 3) return null;

  const month = MONTHS[Number(parts[1]) - 1];
  if (month === undefined) return null;

  return { day: String(Number(parts[2])), month, year: parts[0] };
}

export default function ArchivedItem({ entry, openedOn }: ArchivedItemProps) {
  const type = itemTypeOf(entry);

  if (type === 'letter') return <ArchivedEnvelope seed={entry.seed} openedOn={openedOn} />;

  const date = postmarkDate(openedOn);

  return (
    <span className={`${styles.filed} ${styles[type]}`}>
      <span className={styles.object}>
        {/*
          Back in its wrapping, and without `detail`: the drawer is at wall
          scale rather than hand scale, so the fibre and the writing would be
          texture rather than legible. `title` is deliberately not passed —
          what is written on a cassette is inside the payload, which is not
          decrypted while the drawer is merely open, and a label that filled
          itself in when she pulled a drawer out would be the contents of a
          protected item arriving without its word.
        */}
        <MailObject entry={entry} />

        {/* A year in a drawer. The one thing the archive adds that is not
            inherited from the object itself — see BRIEF §13's "slightly worn". */}
        <span className={styles.wear} />
      </span>

      {/*
        THE POSTMARK.

        BRIEF §13 asks for two things on an archived item — the date it was
        opened, and a faded postal stamp. This is both of them, because on real
        mail they are one object: a postmark IS a date, struck in ink, and
        printing the date again as a caption underneath would be a label on a
        museum case rather than a mark on a piece of post.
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
