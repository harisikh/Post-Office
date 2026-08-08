import type { ReactNode } from 'react';

import styles from './Counter.module.css';

/** Where the plank seams fall across the front panel, as percentages. */
const SEAM_POSITIONS = [18, 41, 63, 84];

/**
 * The counter in the foreground.
 *
 * Scenery, with one exception: the archive drawer is built into it. That is a
 * containment decision rather than a convenience. BRIEF §12 asks for a drawer
 * that behaves like an old filing cabinet, and a drawer that is a sibling of
 * the counter rather than a part of it is a panel that happens to be drawn
 * near some wood — it would drift out of alignment the first time the
 * counter's proportions changed, because nothing would be holding the two
 * together. Passing it in as a child means it is positioned against the
 * counter's own box and moves with it.
 *
 * The counter itself remains entirely decorative, and every piece of it is
 * still hidden from assistive technology. What used to be one `aria-hidden` on
 * the root is now three, on the three decorative panels — the root cannot
 * carry it any more, because `aria-hidden` inherits down to children and would
 * take the drawer, and everything in it, out of the accessibility tree with it.
 */
export default function Counter({ children }: { children?: ReactNode }) {
  return (
    <div className={styles.counter}>
      <div className={styles.surface} aria-hidden="true">
        <div className={styles.bell}>
          <span className={styles.bellButton} />
          <span className={styles.bellDome} />
          <span className={styles.bellBase} />
        </div>
      </div>

      <div className={styles.lip} aria-hidden="true" />

      <div className={styles.front} aria-hidden="true">
        {SEAM_POSITIONS.map((left) => (
          <span key={left} className={styles.seam} style={{ left: `${left}%` }} />
        ))}
        <span className={styles.kick} />
      </div>

      {children}
    </div>
  );
}
