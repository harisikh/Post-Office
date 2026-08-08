import { readFileSync } from 'node:fs';
import path from 'node:path';

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * THE SITE KEY, BAKED IN AT BUILD TIME.
 *
 * BRIEF §8.2: every item without a password is encrypted under one key that
 * ships with the site. This is where "ships with the site" actually happens —
 * the key is substituted into the bundle as a literal string, so it is part of
 * the JavaScript rather than a file the browser fetches.
 *
 * That distinction is the whole design. A published keys.json was a URL anyone
 * could hit and a filename anyone could guess; a constant in the bundle is
 * handed to every visitor too, but it is handed to them BY THE SITE, in the one
 * place it has to exist for anything to render at all.
 *
 * NOTHING MORE SHOULD BE CLAIMED FOR IT. It is not protection against her — she
 * loads the page, so she has the key. Its single job is that the encrypted
 * blobs committed to this repository are noise to somebody reading the
 * repository, which works only because content/site.key is NOT in the
 * repository. It is gitignored, it lives in the offline backup beside the
 * manifest, and CI receives it as a repository secret. See tools/keys.mjs.
 *
 * A build with no key would produce a site where every unclasped envelope
 * silently refuses to open, with no error anywhere — the exact failure this
 * project's tooling exists to make loud. So it throws instead.
 */
function siteKey(): string {
  const fromEnv = process.env.POST_OFFICE_SITE_KEY;
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '') return fromEnv.trim();

  try {
    const fromFile = readFileSync(path.resolve('content/site.key'), 'utf-8').trim();
    if (fromFile !== '') return fromFile;
  } catch {
    /* Falls through to the error below, which says more than ENOENT would. */
  }

  throw new Error(
    'No site key. content/site.key is missing (it is gitignored — restore it from your\n' +
      'offline backup, or run "npm run seal" to mint one on a first-ever setup), or set\n' +
      'POST_OFFICE_SITE_KEY. Every unprotected letter is encrypted under it; without it\n' +
      'this build would produce a wall where nothing opens.',
  );
}

/**
 * GitHub Pages serves a project site from https://<user>.github.io/<repo>/,
 * not from the root of the domain. Without `base`, every built file would be
 * requested from the root and the deployed page would load nothing.
 *
 * >>> This must match the GitHub repository name exactly, INCLUDING ITS
 * >>> CAPITALS, with slashes on both sides. The repository is
 * >>> github.com/harisikh/Post-Office, so this is '/Post-Office/'.
 *
 * The capitals matter and they are the reason this comment is longer than the
 * line it describes. GitHub Pages serves from a case-sensitive path: a request
 * for /post-office/assets/index-abc123.js against a site published at
 * /Post-Office/ is a 404. The failure is nastier than a normal 404 because
 * index.html itself is served by Pages' own routing and loads fine — so the
 * page returns 200, the browser paints white, and the only evidence is a
 * 404 on the script tag in the network panel. No build error, no red text.
 *
 * Everything the app fetches at runtime is built from import.meta.env.BASE_URL
 * — wall.json (src/data/wall.ts) and the sealed blobs (src/data/letterBody.ts)
 * — so all of them follow this one line and there is no second place to
 * remember to change.
 *
 * BOTH `npm run dev` and `npm run preview` serve under this path — dev is not
 * exempt. That is worth stating because it is tempting to believe one of them
 * validates this line. Neither does.
 *
 * Nothing running locally can tell you this value is CORRECT, because there is
 * no wrong value locally: set it to '/banana/' and both servers cheerfully
 * serve the whole site from /banana/. It is only wrong relative to a fact that
 * exists on GitHub — the repository's name, spelled with its capitals. The
 * mismatch has no local symptom at all, and in production it is a white page
 * with a 404 on one script tag and no build error anywhere.
 *
 * So the check that actually holds is the one in tools/verify-dist.mjs, which
 * asserts this exact string against the built index.html and fails the deploy.
 * If the repository is ever renamed, change it in both places.
 */
export default defineConfig({
  base: '/Post-Office/',
  plugins: [react()],
  /*
   * Read by src/data/siteKey.ts and nowhere else. `define` is a literal text
   * substitution performed by the bundler, so JSON.stringify is not optional —
   * without it the key would be spliced in as bare source code rather than as a
   * string, and the build would fail with a syntax error.
   */
  define: {
    __SITE_KEY__: JSON.stringify(siteKey()),
  },
});
