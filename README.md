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
npm run publish       # encrypts the mail and rebuilds what the site reads
npm run preflight     # proves every item still opens, before you ship it
npm run placeholders  # writes the three fake assets into content/assets/
npm run build         # type-checks, then bundles the site into dist/
npm run preview       # serves the built dist/ folder, to check before deploying
npm run lint          # checks the code for mistakes
```

`npm run publish` is the one to remember. Run it after adding or editing a
piece of mail — see "Adding or editing mail" below. It does two things in
order:

1. `tools/seal.mjs` encrypts every item into `public/sealed/`, one file per
   item.
2. `tools/build-wall.mjs` writes `public/wall.json` — what she sees on the
   wall.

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

## Two kinds of lock

There are exactly two ways an item on the wall is encrypted, and knowing which
is which is most of understanding this project.

**Items with no password** are encrypted under **the site key** — one key,
shared by all of them, living in `content/site.key`. The key is baked into the
JavaScript at build time, so the deployed site hands it to anybody who loads
the page. That is not a flaw; it is the only way the site can render anything
at all.

> **This is not protection against her, and nothing more should be claimed
> for it.** Its one job is that the encrypted files committed to this public
> repository are meaningless to somebody reading the repository — which works
> only because `content/site.key` is **not** in the repository.

**Items with a password** are encrypted under a key derived from that password
and a random salt. The key is never written down: not here, not in the bundle,
not in the manifest, not on any disk. It does not exist until she types the
word, and it stops existing when she closes the tab.

> **There is no recovery.** If you forget which word you used for an item, that
> item is gone — for you exactly as completely as for anyone else. The password
> list is the manifest, the manifest is not backed up by anything but you, and
> nothing anywhere can reconstruct a key from a blob. See "Posting a new item".

Passwords are **effectively case-insensitive**. Before the key is derived, what
she types is trimmed of surrounding spaces and lowercased, so `Sunflower`,
`sunflower` and `  SUNFLOWER ` all open the same envelope. Her phone will
capitalise the first letter of the field whether she wants it to or not, and a
hint that only works with the right capital letter would be a trap rather than
a puzzle. Write the password in the manifest in lowercase; it makes no
difference, and it is one less thing to wonder about later.

## The site key

`content/site.key` is one line of base64. It is created for you the first time
you run `npm run seal`, and after that it is never regenerated.

- **Back it up**, with the manifest and the letters. Every unprotected item on
  the wall is encrypted under it. Lose it and you lose all of them.
- **Never commit it.** It is gitignored, and that is load-bearing rather than
  tidy — `public/sealed/` *is* committed, so a committed key would sit right
  next to the files it opens.
- **GitHub Actions needs a copy.** The deploy workflow builds the site, so it
  needs the key to bake in. Set it once:
  repository → **Settings** → **Secrets and variables** → **Actions** →
  **New repository secret**. Name: `POST_OFFICE_SITE_KEY`. Value: the single
  line from your `content/site.key`. Until you do this, every deploy fails at
  the build step with a message saying so.

## Layout

```
docs/BRIEF.md                 the brief. PRIVATE, never committed
content/manifest.source.json  the real manifest, and every PASSWORD. PRIVATE
content/letters/*.md          the real letters. PRIVATE, never committed
content/site.key              the one key for unprotected mail. PRIVATE
tools/keys.mjs                the two key paths, shared by the scripts below
tools/seal.mjs                encrypts the mail into public/sealed/
tools/build-wall.mjs          writes wall.json
tools/preflight.mjs           checks the manifest before building
tools/verify-dist.mjs         checks the built site before you deploy it
.github/workflows/deploy.yml  builds and deploys on push to main, or by hand
src/data/password.ts          derives a key from a word, in her browser
src/data/siteKey.ts           the site key, as baked into the bundle
src/styles/tokens.css         every colour, size, shadow and timing
src/components/               the room, built from CSS Modules
vite.config.ts                `base` must match the repository name exactly
```

`public/wall.json` is generated by `npm run publish` **and committed**. It
carries no secret under BRIEF §8: slots, blob names, style seeds, situation
labels, which envelopes have a clasp, and the hints written beside those
clasps. All of those are things she is meant to see — several are things she is
meant to *read with the reading glass* before she has any password at all.

`public/sealed/` **is** committed. It is the encrypted mail itself.

`public/keys.json` **no longer exists.** It was the old per-item key map, and
it was replaced by the two locks above. `tools/build-wall.mjs` deletes any
stale copy it finds.

## Posting a new item

The full sequence, start to finish — writing the file to seeing it live.
Six steps. This is the one to bookmark: it's short on purpose, for the
version of you doing this again in six weeks having forgotten all of it.

1. Write the body in `content/letters/<id>.md`, where `<id>` matches the `id`
   you're about to give it in the manifest. `<!-- page -->` on a line of its
   own forces a page turn.
2. Add or edit the entry in `content/manifest.source.json`. Set `id`, `slot`,
   `envelope`, `paper`, `handwriting`, `pages`, and `label` if the envelope
   has a line written on it. Add `"category": "heart"` for a Heart Letter.
   **Leave out `blob` and `seed`** — the seal script fills those in.

   For anything that is not a letter, add `"itemType"` — one of `bouquet`,
   `tape` or `disc`. Absent means `letter`, which is why none of the existing
   entries has one. Two extra rules, both enforced by the scripts:

   - a `tape` or a `disc` needs a **`title`**: what is written on its label by
     hand. It is the only writing on the object, so it is required.
   - a `bouquet`, `tape` or `disc` has no `pages`. Its body file is optional,
     and for a bouquet a one-line body becomes the florist's card among the
     stems.
3. **If you want a password on it**, add three more fields — all three, or
   none of them; the scripts refuse anything in between:

   ```json
   "protected": true,
   "password": "abcdef",
   "hint": "not a real hint, and not a real password"
   ```

   **Both values above are invented and must stay invented.** This file is
   committed. Copying a real password into an example here would publish it —
   and the sweeps in step 5 won't save you, because they read `public/` and
   `dist/`, not the README. The same rule applies to BRIEF §16.

   `password` is a short single word, five or six letters, lowercase (see
   "Two kinds of lock" — capitals make no difference, so don't use them).
   `hint` is published and she can read it with the reading glass any time;
   `password` is never published anywhere, ever, and the build fails if it
   turns up in `public/` or `dist/`.
4. Run `npm run publish`. It re-encrypts what changed and rewrites
   `public/wall.json`.
5. Run `npm run preflight`. It should print `[preflight] N envelope(s) will
   be on the wall` with no errors above it. If it complains, stop and fix
   that first — nothing later in the chain explains a problem as clearly as
   this does. For a protected item it also proves two things you cannot check
   by looking: that the password actually opens the blob, and that the site
   key **doesn't**.
6. **Write the password down in your offline backup, next to the manifest.**
   Do it now, in the same sitting, not later. There is no way to recover it
   and no way to detect that you've lost it until you try to give it to her.
7. `git add -A`, commit, `git push`. Pushing to `main` builds and deploys
   automatically — no extra step.
8. Open the repository's **Actions** tab and watch the run. Green check in a
   minute or two means it's live; reload the site to see it. Red means it
   didn't deploy — read the failed step's log, most often `verify:dist`
   telling you exactly what it refused to ship.

### Turning an in-transit card into a real item

Twelve pigeonholes hold a postal docket saying something is on its way, and
nothing else (BRIEF §7). Each one is a promise, and the whole point is that it
gets kept — so converting one is deliberately the smallest edit in the project.

The entry looks like this, and by design it cannot say anything more:

```json
{ "itemType": "in-transit", "slot": 64 }
```

To keep the promise, **replace it in place**. Change `itemType` to what it
turned out to be, add the id and the rest of the fields as in step 2 above,
write the body into `content/letters/`, and run `npm run publish`. The seal
script mints the blob, keeps the seed the card already had, and the pigeonhole
she has walked past for four months quietly has something in it.

Nothing else in the manifest moves. The promise is kept in the same slot it was
made in — which is what she will notice, if she notices anything.

Every run of `npm run seal` prints how many dockets are left. That is not
decoration either.

### Attaching a photo, a voice note or a video

Drop the file into `content/assets/` and name it in the entry:

```json
"assets": [
  { "kind": "audio", "file": "march-voice-note.m4a" }
]
```

`kind` is `audio`, `video` or `image`. The file is read at seal time, checked
against a size ceiling, and base64'd **inside** the encrypted payload — nothing
is ever served from a path, because an image at a guessable URL is an unlocked
letter (BRIEF §9). There is no hosted-URL option and there is not going to be
one.

**The ceilings, and what to do when you hit one.** These are about memory
rather than disk: her phone holds the padded plaintext, then the JSON, then the
base64 inside it, then the decoded bytes, then the Blob. Over the ceiling the
build fails and prints the command below.

| kind | ceiling | what it is |
|---|---|---|
| audio | 5MB | about 7 minutes of AAC at 96kbps |
| video | 15MB | 60–90 seconds at a sensible phone bitrate |
| image | 3MB | a full-resolution photograph, generously |

```sh
# audio → AAC in an .m4a, mono, 96kbps
ffmpeg -i IN -c:a aac -b:a 96k -ac 1 OUT.m4a

# video → H.264 + AAC in an .mp4, scaled to 720 on the long edge
ffmpeg -i IN -vf "scale=-2:720" -c:v libx264 -profile:v high -crf 26 \
  -c:a aac -b:a 96k -movflags +faststart OUT.mp4

# image → JPEG, 1600px wide
ffmpeg -i IN -vf "scale=1600:-2" -q:v 4 OUT.jpg
```

If a video is still over 15MB after that, raise `-crf` (26 → 30 is a good next
try; higher is smaller and softer) or drop `scale=-2:720` to `scale=-2:540`
before you consider cutting it shorter.

**Formats.** Safari on an iPhone is the only browser that matters, and it fails
*silently* — an unsupported file does not error, it simply never plays, which
on a site with no error text anywhere is indistinguishable from a tape that
won't open. So `seal.mjs` refuses anything off this list by name:

- **audio** — `.m4a` (use this), `.mp3`, `.aac`, `.wav`
- **video** — `.mp4` (use this), `.m4v`, `.mov`
- **image** — `.jpg` (photos), `.png` (line art), `.webp`, `.gif`

Refused on purpose: `.ogg`/`.opus` (never worked on iOS), `.webm`
(unreliable), `.avi`/`.mkv` (not opened at all), `.flac` (lossless — blows the
audio ceiling in half a minute), `.heic` (Safari only).

### Placeholders, and finding them again later

`npm run placeholders` writes three obviously-fake files into
`content/assets/` — a two-beep `.m4a`, a two-second test-card `.mp4`, and a
checkerboard `.png`. They are real AAC, real H.264 and a real PNG, made with
tools macOS already has (`afconvert` and Swift/AVFoundation), so they exercise
the pipeline exactly as a real file would. No ffmpeg needed for these.

Mark each one in the manifest:

```json
"assets": [
  { "kind": "video", "file": "placeholder-disc.mp4", "placeholder": true }
]
```

**To swap in the real thing:** put the real file in `content/assets/`, point
`file` at it, delete the `"placeholder": true`, and run `npm run publish`.

You will not have to remember which ones are still fake. `npm run seal` ends
every run by listing them by slot number, and `npm run preflight` warns about
the count — the same way the in-transit dockets are counted out loud, and for
the same reason (BRIEF §2).

### Where the password list lives, and what happens if you lose it

**It lives in `content/manifest.source.json`, and nowhere else.**

Not in a second file, not in the site, not in this repository, not in a
password manager the site knows about, not in any backup that happens
automatically. The manifest is gitignored, so there is exactly one copy of it
in existence — the one on your machine — plus whatever copies you make
yourself.

That is the design and not an oversight. BRIEF §8.1: the decryption key is
derived from the password, so it is never stored anywhere, and an item without
its password genuinely cannot be opened by anyone, **including you**.

So:

- **Back up `content/manifest.source.json` every time you set a password.**
  Along with `content/letters/` and `content/site.key`. Somewhere off this
  machine.
- **Losing a password destroys that letter.** Not "locks you out of" —
  destroys. The blob is AES-256 and there is no reset, no recovery, no
  override, and nothing in `tools/` that can help. Rewriting the letter and
  re-sealing it is the only option, and only if you still have the words.
- **Losing `content/site.key` destroys every unprotected letter**, the same
  way and for the same reason.
- Changing a password is safe and cheap: edit the manifest, run
  `npm run publish`. That item re-seals under the new word, gets a fresh salt,
  and the old word stops working. Nothing else on the wall is touched.

**Only what changed gets re-encrypted.** `tools/seal.mjs` decrypts each blob
already on disk and compares it to what it would write; if they match, it
leaves the file alone. So editing one letter produces a one-file diff, and a
key stays valid until its letter's text actually changes.

This used to be the opposite — all 120 blobs were re-encrypted on every run,
so that `git log` could not reveal which files ever changed and therefore
which of them were real letters. That mattered when most of the folder was
decoys. It does not matter now: the count is not a secret (BRIEF §8) and there
are no decoys left to hide among.

Four files are never committed and never leave your machine:
`content/manifest.source.json` (the passwords), `content/letters/` (the words),
`content/site.key` (the key for everything unprotected), and `docs/BRIEF.md`
(the explanation). **Back all four up somewhere outside this folder** — they
are not in git, so there is no second copy, and without the first three no
letter can ever be re-sealed or re-opened.

## Deploying

**Automated, as of `.github/workflows/deploy.yml`.** Pushing to `main` builds
the site and deploys `dist/` to GitHub Pages. You can also trigger a deploy
by hand from the repository's **Actions** tab → "Deploy to GitHub Pages" →
**Run workflow**, with no push required.

It is deliberately small: no schedule (nothing in this project unlocks over
time any more, so a nightly rebuild would only ever redeploy identical output)
and exactly one secret, `POST_OFFICE_SITE_KEY` — see "The site key" above for
what it is and how to set it. **The passwords never go near CI.** They are the
keys that actually protect something, and no build job needs them.

The workflow's gate is `npm run verify:dist`, run against the real build
output. If it fails, the job stops there — nothing is uploaded and nothing
deploys. Because the private manifest isn't on the runner, this gate runs in
its CI mode. It still:

- opens every unprotected blob with the site key, so a broken build can't ship
- confirms every **clasped** blob **refuses** the site key — the check that a
  password-protected letter isn't secretly readable by any visitor
- searches every file in `dist/` for letter text in the clear
- checks the base path and that `dist/sealed/` matches the repo byte for byte

What it can't do there is open the clasped blobs or sweep for passwords;
neither is possible without the manifest, and the manifest is never coming.
It also can't catch the manifest itself having silently drifted, because only
your machine can compare against the manifest.

That's why it's still worth running the stronger, local version of both
gates before you push, especially after touching the manifest by hand:

```sh
npm run preflight     # after any manifest change
npm run build:wall && npm run build && npm run verify:dist
```

`tools/preflight.mjs` runs before the build. An empty or malformed manifest, a
missing blob, a key that does not decrypt its blob — all fail loudly rather
than producing a site that looks right and opens nothing. It only runs
locally; it needs the private manifest and there's no version of it that can
run in CI.

`tools/verify-dist.mjs` runs after the build, against the exact bytes about to
go live. It re-checks which fields reached `wall.json`, proves each blob opens
with the key that should open it and not with the one that shouldn't, confirms
the deployed blobs are byte-identical to the repo's, and searches every file in
`dist/` for letter text or a password in the clear. Which mode it ran in is
printed as the first line of its output, so you can always tell what a given
run actually checked.

**The repository is public**, and the password model is the session where that
was worth re-asking. It still holds. What's committed is:

- `wall.json` — no secret under BRIEF §8. Slots, blob names, style seeds,
  labels, which envelopes are clasped, and the hints. She's meant to see all of
  it; the hints she's meant to *read*.
- `public/sealed/` — encrypted, and now meaningless to a repository reader in a
  way it genuinely wasn't before. The site key that opens the unprotected ones
  is no longer in the repo, and the protected ones can't be opened by anybody
  without the word.

Four files stay off GitHub entirely, public repo or not:
`content/manifest.source.json`, `content/letters/`, `content/site.key` and
`docs/BRIEF.md`.

Note honestly what each lock does. **Anyone who loads the live site can read
every unprotected letter** — the site key is in the bundle it just served them,
and there is no arrangement of a static site where that isn't true. That is
BRIEF §8.2 exactly, and nothing more should be claimed for it. The letters that
are actually protected are the ones with a password, and those are protected
from everyone, including you.

### Setting up failure e-mails

There's no mail-sending step in the workflow — that would need an SMTP
secret, which defeats the point of a secret-free workflow. Instead, GitHub
already e-mails you when a workflow you can access fails, if that's turned
on:

1. Go to <https://github.com/settings/notifications> (you must be signed
   in).
2. Find **Actions** in the list of notification sources.
3. Make sure **Email** is checked for it. "Only notify for failed
   workflows" is the option you want — you don't need an e-mail for every
   successful deploy.

**To confirm it actually works, without breaking anything for real:**

1. Go to the repository on GitHub → **Actions** tab → "Deploy to GitHub
   Pages" in the left sidebar.
2. Click **Run workflow** (top right). A form appears.
3. Tick **fail_on_purpose**, then click the green **Run workflow** button.
4. Wait for the run to go red. Check your e-mail — you should get a
   "workflow run failed" notification within a few minutes.
5. That step (`Deliberate failure (manual re-test only)`) never runs on an
   ordinary push — only when you tick that box by hand — so re-testing this
   later never risks a real deploy.

## Build progress

The date-locked design has been removed. Letters no longer unlock on a
schedule, there is no nightly Action, no `MANIFEST_SOURCE` secret, no decoys,
no Time or Surprise categories, and no seven-day cooldown on Heart Letters.
BRIEF §0 is the argument for why; the comments in `tools/` say what each
removal cost.

What that leaves, and what is still owed:

- `public/wall.json` publishes `blob`, `slot`, `seed`, plus `label` wherever
  an envelope has a line written on it, `heart` for a Heart Letter, and
  `protected` + `hint` for anything with a clasp on it.
- `public/keys.json` is **gone**. The two key paths of BRIEF §8.1 and §8.2
  replaced it: the site key for unprotected mail, and a password-derived key
  for protected mail. Neither is a published file. That gap is closed.
- Deploying is automated — see "Deploying" below. That gap is closed too.
- The **stamp-wheel is not built.** Entering a password is currently a plain
  text box and a button, sitting on the envelope with no styling at all. It
  works, and it is deliberately ugly so that nobody mistakes it for finished.
  BRIEF §8.1 replaces it with a brass device of five or six rotating letter
  wheels that she presses down like cancelling a stamp.
- The **brass clasp is a placeholder** for the same reason — a small brass bar
  on the envelope, visible on the wall and under the reading glass, so
  protected mail is physically distinguishable as §8.1 requires. It's marked
  as placeholder in both `Envelope.module.css` and `OpeningSequence.module.css`
  and is designed alongside the wheel.
- The four item types, the machine for tapes and discs, and the in-transit
  cards are all still to build. See §18 of the brief for the phase list.
