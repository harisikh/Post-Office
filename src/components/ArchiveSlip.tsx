import { useCallback, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

import styles from './ArchiveSlip.module.css';

/**
 * THE SLIP OF PAPER AT THE BACK OF THE DRAWER.
 *
 * BRIEF §16 asks for a quiet way to export and re-import her state, because
 * clearing browser storage wipes everything and there is no backend to restore
 * it from. This is that, and the whole design problem is the word "quiet".
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS NOT A SETTINGS SCREEN.
 *
 * The honest engineering answer to "localStorage is fragile" is a panel with a
 * heading, an Export button, an Import button and a success toast. Every one of
 * those words is from a different universe than the rest of this project, and
 * putting them anywhere she can see would tell her, in one glance, that the
 * post office is a website with a database problem. BRIEF §3: she should not
 * think "I'm opening a website."
 *
 * So it is a slip of paper, folded, lying at the back of the drawer behind her
 * letters. Three consequences follow from taking that literally:
 *
 *   IT IS FOLDED. Nothing is readable until she picks it up. In the ordinary
 *   case — which is every visit for a year — it is a bit of paper in a drawer
 *   and she never touches it.
 *
 *   IT IS LAST. The letters come first. This is behind them, where a spare
 *   key or a receipt would actually be.
 *
 *   IT SAYS ALMOST NOTHING. One handwritten line on the outside. The words
 *   have to carry someone who has never heard of localStorage to "keep this
 *   somewhere" without ever explaining the mechanism.
 *
 * ---------------------------------------------------------------------------
 * THE TEXT IS THE THING, NOT A BUTTON THAT PRODUCES THE THING.
 *
 * Her state is shown as text on the paper, selectable, always. The copy press
 * is a convenience on top of that, not the mechanism — if the Clipboard API is
 * unavailable, blocked, or she has simply denied it, the text is still right
 * there to select by hand and the slip is not broken. A design where the only
 * route to her own data is an API call that can fail is a safety net with a
 * hole in it.
 */

interface ArchiveSlipProps {
  /** Her whole history, as one line of text. */
  slip: string;
  /** Takes a pasted slip back in. False means the text was not a slip. */
  onRestore: (text: string) => boolean;
}

/** What the slip is currently saying back to her, if anything. */
type Note = null | 'copied' | 'restored' | 'unreadable';

const NOTES: Record<Exclude<Note, null>, string> = {
  copied: 'Copied. Keep it somewhere.',
  restored: 'Put back.',
  /*
   * Not "invalid input" and not "parse error". She pasted the wrong thing;
   * the slip simply does not recognise it, which is a sentence a person would
   * say about a piece of paper.
   */
  unreadable: "That isn't one of these.",
};

export default function ArchiveSlip({ slip, onRestore }: ArchiveSlipProps) {
  const [open, setOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const [note, setNote] = useState<Note>(null);
  const textRef = useRef<HTMLParagraphElement>(null);

  const unfold = useCallback(() => {
    setOpen((current) => !current);
    setNote(null);
  }, []);

  const copy = useCallback(() => {
    /*
     * Selecting the text as well as copying it, always, and in that order.
     *
     * If the write succeeds she gets the note. If it throws — insecure origin,
     * permission denied, an older iOS — the selection is already made and the
     * paper is visibly highlighted under her finger, so the fallback is not an
     * error message but the ordinary way you copy something off a page. She
     * does not need to be told which of the two happened.
     */
    const node = textRef.current;
    if (node !== null) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }

    /*
     * Wrapped as well as `.catch`ed. A rejected promise is the documented
     * failure, but some browsers throw synchronously when the API exists and
     * the permission does not — and an exception escaping a click handler in
     * here would take the drawer down with it.
     */
    try {
      void navigator.clipboard
        ?.writeText(slip)
        .then(() => setNote('copied'))
        .catch(() => setNote(null));
    } catch {
      /* The text is selected. That is the fallback, and it already happened. */
    }
  }, [slip]);

  const restore = useCallback(() => {
    const took = onRestore(pasted);
    setNote(took ? 'restored' : 'unreadable');
    if (took) setPasted('');
  }, [onRestore, pasted]);

  return (
    <div className={styles.slip}>
      <button type="button" className={styles.fold} onClick={unfold} aria-expanded={open}>
        {/*
          The only words on the outside. Deliberately not "Backup" or "Export
          your data" — it says what it is for, in her language, and says
          nothing at all about how it works.
        */}
        <span className={styles.hand}>if this is ever lost</span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            className={styles.inner}
            /*
             * Unfolding, not expanding. The paper opens from its fold at the
             * top, so it scales down from that edge and settles — the same
             * gesture the letter makes when it comes out of its envelope,
             * because it is the same material.
             */
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 0.61, 0.36, 1] }}
          >
            <div className={styles.body}>
              <p className={styles.text} ref={textRef}>
                {slip}
              </p>

              <div className={styles.row}>
                <button type="button" className={styles.press} onClick={copy}>
                  take a copy
                </button>

                <span className={styles.rule} aria-hidden="true" />
              </div>

              {/*
                The way back in. One field, no label above it — the placeholder
                is the instruction, and on a slip of paper that is a line
                someone wrote in the space they left for a reply.
              */}
              <textarea
                className={styles.paste}
                value={pasted}
                onChange={(event) => setPasted(event.target.value)}
                placeholder="or paste an older copy here"
                /*
                 * One line. A slip lives in a drawer with a fixed depth, and
                 * every extra row here is a row of the drawer it takes. She is
                 * pasting, not composing — the field scrolls internally if
                 * what she pastes is long, which it will be.
                 */
                rows={1}
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
              />

              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.press}
                  onClick={restore}
                  disabled={pasted.trim() === ''}
                >
                  put it back
                </button>

                {/*
                  The reply, in the same hand as the line on the front. Lives
                  in the layout rather than floating over it: a toast would be
                  the most web-app object in the entire project.
                */}
                <span className={styles.note} role="status">
                  {note === null ? '' : NOTES[note]}
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
