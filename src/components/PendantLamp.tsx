import styles from './PendantLamp.module.css';

/**
 * The tungsten pendant hanging over the counter. Purely scenery — it is the
 * light source the whole room is lit by, so it lives above everything else.
 */
export default function PendantLamp() {
  return (
    <div className={styles.lamp} aria-hidden="true">
      <span className={styles.cord} />
      <span className={styles.collar} />
      <span className={styles.shade} />
      <span className={styles.bulb} />
    </div>
  );
}
