import styles from './DateStamp.module.css';

/**
 * THE DATER — the little brass-framed date stamp on the counter.
 *
 * Three rubber bands in a brass window: day, month, year. Every post office
 * counter has one, and it is always set to a date, because a date stamp that is
 * not set to anything is broken.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT USED TO BE FOR, AND WHAT IT IS NOW.
 *
 * It was built to answer one question. BRIEF §5.2 put a seven-day wait between
 * Heart Letters, and a wait she cannot see the end of does not read as a wait —
 * it reads as a site that has stopped working. She taps an envelope, it
 * refuses, she taps another, it refuses, and the honest conclusion from inside
 * the room is that something is wrong. So the counter answered "when", the only
 * way a post office honestly can: with the date it was set to.
 *
 * The cooldown is gone (BRIEF §5.1). Nothing refuses to open on account of the
 * day any more, so there is no longer a "when" for this object to answer, and
 * it has been left set to today.
 *
 * That is a demotion and it is worth being straight about it: the dater is now
 * set dressing. It was kept rather than removed because a counter without one
 * is a counter with something missing — BRIEF §4 asks for brass hardware and
 * physical objects, and this is one — but it no longer carries information, and
 * nothing should be built on top of it as though it did.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT IS DELIBERATELY NOT.
 *
 * Not a countdown. Not "6 days remaining". Not a progress ring, not a timer,
 * and nothing on it moves or ticks.
 *
 * Those were all rejected for the same reason, and it is the reason the whole
 * project exists: a countdown makes the waiting into the content. A number that
 * decrements is a thing to check, and something to check every day is a habit,
 * and the habit it builds is watching a clock rather than thinking about the
 * person who wrote the letters. The success metric in BRIEF §2 is that a year
 * from now she still wonders whether something new is waiting — wondering is
 * the point, and a countdown is the precise opposite of wondering, because it
 * replaces a question with a number.
 *
 * It also never counts anything. This object is a date, not a tally.
 *
 * ---------------------------------------------------------------------------
 * NOTHING TICKS.
 *
 * The date is worked out once, when the room is built, and then it sits there.
 * There is no interval and nothing re-reads the clock. If she leaves the tab
 * open across midnight the stamp is a day stale until she reloads, and that is
 * correct behaviour for a rubber stamp — the date on a real one is whatever the
 * last person to touch it set it to.
 */

const MONTHS = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

/**
 * A date split into the three bands of a post office dater. The day keeps its
 * leading zero, because the wheel on a real one is two characters wide whether
 * or not it needs to be.
 *
 * This and `spokenDate` lived in heartCooldown.ts until the cooldown was
 * removed. They are the only part of that file that was ever about the stamp
 * rather than about the seven-day rule, so they moved here with it.
 */
function stampBands(date: string): { day: string; month: string; year: string } {
  const [year, month, day] = date.split('-');
  return { day, month: MONTHS[Number(month) - 1] ?? '???', year };
}

/** The same date said out loud, for the screen reader. "14 August 2026". */
function spokenDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

interface DateStampProps {
  /** Today, in her timezone, as "YYYY-MM-DD". Read once by the room. */
  today: string;
}

export default function DateStamp({ today }: DateStampProps) {
  const bands = stampBands(today);

  return (
    <div
      className={styles.dater}
      /*
       * Read as one object with a date on it, not as three loose numbers. No
       * count, no duration, and no explanation of what it means — the same
       * information a sighted visitor gets from looking at the counter.
       */
      role="img"
      aria-label={`Counter date stamp, set to ${spokenDate(today)}`}
    >
      <span className={styles.window} aria-hidden="true">
        <span className={styles.band}>{bands.day}</span>
        <span className={styles.band}>{bands.month}</span>
        <span className={styles.band}>{bands.year}</span>
      </span>

      {/* The knurled brass wheels at each end that the bands turn on. */}
      <span className={`${styles.wheel} ${styles.wheelLeft}`} aria-hidden="true" />
      <span className={`${styles.wheel} ${styles.wheelRight}`} aria-hidden="true" />
    </div>
  );
}
