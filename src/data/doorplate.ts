/**
 * WHAT IS ENGRAVED ON THE BRASS PLATE BESIDE THE DOOR.
 *
 * ---------------------------------------------------------------------------
 * THESE WORDS ARE PUBLIC. EVERY OTHER WORD IN THIS PROJECT IS NOT.
 *
 * That is the one thing to know before editing this file, and it is worth
 * being blunt about. The letters live in content/letters/, which is gitignored
 * and encrypted before anything is committed — nobody reading this repository
 * can see a syllable of them. This file is different: it is TypeScript, it is
 * compiled into the bundle, and it is committed to a public repository in the
 * clear. Anyone who opens the repo, or the built JavaScript, can read it.
 *
 * It is here rather than sealed with everything else because of WHEN it has to
 * appear. A sealed payload has to be fetched and decrypted, and decryption
 * needs WebCrypto, which the browser only provides over https or on localhost.
 * The plate is the first thing on the screen, before anything has loaded and
 * before anything has been asked of the network — so it has to be words that
 * are simply there.
 *
 * Keep it to what a brass plate would actually carry. A dedication is a public
 * thing by nature; it is screwed to the outside of a building, at the height of
 * a stranger's eye. Anything that would only make sense to the two of you
 * belongs inside, in a letter.
 *
 * ---------------------------------------------------------------------------
 * WRITE YOUR WORDS BELOW. Nothing else in this file needs touching.
 *
 * Keep the lines short — the plate is about 120px wide on a phone and the
 * inscription is engraved rather than printed, so it does not reflow gracefully
 * past four or five words a line. `footing` may be left as an empty string, and
 * the plate simply loses its bottom line.
 */
/*
 * Typed as plain strings rather than left to infer.
 *
 * Without this, TypeScript reads the three values below as their own literal
 * types — the type of `footing` would be the exact words currently written in
 * it — and the component's check for an empty footing becomes a comparison
 * between two strings the compiler can already see are different, which it
 * rejects. Saying "these are strings" is what keeps this file editable by
 * someone who is here to write words rather than to satisfy a type.
 */
export interface Doorplate {
  house: string;
  dedication: string;
  footing: string;
}

export const DOORPLATE: Doorplate = {
  /** The house, in engraved capitals. Two or three words. */
  house: 'The Post Office',
  /** The dedication, set a step larger. This is the line she will read. */
  dedication: 'Built for Bebu',
  /** A date, a maker's mark, or nothing at all. Set to '' to leave it off. */
  footing: 'Est. MMXXVI',
};
