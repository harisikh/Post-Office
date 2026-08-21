import type { CSSProperties, ReactNode } from 'react';

import type { ItemType, WallEntry } from '../data/types';
import { itemTypeOf } from '../data/types';
import { BUNCH_BOX, cassetteVars, discVars, docketVars, parcelStyle } from '../data/objects';
import Envelope from './Envelope';
import styles from './MailObject.module.css';

/**
 * THE THREE PIECES OF MAIL THAT ARE NOT LETTERS, AND THE CARD THAT IS NOT MAIL.
 *
 * One file, because they are one decision. Every surface in the project that
 * shows a piece of mail — the pigeonhole, the reading glass, the hand, the
 * archive drawer — calls `MailObject` and is handed whatever is actually in
 * that slot. None of them contains a `switch` on item type, and none of them
 * can therefore disagree with another about what a tape looks like.
 *
 * Everything about how these look comes from src/data/objects.ts, which is to
 * these three what src/data/envelope.ts is to the envelope. Read the note at
 * the top of that file first; it contains the argument for why the four
 * silhouettes are the shapes they are.
 *
 * ---------------------------------------------------------------------------
 * THE WRAPPING IS OPEN AT THE TOP, AND THAT IS THE WHOLE DESIGN.
 *
 * A letter is sealed inside an envelope and there is nothing to see until she
 * opens it. That cannot be true of the other three, because BRIEF §5 needs the
 * wall to hold four visibly different kinds of mail and a phone gives each of
 * them about 47 by 67 pixels of dark box to say so in. Four sealed envelopes
 * are four sealed envelopes.
 *
 * So the other three arrive in a wrap that is open at one edge — a florist's
 * cone, a cassette's paper sleeve, a disc's sleeve with a window in it. That
 * is not a device invented to solve a rendering problem; it is what those three
 * things actually come in, and BRIEF §13 already calls two of them sleeves
 * ("a tape or disc returned to its sleeve"). What it buys is that the CONTENTS
 * ARE PART OF THE SILHOUETTE:
 *
 *   bouquet   flower heads breaking the top edge — the only outline on the wall
 *             that is not a rectangle
 *   tape      the cassette standing proud of its sleeve: a dark slab with two
 *             pale hub windows, above a pale band of paper
 *   disc      the disc seen through the sleeve's round window, catching the
 *             lamp as a hard bright arc
 *
 * And it costs nothing in ceremony. A wrap open at the top still has to be tied
 * shut, so the ceremony of BRIEF §11 survives intact — the tie still unties and
 * the paper still falls open, and only the last beat differs: an object comes
 * free instead of a page. What a wrap does not have is wax, because wax is
 * poured onto a flap and a wrap has none; a band around a sleeve is what
 * actually holds one shut, and it is the same single untying gesture.
 *
 * ---------------------------------------------------------------------------
 * ONE COMPONENT PER OBJECT, AT EVERY SIZE — WHICH IS NOT WHAT THE ENVELOPE DID.
 *
 * The envelope is drawn by two stylesheets, one for the wall and one for the
 * hand, and the note in Envelope.module.css explains why: 120 pigeonholes have
 * to be painted on a phone, and the fibre, the creases and the lit rim on the
 * wax are all sub-pixel out there — they would cost 120 boxes' worth of paint
 * to render nothing.
 *
 * These do it differently, with one stylesheet and a `detail` flag, because the
 * arithmetic is different. There are 120 envelopes-worth of wall but only a
 * handful of bouquets, tapes and discs, and the expensive parts of these
 * objects are their seeded contents rather than their surface texture. Carrying
 * two copies of a cassette's geometry to save paint that is not being spent
 * would be the duplication the envelope's note is warning about, without the
 * reason that justifies it there.
 */

interface MailObjectProps {
  entry: WallEntry;
  /**
   * Turns on everything that is invisible below about a hundred pixels: paper
   * fibre, the creases in a wrap, the writing on a cassette's label, the teeth
   * on a spool hub.
   *
   * The wall and the drawer leave it off. The reading glass and the hand turn
   * it on, because at those sizes its absence is what would read as wrong — a
   * cassette label with no writing on it is a cassette nobody labelled.
   */
  detail?: boolean;
  /**
   * What is written on the object inside — a cassette's label, a disc's spine.
   *
   * It arrives from the DECRYPTED payload, never from wall.json, which is why
   * it is a prop rather than something read off the entry. On the wall it is
   * simply absent: she has not opened it, so there is nothing written on the
   * tape she can see, and the label is blank paper until she has.
   */
  title?: string;
  /**
   * The contents, drawn but not yet free of the wrap. Off only while the object
   * is being pulled out, when the hand renders it separately so it can move.
   */
  contents?: boolean;
  /**
   * She has just tapped something that does not open. Only the in-transit
   * docket has any use for it; every other kind of mail on this wall comes out
   * of its box when she asks. See the refusal note in MailObject.module.css.
   */
  refusing?: boolean;
  /**
   * Stands the mail up the way she would hold it, rather than the way it is
   * filed. Only the reading glass asks for it.
   *
   * IT ONLY MEANS ANYTHING TO A LETTER, and that is not an oversight. An
   * envelope is filed on its short edge like mail in a sorting frame, so the
   * writing on it is turned ninety degrees and the glass has to stand it up
   * before she can read it. Nothing else on this wall is rotated: a cassette
   * lies flat facing her, a bouquet and a sleeve stand upright already, and a
   * docket is a card dropped in face-up. Turning any of them would be turning
   * an object that was never on its side.
   */
  upright?: boolean;
}

/* ===========================================================================
 * THE PARCEL — a bouquet, wrapped and tied (BRIEF §5.2).
 * ========================================================================= */

/** The three flat tones a petal takes, in the order src/data/objects.ts shades them. */
const PETAL_SHADE = [styles.petalLit, styles.petalMid, styles.petalDark] as const;

/**
 * THE BUNCH — stems, foliage and heads, in its own coordinate space.
 *
 * Exported through MailObject only, and drawn in two places: standing in the
 * paper here, and loose in her hand once the wrap has fallen away
 * (HeldObject.tsx). Both call it with the same token, so what she is holding is
 * what was in the paper rather than a second bouquet that resembles it.
 *
 * WHY THIS ONE OBJECT IS AN SVG WHEN NOTHING ELSE IN THE PROJECT IS.
 *
 * Every other object on this wall is flat planes meeting at straight edges — an
 * envelope, a sleeve, a card — and CSS boxes describe those exactly. A bouquet
 * is the opposite of that: curved, overlapping, irregular, and it has to be
 * built in a space where an angle means what it says. The long note at the top
 * of src/data/objects.ts has the full argument and the four specific ways the
 * box-based version failed.
 *
 * `preserveAspectRatio="xMidYMax meet"` is load-bearing twice over. `meet` keeps
 * the flowers in proportion whatever shape box they are handed — a bouquet
 * stretched to fill a pigeonhole would be a different bouquet in her hand — and
 * `YMax` pins the BOTTOM of the drawing to the bottom of that box, which is
 * where the fist is. Every stem converges there, so anchoring it is what lets
 * the paper cover the join in one place and her hand close around it in the
 * other, with neither of them being told where the gather sits.
 */
export function Bunch({ seed }: { seed: string }) {
  const { blooms, stems, leaves } = parcelStyle(seed);

  return (
    <svg
      className={styles.bunchArt}
      viewBox={`0 0 ${BUNCH_BOX.w} ${BUNCH_BOX.h}`}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      {/* ----------------------------------------------------------------
        FOLIAGE FIRST, and reaching furthest.

        The untidy part of the silhouette is the leaves'. A bunch whose outline
        is decided entirely by its flower heads comes out as a dome, and a dome
        is a shape rather than flowers.
      ---------------------------------------------------------------- */}
      {leaves.map((leaf, i) => (
        <path
          key={`leaf-${i}`}
          d={leaf.d}
          className={leaf.back ? styles.leafBack : styles.leaf}
        />
      ))}

      {/* ----------------------------------------------------------------
        THE STALKS, one per head, all converging on the fist.

        This is the single thing the first version of this object did not have.
        It drew the stems as ONE tapered block, which is a plank; a handful of
        stalks is many thin lines with dark between them, and the dark is as
        much of the reading as the lines are.
      ---------------------------------------------------------------- */}
      {stems.map((stem, i) => (
        <path
          key={`stem-${i}`}
          d={stem.d}
          className={stem.back ? styles.stemBack : styles.stem}
          strokeWidth={stem.width}
        />
      ))}

      {/* ----------------------------------------------------------------
        THE HEADS, already ordered back to front by objects.ts.

        They are allowed to overlap, and they are meant to. A bouquet is several
        inches deep; flowers stand in front of other flowers, and the ones
        behind are in the shade of the ones in front.
      ---------------------------------------------------------------- */}
      {blooms.map((bloom, i) => (
        <g
          key={`bloom-${i}`}
          transform={`translate(${bloom.x.toFixed(1)} ${bloom.y.toFixed(1)}) rotate(${bloom.spin.toFixed(1)})`}
          style={{ '--bloom': bloom.colour } as CSSProperties}
        >
          {bloom.bud === '' ? (
            <>
              {bloom.petals.map((petal, j) => (
                <ellipse
                  key={`petal-${j}`}
                  cx={petal.cx.toFixed(2)}
                  cy={petal.cy.toFixed(2)}
                  rx={petal.rx.toFixed(2)}
                  ry={petal.ry.toFixed(2)}
                  transform={`rotate(${petal.spin.toFixed(1)} ${petal.cx.toFixed(2)} ${petal.cy.toFixed(2)})`}
                  className={PETAL_SHADE[petal.shade]}
                />
              ))}
              {/* The dark eye at the centre of an open head. Nothing on a bud. */}
              <circle r={bloom.eye.toFixed(2)} className={styles.bloomEye} />
            </>
          ) : (
            <>
              <path d={bloom.bud} className={styles.petalMid} />
              {bloom.budLit !== null && (
                <ellipse
                  cx={bloom.budLit.cx.toFixed(2)}
                  cy={bloom.budLit.cy.toFixed(2)}
                  rx={bloom.budLit.rx.toFixed(2)}
                  ry={bloom.budLit.ry.toFixed(2)}
                  transform={`rotate(${bloom.budLit.spin.toFixed(1)} ${bloom.budLit.cx.toFixed(2)} ${bloom.budLit.cy.toFixed(2)})`}
                  className={styles.petalLit}
                />
              )}
            </>
          )}
        </g>
      ))}
    </svg>
  );
}

function Parcel({ entry, detail, contents = true }: MailObjectProps) {
  const { vars } = parcelStyle(entry.seed);

  return (
    <span
      className={`${styles.object} ${styles.parcel}`}
      style={vars as CSSProperties}
      aria-hidden="true"
    >
      {/* ----------------------------------------------------------------
        WHAT IS STANDING IN IT, drawn FIRST so the paper covers the stems.

        Paint order is the whole of the illusion here: the bunch is behind the
        wrap in the stack, so the paper's torn edge cuts every stem off at
        exactly the height it is gathered to. Drawing it over the paper would
        put a bunch of flowers lying on a cone.

        It is also WIDER than the paper — see .bunch in the stylesheet. Flowers
        spill out past the wrap they are standing in, and that overhang is what
        makes this the one outline on the wall that is not a rectangle
        (BRIEF §5.4).
      ---------------------------------------------------------------- */}
      {contents && <Bunch seed={entry.seed} />}

      {/* ----------------------------------------------------------------
        THE PAPER, gathered to a point at the bottom.

        Short — shorter than it looks like it should be — because the flowers
        have to own the mass. Its outline is seeded and built in objects.ts: a
        torn mouth with no rhythm to it, sides kinked inward on the way down,
        and a foot pinched to a hand's width.
      ---------------------------------------------------------------- */}
      <span className={styles.wrap}>
        {/*
          THE LAP OF THE SHEET. A florist's cone is one sheet wrapped round, so
          one edge laps over the other and the front of it is two planes meeting
          on a diagonal rather than one flat face. It is a large area of
          slightly different value rather than a drawn line, which is exactly
          why it is the one fold that survives at 47px.
        */}
        <span className={styles.seam} />

        {detail === true && (
          <>
            <span className={`${styles.crease} ${styles.creaseA}`} />
            <span className={`${styles.crease} ${styles.creaseB}`} />
            <span className={`${styles.crease} ${styles.creaseC}`} />
          </>
        )}

        {/*
          THE RIBBON, AND THE BOW TIED ON THE FRONT OF IT — inside the paper,
          not beside it.

          Nested so that the wrap's own clip-path cuts them, which is what makes
          the ribbon go AROUND the cone rather than across it. The first version
          had them as siblings with a hand-written clip of their own, and it
          could not be right: the cone tapers continuously, so the width to clip
          to depends on how far down the ribbon happens to be tied — and that is
          seeded. A ribbon clipped to the width at the cone's foot came out as a
          short dark bar floating in the middle of the paper.

          Clipping by the parent solves it exactly and for every seed, because
          the shape being clipped to IS the paper.

          It is tied at the NECK, just under the flowers, because that is where
          a hand holds a bunch and therefore where a florist ties it.
        */}
        <span className={styles.ribbon} />
        <span className={styles.bow}>
          <span className={styles.bowLoop} />
          <span className={styles.bowKnot} />
        </span>
      </span>
    </span>
  );
}

/* ===========================================================================
 * THE CASSETTE, IN ITS SLEEVE (BRIEF §5.3).
 * ========================================================================= */

function Tape({ entry, detail, title, contents = true }: MailObjectProps) {
  return (
    <span
      className={`${styles.object} ${styles.tape}`}
      style={cassetteVars(entry.seed) as CSSProperties}
      aria-hidden="true"
    >
      {contents && <Cassette seed={entry.seed} detail={detail} title={title} />}

      {/*
        The sleeve, in front of the lower part of the shell. A cassette is
        pushed into a paper sleeve bottom-first, so what stays visible is the
        top of it — which is exactly the part that carries the label and the two
        hub windows, and therefore the whole of how this reads at 47px.
      */}
      <span className={styles.sleeve}>
        <span className={styles.sleeveMouth} />
      </span>

      {/*
        THE BAND that holds the sleeve shut, and the knot she pulls.

        A sleeve has no flap, so it has nothing for wax to be poured onto — it
        is banded rather than sealed. See the note on --tie-x in
        src/data/objects.ts. The knot is the only part of a wrap that says
        "pull me", and it says it the way a real loose end does rather than with
        a label or an arrow.
      */}
      <span className={styles.band}>
        <span className={styles.bandKnot} />
      </span>
    </span>
  );
}

/**
 * THE CASSETTE ITSELF. Exported through MailObject only — the hand needs it
 * separately, once it is out of the sleeve and in her fingers.
 */
export function Cassette({
  seed,
  detail,
  title,
  spoolL,
  spoolR,
}: {
  seed: string;
  detail?: boolean;
  title?: string;
  /**
   * How full each spool is, overriding the seeded amounts.
   *
   * Absent everywhere except inside the machine (BRIEF §5.3). A cassette on the
   * wall or in her hand is wound wherever it was last left, which is what the
   * seed decides and what says "this one has been played, and stopped partway".
   * A cassette running in the transport is wound wherever the recording has got
   * to, and the two spools together ARE the position indicator — the one a
   * machine of this age has, and the reason there is no progress bar anywhere
   * in this project. See spools() in src/data/useDeck.ts.
   */
  spoolL?: string;
  spoolR?: string;
}) {
  return (
    <span
      className={`${styles.shell}${detail === true ? ` ${styles.detailed}` : ''}`}
      style={cassetteVars(seed) as CSSProperties}
      aria-hidden="true"
    >
      {/*
        THE HANDWRITTEN LABEL. Blank paper until she has opened it: the title
        comes out of the sealed payload, so on the wall there is a label with
        nothing on it, which is the truth about a tape she has not opened.
      */}
      <span className={styles.label}>
        {title !== undefined && <span className={styles.labelInk}>{title}</span>}
        {detail === true && (
          <>
            <span className={`${styles.labelRule} ${styles.labelRuleA}`} />
            <span className={`${styles.labelRule} ${styles.labelRuleB}`} />
          </>
        )}
      </span>

      {/*
        THE TWO HUB WINDOWS — two pale circles on a dark slab, and the single
        most legible thing about a cassette at any size. See the note on why
        their positions are not seeded in src/data/objects.ts.
      */}
      <span className={`${styles.hub} ${styles.hubLeft}`}>
        <span
          className={styles.spool}
          style={{ '--fill': spoolL ?? 'var(--tape-spool-l)' } as CSSProperties}
        />
      </span>
      <span className={`${styles.hub} ${styles.hubRight}`}>
        <span
          className={styles.spool}
          style={{ '--fill': spoolR ?? 'var(--tape-spool-r)' } as CSSProperties}
        />
      </span>

      {/* The exposed tape between the two hubs, behind the head cutouts. */}
      <span className={styles.gate} />

      {/* A year in a drawer leaves a mark. */}
      <span className={styles.scuff} />
    </span>
  );
}

/* ===========================================================================
 * THE DISC, IN ITS PAPER SLEEVE.
 * ========================================================================= */

function DiscInSleeve({ entry, detail, title, contents = true }: MailObjectProps) {
  return (
    <span
      className={`${styles.object} ${styles.disc}`}
      style={discVars(entry.seed) as CSSProperties}
      aria-hidden="true"
    >
      <span className={styles.discSleeve}>
        {/*
          THE WINDOW. A paper CD sleeve has a round hole in it so you can see
          which disc is inside, and that hole is what makes this object legible
          in a dark box: the disc is the only reflective thing in the entire
          room, so it throws back a hard bright arc that no paper, wood, wax or
          brass in here can imitate.
        */}
        <span className={styles.window}>
          {contents && <DiscFace seed={entry.seed} />}
        </span>

        {/* The thumb notch cut into the mouth, for getting the disc out. */}
        <span className={styles.notch} />

        {/* What is written on the sleeve, below the window. Blank until opened. */}
        {title !== undefined && <span className={styles.discInk}>{title}</span>}

        {detail === true && <span className={styles.discFibre} />}
      </span>

      {/* The band across the mouth — the edge a disc comes out of. */}
      <span className={styles.band}>
        <span className={styles.bandKnot} />
      </span>
    </span>
  );
}

/** The disc alone, for the hand once it is out of the sleeve. */
export function DiscFace({ seed }: { seed: string }) {
  return (
    <span className={styles.discFace} style={discVars(seed) as CSSProperties} aria-hidden="true">
      {/* The lamp, landing on it as a hard-edged arc. Flat colour, clipped to
          the disc — no gradient anywhere in this project (BRIEF §4). */}
      <span className={styles.sheen} />
      <span className={styles.discCentre} />
      <span className={styles.discHole} />
    </span>
  );
}

/* ===========================================================================
 * THE IN-TRANSIT DOCKET (BRIEF §7).
 * ========================================================================= */

export function Docket({ entry, refusing = false }: { entry: WallEntry; refusing?: boolean }) {
  return (
    <span
      className={`${styles.docket}${refusing ? ` ${styles.refusing}` : ''}`}
      style={docketVars(entry.seed) as CSSProperties}
      aria-hidden="true"
    >
      {/* The ruled boxes nobody has filled in. That is the whole of what a
          docket says: there is a form here, and no details on it yet. */}
      <span className={`${styles.docketRule} ${styles.docketRuleA}`} />
      <span className={`${styles.docketRule} ${styles.docketRuleB}`} />
      <span className={`${styles.docketRule} ${styles.docketRuleC}`} />

      {/* The handstamp, struck across it at an angle and half off the edge. */}
      <span className={styles.handstamp}>
        <span className={styles.handstampRing} />
        <span className={styles.handstampBar} />
      </span>
    </span>
  );
}

/* ===========================================================================
 * THE ONE ENTRY POINT.
 * ========================================================================= */

/**
 * Whatever is standing in this slot, drawn at whatever size its parent is.
 *
 * The parent must be `position: relative`; everything here lays itself out
 * against that box as a percentage of it. That is the whole sizing contract,
 * and it is what lets a pigeonhole, a magnifier and a hand render the identical
 * call and get an object correct at three different scales.
 */
export default function MailObject(props: MailObjectProps): ReactNode {
  const type: ItemType = itemTypeOf(props.entry);

  switch (type) {
    case 'bouquet':
      return <Parcel {...props} />;
    case 'tape':
      return <Tape {...props} />;
    case 'disc':
      return <DiscInSleeve {...props} />;
    case 'in-transit':
      return <Docket entry={props.entry} refusing={props.refusing} />;
    case 'letter':
    default:
      /*
       * The envelope keeps its own component, untouched by any of this. It is
       * the one object on this wall that is painted 120 times over, and the two
       * deliberate economies in it — pseudo-element side flaps, no fibre, no
       * creases — are load-bearing on a phone. Folding it into the general case
       * here would have meant giving those up to make four things look like one
       * thing in the source, which is the wrong trade by a wide margin.
       */
      return (
        <Envelope
          seed={props.entry.seed}
          line={props.entry.label}
          upright={props.upright}
          clasped={props.entry.protected === true}
          hint={props.entry.hint}
        />
      );
  }
}
