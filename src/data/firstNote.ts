/**
 * THE POSTMASTER'S NOTE — which letter is already lying open on the counter.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS ONE LETTER AND NOT A TUTORIAL.
 *
 * Nothing in this room says what to do, on purpose (BRIEF §4), and the cost of
 * that is real: tapping a pigeonhole and drawing an envelope UPWARD out of it
 * are not gestures anybody has met before. If her first three touches produce
 * nothing she understands, she does not conclude that there is a knack to it.
 * She concludes it is broken, and closes the tab, and it is the twenty-seventh
 * of August.
 *
 * The fix could have been an overlay with arrows on it. It is a letter
 * instead, because a letter is the only thing in this building that is allowed
 * to talk to her — and because a note left on the counter by somebody who has
 * gone out is exactly what a post office would actually have on it.
 *
 * So it is an ORDINARY PIECE OF MAIL in every respect the code can see. It is
 * an entry in the manifest, it is sealed under the site key like every other
 * unprotected item, it stands in a pigeonhole, it is recorded in her history
 * when she reads it, and it files itself into the drawer afterwards and can be
 * taken out again in November. Nothing about it is special-cased except WHEN it
 * opens, which is once, by itself, before she has learned how to open anything.
 *
 * ---------------------------------------------------------------------------
 * WHY IT IS NAMED BY ITS BLOB AND NOT BY A FLAG IN wall.json.
 *
 * The obvious alternative was a published field — `first: true` — set by
 * tools/build-wall.mjs. It was not taken, and the reason is proportion. That
 * route means widening the published shape, the whitelist that guards it in
 * build-wall.mjs, the second whitelist that guards it again in
 * verify-dist.mjs, and the WallEntry type: four changes to the machinery that
 * proves this site is safe to deploy, in exchange for not writing a UUID down
 * once.
 *
 * A blob is minted once by tools/seal.mjs and then never changes — editing the
 * letter re-seals it under the same name — so this constant is as stable as
 * the entry itself. It is also already public, in public/wall.json, so nothing
 * is given away by having it here.
 *
 * IF THE ENTRY IS EVER DELETED, this constant stops matching anything, and the
 * failure is the quiet one rather than the loud one: no note opens, and the
 * room is exactly the room. That is the right way round for something whose
 * whole job is to be there on a first visit.
 */
export const FIRST_NOTE_BLOB = 'e0bdc5b9-c6ef-4180-a4fd-f26322b19085';
