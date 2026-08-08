/**
 * THE SITE KEY (BRIEF §8.2).
 *
 * One AES-256 key, shared by every item that has no password, substituted into
 * this bundle at build time from content/site.key. See the `define` block in
 * vite.config.ts for how it gets here, and tools/keys.mjs for the other half of
 * the story.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS IS FOR, STATED HONESTLY AND NOT ONE WORD MORE.
 *
 * It is NOT protection against her. She loads the page; the page contains this
 * key; therefore she has this key. There is no arrangement of a fully static
 * site in which that is not true, because the site has to be able to hand her
 * the key to render anything at all.
 *
 * Its one real job is that the encrypted blobs committed to a PUBLIC GIT
 * REPOSITORY are noise to somebody browsing that repository. That works for
 * exactly one reason: content/site.key is gitignored, so the repository holds
 * the locked boxes and not the key. Commit the key and this file's only purpose
 * evaporates in a single step.
 *
 * What replaced the old public/keys.json is not "a better lock" — the old file
 * was equally readable by any visitor. It is a smaller surface: one key instead
 * of twelve, in the bundle instead of at a guessable URL, and not in the
 * repository at all.
 *
 * Real per-item protection is the password model in src/data/password.ts. That
 * one keeps a secret from everybody, including me.
 */

/**
 * Substituted by the bundler. Declared in src/vite-env.d.ts.
 *
 * The empty-string guard is not defensive programming for its own sake:
 * vite.config.ts refuses to build without a key, so an empty value here would
 * mean the substitution itself failed — a bundler misconfiguration, not a
 * missing file. If that ever happens the honest outcome is that no unprotected
 * letter opens, which is what an empty key produces anyway. This just makes it
 * a deliberate empty rather than an accident of string replacement.
 */
export const SITE_KEY: string = typeof __SITE_KEY__ === 'string' ? __SITE_KEY__ : '';
