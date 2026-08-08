# The Post Office

A tiny old post office on the web, filled with pigeonholes.

`docs/BRIEF.md` is the source of truth for this project. Read it before
changing anything.

The brief is **not committed** — it is gitignored and lives only on the
author's machine. It is the one document that explains the whole thing in one
place, and this repository is somewhere she may read. Keep a backup of it
outside this folder, alongside the other two private files listed under
"Layout".

## Running it locally

You need [Node.js](https://nodejs.org) installed. Then, from this folder:

```sh
npm install     # only needed once, or after pulling new changes
npm run dev     # starts the local server
```

That prints a `http://localhost:5173/` address. Open it in a browser. The
page reloads by itself every time a file is saved — there is no build step
while developing.

Press `Ctrl+C` in the terminal to stop the server.

## The other commands

```sh
npm run publish   # encrypts the mail and rebuilds what the site reads
npm run build     # type-checks, then bundles the site into dist/
npm run preview   # serves the built dist/ folder, to check it before deploying
npm run lint      # checks the code for mistakes
```

`npm run publish` is the one to remember. Run it after adding or editing a
piece of mail — see "Adding or editing mail" below. It does two things in
order:

1. `tools/seal.mjs` encrypts every item into `public/sealed/`, one file per
   item.
2. `tools/build-wall.mjs` writes `public/wall.json` (what she sees on the
   wall) and `public/keys.json` (the keys that open it).

Then commit and push.

Both servers serve under `/Post-Office/` — `npm run dev` at
`http://localhost:5173/Post-Office/` and `npm run preview` at
`http://localhost:4173/Post-Office/`. Neither one validates that path.

That is the thing to understand about `base` in `vite.config.ts`: there is no
wrong value locally. Set it to `/banana/` and both servers will happily serve
the entire site from `/banana/`. It is only wrong relative to the repository's
name on GitHub, capitals included — and that mismatch has **no local symptom
at all**. In production it is a blank white page with a 404 on one script tag
and no error anywhere.

The check that actually catches it is in `tools/verify-dist.mjs`, which
asserts the string against the built `index.html`. If you ever rename the
repository, change it in `vite.config.ts` and in that check.

## Layout

```
docs/BRIEF.md                 the brief. PRIVATE, never committed
content/manifest.source.json  the real manifest. PRIVATE, never committed
content/letters/*.md          the real letters. PRIVATE, never committed
tools/seal.mjs                encrypts the mail into public/sealed/
tools/build-wall.mjs          writes wall.json and keys.json
tools/preflight.mjs           checks the manifest before building
tools/verify-dist.mjs         checks the built site before you deploy it
src/styles/tokens.css         every colour, size, shadow and timing
src/components/               the room, built from CSS Modules
src/assets/                   generated wood and plaster grain textures
vite.config.ts                `base` must match the repository name exactly
```

`public/wall.json` and `public/keys.json` are **generated, not committed**.
They appear locally whenever you run `npm run publish`. Keeping them out of
git is what stops a decryption key from entering the history, where it would
stay readable forever no matter what a later commit did to the file.

`public/sealed/` **is** committed. It is the encrypted mail itself.

## Adding or editing mail

The letters are really encrypted, so writing one is not just saving a file.
Four steps:

1. Write the body in `content/letters/<id>.md`, where `<id>` matches the `id`
   in the manifest. `<!-- page -->` on a line of its own forces a page turn.
2. Add or edit the entry in `content/manifest.source.json`. Set `id`, `slot`,
   `envelope`, `paper`, `handwriting`, `pages`, and `label` if the envelope
   has a line written on it. Add `"category": "heart"` for a Heart Letter.
   **Leave out `blob`, `seed` and `key`** — the seal script fills those in.
3. Run `npm run publish`.
4. Commit and push.

**Only what changed gets re-encrypted.** `tools/seal.mjs` decrypts each blob
already on disk and compares it to what it would write; if they match, it
leaves the file alone. So editing one letter produces a one-file diff, and a
key stays valid until its letter's text actually changes.

This used to be the opposite — all 120 blobs were re-encrypted on every run,
so that `git log` could not reveal which files ever changed and therefore
which of them were real letters. That mattered when most of the folder was
decoys. It does not matter now: the count is not a secret (BRIEF §8) and there
are no decoys left to hide among.

Three files are never committed and never leave your machine:
`content/manifest.source.json` (the keys), `content/letters/` (the words), and
`docs/BRIEF.md` (the explanation). **Back all three up somewhere outside this
folder** — they are not in git, so there is no second copy, and without the
first two no letter can ever be re-sealed.

## Deploying

**There is currently no automated deploy.** The GitHub Action that used to
build and publish the site nightly has been removed along with the date locks
it existed to serve, and nothing has replaced it yet. `dist/` has to be got
onto GitHub Pages by hand, or by a deploy workflow somebody still has to
write.

That is a real gap, not an oversight to work around quietly. Publishing new
content is meant to be a manual commit and redeploy (BRIEF §15), but "manual"
still needs a route to the live site.

Before deploying, run both gates locally — they are the same two the Action
used to run:

```sh
npm run preflight     # after any manifest change
npm run build:wall && npm run build && npm run verify:dist
```

`tools/preflight.mjs` runs before the build. An empty or malformed manifest, a
missing blob, a key that does not decrypt its blob — all fail loudly rather
than producing a site that looks right and opens nothing.

`tools/verify-dist.mjs` runs after the build, against the exact bytes about to
go live. It re-checks which fields reached `wall.json`, confirms every item
has a key, confirms the deployed blobs are byte-identical to the repo's, and
searches every file in `dist/` for letter text in the clear.

**Keep the repository private.** GitHub Pages can serve a public site from a
private repository on a paid plan. On the free plan a Pages site requires the
repository to be public, which puts the long comments in `tools/` — which
explain the whole mechanism, deliberately — where she can read them.

Note what the encryption does and does not do now. Every item ships encrypted,
but `keys.json` ships with the site and holds every key, so anyone who can
load the site can read everything on it. That is by design and it is stated in
BRIEF §8.2: the shipped key stops the contents being readable by someone
browsing the *repository*, and claims nothing more. Real per-item protection
is the password model in §8.1, which is not built yet.

## Build progress

The date-locked design has been removed. Letters no longer unlock on a
schedule, there is no nightly Action, no `MANIFEST_SOURCE` secret, no decoys,
no Time or Surprise categories, and no seven-day cooldown on Heart Letters.
BRIEF §0 is the argument for why; the comments in `tools/` say what each
removal cost.

What that leaves, and what is still owed:

- `public/wall.json` publishes `blob`, `slot`, `seed`, plus `label` wherever
  an envelope has a line written on it and `heart` for a Heart Letter. Labels
  used to be Heart-only, because a label was the one field that could have
  told a Time Letter from a Surprise Letter. Both categories are gone, so the
  situation line is back on every envelope that has one.
- `public/keys.json` still publishes one key per item. It should not exist
  under the new model — see BRIEF §8.1 and §8.2 — and is waiting on the
  session that builds password-derived keys and the single shipped key.
  Deleting it before then would leave a wall nothing can open.
- The stamp-wheel, the brass clasp, the four item types, the machine for tapes
  and discs, and the in-transit cards are all still to build. See §18 of the
  brief for the phase list.
