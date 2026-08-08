import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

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
 * — wall.json (src/data/wall.ts), keys.json (src/data/keys.ts) and the sealed
 * blobs (src/data/letterBody.ts) — so all of them follow this one line and
 * there is no second place to remember to change.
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
});
