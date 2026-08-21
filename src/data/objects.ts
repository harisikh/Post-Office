/**
 * THE OTHER THREE OBJECTS ON THE WALL — the parcel, the cassette, the disc.
 *
 * src/data/envelope.ts describes an envelope and says, at length, why it is the
 * only place an envelope is described. This file is the same promise for the
 * three things that are not envelopes, on the same terms: every trait that
 * decides a silhouette, a colour or a piece of geometry lives here, and every
 * place that draws one of these objects reads it from here.
 *
 * There are up to four such places per object — the small one standing in a
 * pigeonhole, the same one enlarged under the reading glass, the hand-sized one
 * she is holding, and the one lying in the archive drawer. They are ONE OBJECT
 * AT FOUR SIZES. Detail may be simplified as it shrinks; nothing may contradict.
 *
 * ---------------------------------------------------------------------------
 * THE PROBLEM THIS FILE IS ACTUALLY SOLVING, WHICH IS NOT DECORATION.
 *
 * A pigeonhole on an iPhone is about 47px across and 67px tall. Inside it there
 * is no room for a label, an icon or a badge, and BRIEF §4 forbids all three in
 * any case — the wall has to read as a sorting frame, not as a file browser
 * with a wood-grain background. So the ONLY thing available to say "this one is
 * a tape and that one is flowers" is SILHOUETTE, at forty-odd pixels, in a dark
 * box, under one warm lamp.
 *
 * The four are therefore built to be different shapes before they are different
 * anything else:
 *
 *   letter    a TALL PALE RECTANGLE, 1.4:1, stood on its short edge. One flat
 *             unbroken plane of paper. (src/data/envelope.ts.)
 *   bouquet   a SHORT WIDE CONE with a broken, organic top edge — the only
 *             silhouette on the wall that is not a rectangle at all. The flower
 *             heads breaking the outline are the whole tell, and they are why
 *             this is a parcel rather than a larger envelope: flowers inside a
 *             flat envelope would have been a picture of flowers.
 *   tape      a SMALL DARK LANDSCAPE SLAB with TWO PALE CIRCLES in it. Dark
 *             where everything else on this wall is pale, wider than it is
 *             tall where the letter is the reverse, and the two hub windows are
 *             legible as two dots long after they stop being legible as hubs.
 *   disc      a PALE SQUARE with ONE CIRCLE in it. Square is the shape no other
 *             piece of mail here is, and the disc showing through the sleeve's
 *             window catches the lamp in a way paper never does.
 *
 * Tall pale rectangle, fringed cone, dark two-eyed slab, pale square with a
 * circle. Those four are distinguishable at a glance, in the dark, on a phone,
 * with no writing on any of them — which is the requirement.
 *
 * ---------------------------------------------------------------------------
 * VARIATION IS SEEDED, EXACTLY AS THE ENVELOPE'S IS.
 *
 * BRIEF §14: no two pieces of mail should look identical. Every trait below is
 * drawn from the same sixteen hex characters of per-item randomness that
 * tools/seal.mjs mints, through the same `trait` function the envelope uses —
 * shared rather than reimplemented, because two random number generators would
 * mean an object that looks one way on the wall and another in her hand.
 *
 * The consequence that matters is not that they differ from each other. It is
 * that each one is THE SAME every single time she visits. These are physical
 * objects sitting in boxes, not dice rolled on load.
 *
 * ---------------------------------------------------------------------------
 * GEOMETRY IS IN PERCENTAGES OF THE OBJECT'S OWN BOX. NEVER PIXELS.
 *
 * The same rule, and the same reason, as the envelope: one set of numbers has
 * to describe a 34px cassette in a pigeonhole and a 300px one in her hand
 * without a single value being recomputed. A pixel here would be a pixel that
 * is right at one size and wrong at the other three.
 */

import { paletteOf, seedOf, t1, trait } from './envelope';

/* ===========================================================================
 * THE PARCEL — flowers, wrapped and tied (BRIEF §5.2).
 *
 * A florist's wrap, not a box: a sheet of paper gathered around the stems and
 * tied at the neck, with the bunch standing out of it WIDER than the paper is.
 * That last part is the shape. A bouquet is a mass of flowers with paper
 * glimpsed behind and below it, and the moment the paper is the biggest and
 * brightest thing present the object stops being flowers and becomes a tub.
 *
 * ---------------------------------------------------------------------------
 * WHY THE BUNCH IS ONE PIECE OF VECTOR GEOMETRY AND NOT A PILE OF BOXES.
 *
 * The first version placed every head as an absolutely-positioned box with a
 * lopsided border-radius, and drew the stems as ONE tapered block behind them.
 * Each part of that was legible as its own mistake on screen:
 *
 *   · one block of stem is a plank, not a handful of stalks. Stems are many
 *     thin lines with dark between them; a solid wedge is a tree trunk.
 *   · nothing joined a head to that block, so every head read as a bead
 *     hanging in the air beside it.
 *   · a rounded box is a disc. It cannot have petals, so it cannot stop being
 *     a button — and eight buttons along one arc read as a pattern, which is
 *     the one thing that makes an object look drawn rather than picked.
 *   · a percentage across and a percentage down are percentages of DIFFERENT
 *     edges, so an angle computed from them is not the angle that appears on
 *     screen. (The envelope's clasp documents the same trap and divides by
 *     1.4 to escape it.) Stems that converge on a fist could not be placed at
 *     all, which is why the first version did not have any.
 *
 * All four are one missing thing: a real two-dimensional space to draw in. A
 * viewBox is that space. Angles are honest in it, curves exist in it, one shape
 * can be laid over another in it, and it resolves at any size — which is the
 * whole requirement here, because this object is painted at 47px in a
 * pigeonhole and at ten times that in her hand, from one description.
 *
 * THE PAPER STAYS CSS. It is one flat plane with a clip on it, it is the part
 * the opening sequence animates, and it never needed a coordinate space.
 * ========================================================================= */

/**
 * The bunch's own coordinate space, taller than it is wide. The numbers are
 * arbitrary — only their ratio is real, and the ratio is roughly the ratio of a
 * gathered bunch standing in a cone.
 */
export const BUNCH_BOX = { w: 100, h: 132 } as const;

/**
 * WHERE EVERY STEM ENDS.
 *
 * One point, low in the box, because that is what "gathered" means: a bunch is
 * a fistful, and every stalk in it runs to the same fist. Sitting it near the
 * bottom edge puts it behind the paper in the wrapped version and in her hand
 * in the unwrapped one, without either of them having to be told where it is.
 */
const GATHER = { x: 50, y: 128 } as const;

/**
 * THE LAMP, as an angle in this space.
 *
 * Up and to the left, exactly as everywhere else in the room — and note that y
 * grows DOWNWARD here, so "up" is negative. Petals facing this way are lit;
 * petals facing away pool dark. That is the only shading in the bunch, and it
 * is flat colour rather than a gradient (BRIEF §4).
 */
const LAMP = Math.atan2(-1, -1);

const TWO_PI = Math.PI * 2;

const r1 = (value: number) => value.toFixed(1);

/**
 * Which of the three flat tones a surface facing `angle` takes. Three steps and
 * no blending: a domed head under one bulb has a lit side, a turned side and a
 * side in its own shadow, and at 47px that is all three of them there is room
 * to say.
 */
function shadeOf(angle: number): 0 | 1 | 2 {
  let apart = (angle - LAMP) % TWO_PI;
  if (apart < 0) apart += TWO_PI;
  if (apart > Math.PI) apart = TWO_PI - apart;

  if (apart < 1.05) return 0;
  if (apart > 2.09) return 2;
  return 1;
}

/**
 * A leaf: two curves out to a point and back, so it is broad in the middle and
 * pointed at both ends. NOT a rotated bar — the first version's sprigs were
 * 2.5%-wide rectangles, and a rectangle with a rounded end is a cocktail stick.
 */
function leafPath(bx: number, by: number, tx: number, ty: number, width: number): string {
  const mx = (bx + tx) / 2;
  const my = (by + ty) / 2;
  const dx = tx - bx;
  const dy = ty - by;
  const len = Math.hypot(dx, dy) || 1;
  /* Perpendicular to the leaf's own run, which is what makes it belly out
   * sideways whatever direction it happens to point. */
  const px = (-dy / len) * width;
  const py = (dx / len) * width;

  return (
    `M${r1(bx)} ${r1(by)}` +
    `Q${r1(mx + px)} ${r1(my + py)} ${r1(tx)} ${r1(ty)}` +
    `Q${r1(mx - px)} ${r1(my - py)} ${r1(bx)} ${r1(by)}Z`
  );
}

/**
 * One stalk, from the fist to the underside of a head. Curved rather than
 * straight, and each one bowed its own way — a bunch of straight lines meeting
 * at a point is a starburst, which is a diagram of stems rather than stems.
 */
function stemPath(tipX: number, tipY: number, bow: number): string {
  const mx = (GATHER.x + tipX) / 2 + bow;
  const my = (GATHER.y + tipY) / 2;
  return `M${r1(GATHER.x)} ${r1(GATHER.y)}Q${r1(mx)} ${r1(my)} ${r1(tipX)} ${r1(tipY)}`;
}

/**
 * A bud: a teardrop, tip up. Half the heads in a real bunch have not opened,
 * and having two silhouettes rather than one is most of what stops the cluster
 * reading as a repeated stamp.
 */
function budPath(radius: number): string {
  const r = radius;
  return (
    `M0 ${r1(-r * 1.2)}` +
    `C${r1(r * 0.82)} ${r1(-r * 0.36)} ${r1(r * 0.74)} ${r1(r * 0.66)} 0 ${r1(r)}` +
    `C${r1(-r * 0.74)} ${r1(r * 0.66)} ${r1(-r * 0.82)} ${r1(-r * 0.36)} 0 ${r1(-r * 1.2)}Z`
  );
}

/** One petal of an open head, in its head's own local space. */
export interface Petal {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Degrees. The long axis points out from the head's centre. */
  spin: number;
  /** 0 lit, 1 turned, 2 in shadow. */
  shade: 0 | 1 | 2;
}

/** One flower head. */
export interface Bloom {
  x: number;
  y: number;
  /** Degrees. How the whole head is tipped on its stalk. */
  spin: number;
  /** Which bloom colour token this one takes. */
  colour: string;
  /**
   * Heads at the back of the bunch are drawn first, smaller, and a step darker.
   * That is the depth: a bouquet is several inches deep and the flowers behind
   * are in the shade of the ones in front.
   */
  back: boolean;
  /** An open head. Empty on a bud. */
  petals: Petal[];
  /** A bud. Empty on an open head. */
  bud: string;
  /**
   * The lamp catching the shoulder of a bud. Null on an open head, whose petals
   * carry their own shading.
   *
   * It is a Petal because it is one: a bud is a flower whose petals have not
   * come apart yet, and the lit edge of it is the outermost of them.
   */
  budLit: Petal | null;
  /** The dark centre of an open head. 0 on a bud. */
  eye: number;
}

/** One stalk. */
export interface Stem {
  d: string;
  width: number;
  back: boolean;
}

/** One leaf of foliage. */
export interface Leaf {
  d: string;
  /** The ones behind the heads are darker, as foliage in shade is. */
  back: boolean;
}

/**
 * THE BLOOM PALETTE, as token names.
 *
 * Every one of these is a dried or dusk-lit flower rather than a fresh one, and
 * the constraint that set them is the same one that set the envelope papers:
 * this room is under 12% lightness and lit by a 2700K bulb. A saturated flower
 * in here would be the brightest, loudest thing in the frame by a wide margin
 * and would read as a sticker on a photograph of a post office.
 *
 * They are defined in src/styles/tokens.css. Components never hold a colour.
 */
const BLOOMS = [
  'var(--bloom-rose)',
  'var(--bloom-ochre)',
  'var(--bloom-cream)',
  'var(--bloom-lilac)',
  'var(--bloom-rust)',
] as const;

export interface ParcelStyle {
  vars: Record<string, string>;
  /** Already ordered back to front. The component paints them in order. */
  blooms: Bloom[];
  stems: Stem[];
  leaves: Leaf[];
}

/**
 * One wrapped bouquet: the paper, the ribbon, and what is standing in it.
 *
 * The bunch is built as lists rather than as more custom properties because its
 * SIZE varies — seven heads or ten — and a variable cannot be absent. A fixed
 * set of ten slots with three blanked would put three empty shapes in every
 * pigeonhole holding flowers, which is both a lie about the object and three
 * nodes of nothing on a wall that pays for its DOM 120 times over.
 */
export function parcelStyle(token: string): ParcelStyle {
  const seed = seedOf(token);
  const palette = paletteOf(token);

  /*
   * Pulled out as numbers rather than spent straight into strings, because
   * three of them are needed twice: once to place the paper and the ribbon, and
   * once to solve where the tie ends up in the whole parcel's coordinates. Two
   * calls to `trait` with the same index would give the same answer, but
   * re-deriving a value is how two expressions start disagreeing the first time
   * one of them is nudged.
   */
  const paperHeight = trait(seed, 2, 0.30, 0.36);
  const ribbonY = trait(seed, 6, 15, 29);
  const bowX = trait(seed, 8, 38, 62);

  /* ------------------------------------------------------------------
   * THE HEADS.
   *
   * SEVEN TO TEN, where the first version had five to eight, and the increase
   * is the direct consequence of them being able to overlap now. Five heads
   * that may not touch have to be spread out to fill the space, and spread-out
   * heads are a row; ten heads that may sit in front of one another are a
   * MASS, which is what a bouquet is. The gaps of dark that keep the top edge
   * broken come from the outline of the mass now, not from the spacing.
   * ---------------------------------------------------------------- */
  const bloomCount = Math.round(trait(seed, 100, 7, 10));

  /*
   * Placed on a golden-angle spiral inside a seeded ellipse, not at seeded
   * random points and not on an even sweep.
   *
   * Random points clump and leave holes — on a bunch of eight that reads as
   * five flowers and a gap. An even sweep is the row the first version drew.
   * The spiral is what a hand actually produces: near-even coverage of the
   * area with no two neighbours the same distance apart, which is the texture
   * of a gathered bunch and is why it survives being knocked about by the
   * jitter below.
   */
  const spin = trait(seed, 101, 0, TWO_PI);
  const spreadX = trait(seed, 102, 36, 45);
  const spreadY = trait(seed, 103, 29, 37);
  const centreX = trait(seed, 104, 46, 54);
  const centreY = trait(seed, 105, 40, 48);

  const blooms: Bloom[] = [];
  const stems: Stem[] = [];

  for (let i = 0; i < bloomCount; i += 1) {
    const along = (i + 0.5) / bloomCount;
    const arm = spin + i * 2.39996;
    const reach = Math.sqrt(along);

    const x = centreX + Math.cos(arm) * reach * spreadX * trait(seed, 110 + i, 0.82, 1.18);
    const y = centreY + Math.sin(arm) * reach * spreadY * trait(seed, 120 + i, 0.82, 1.18);

    /*
     * The outer half of the spiral is the back of the bunch. That is not an
     * arbitrary split: heads at the edge of a gathered bunch ARE the ones
     * turned away and further from the eye, and tying depth to reach means the
     * front of the bunch is always its middle, which is where a fistful is
     * deepest.
     */
    const back = reach > 0.58;

    const radius = trait(seed, 130 + i, 10, 15) * (back ? 0.84 : 1.18);
    const spinDeg = trait(seed, 150 + i, -40, 40);

    /* Buds and open heads roughly half and half, so neither reads as the
     * exception. */
    const isBud = trait(seed, 160 + i, 0, 1) > 0.55;

    const petals: Petal[] = [];
    if (!isBud) {
      const petalCount = Math.round(trait(seed, 170 + i, 5, 7));
      for (let j = 0; j < petalCount; j += 1) {
        const idx = i * 8 + j;
        const out = (j / petalCount) * TWO_PI + trait(seed, 200 + idx, -0.3, 0.3);
        const dist = radius * trait(seed, 400 + idx, 0.5, 0.68);

        petals.push({
          cx: Math.cos(out) * dist,
          cy: Math.sin(out) * dist,
          rx: radius * trait(seed, 600 + idx, 0.46, 0.62),
          ry: radius * trait(seed, 800 + idx, 0.32, 0.46),
          spin: (out * 180) / Math.PI,
          /* Shaded in the WORLD's frame, not the head's — the head is tipped on
           * its stalk, and a petal's tilt turns it toward or away from the lamp
           * whatever its index happens to be. */
          shade: shadeOf(out + (spinDeg * Math.PI) / 180),
        });
      }
    }

    const base = BLOOMS[Math.floor(trait(seed, 140 + i, 0, BLOOMS.length)) % BLOOMS.length];

    blooms.push({
      x,
      y,
      spin: spinDeg,
      /*
       * A HEAD AT THE BACK IS MIXED TOWARD THE ROOM, not merely drawn first.
       *
       * Paint order alone puts one shape over another and stops there, which is
       * occlusion rather than depth — the far heads stay as bright as the near
       * ones and the bunch flattens into a collage. Half an inch further from a
       * single bulb is half an inch less light, so they take a step toward the
       * wood behind them, and the mass gets an inside.
       */
      colour: back ? `color-mix(in srgb, ${base} 70%, var(--wood-950))` : base,
      back,
      petals,
      bud: isBud ? budPath(radius) : '',
      budLit: isBud
        ? {
            cx: -radius * 0.26,
            cy: -radius * 0.32,
            rx: radius * 0.3,
            ry: radius * 0.44,
            spin: -22 + spinDeg,
            shade: 0,
          }
        : null,
      eye: isBud ? 0 : radius * trait(seed, 180 + i, 0.24, 0.36),
    });

    /* The stalk this head is standing on, ending just under it so the head
     * covers the join. */
    stems.push({
      d: stemPath(x, y + radius * 0.72, trait(seed, 500 + i, -13, 13)),
      width: trait(seed, 520 + i, 1.9, 3.1),
      back,
    });
  }

  /* Back to front. The only line in here that produces the depth. */
  blooms.sort((a, b) => Number(b.back) - Number(a.back));

  /* ------------------------------------------------------------------
   * THE FOLIAGE.
   *
   * Four to six leaves, reaching further out and further up than any head, and
   * that reach is the whole job: the untidy part of the silhouette is theirs.
   * A bunch whose outline is decided entirely by its flower heads comes out as
   * a dome, and a dome is a shape rather than flowers.
   * ---------------------------------------------------------------- */
  const leafCount = Math.round(trait(seed, 300, 4, 6));
  const leaves: Leaf[] = Array.from({ length: leafCount }, (_, i) => {
    /* Fanned off vertical, both ways, and never straight up — a leaf standing
     * dead centre reads as the plank this object used to have. */
    const lean = trait(seed, 301 + i, -1.15, 1.15);
    const length = trait(seed, 308 + i, 52, 84);
    const baseX = GATHER.x + trait(seed, 315 + i, -7, 7);
    const baseY = trait(seed, 322 + i, 96, 112);

    return {
      d: leafPath(
        baseX,
        baseY,
        baseX + Math.sin(lean) * length,
        baseY - Math.cos(lean) * length,
        trait(seed, 329 + i, 3.4, 6.2),
      ),
      back: i % 2 === 0,
    };
  });

  /* ------------------------------------------------------------------
   * THE PAPER'S OUTLINE.
   *
   * Built here rather than written into the stylesheet for the reason the
   * envelope's flap patterns are: it is seeded, and a polygon with seeded
   * points cannot live in a static rule.
   *
   * THE MOUTH IS TORN, AND TEARING IS IRREGULAR. The first version put its
   * tear points at 12%, 38%, 64% and 88% — even spacing, which is a
   * BATTLEMENT. Paper torn off a roll has no rhythm to it, so the points below
   * are nudged off their even positions and each one is torn to its own depth.
   *
   * THE SIDES ARE KINKED. A cone gathered in a fist is pinched inward on the
   * way down rather than running straight from mouth to foot; the straight
   * sides of the first version are what made it a bucket. The kink is solved
   * from the taper rather than seeded on its own, so it is always slightly
   * INSIDE the straight line between mouth and foot whatever taper this
   * particular parcel drew — seeding it separately would have put a bulge on
   * the narrow wraps and a crease on the wide ones.
   * ---------------------------------------------------------------- */
  /*
   * THE MOUTH IS AN ELLIPSE, NOT AN EDGE.
   *
   * A cone held open toward you shows its rim as an ellipse, and the paper in
   * FRONT of the flowers is the near half of that rim — which dips lowest in
   * the middle and rises to a point at each side. That single curve is the
   * difference between a cone and a flat sheet: a straight mouth reads as
   * folded card however the rest of the shape tapers, which is what the two
   * earlier versions of this object both did.
   *
   * The corners therefore rise past the lowest blooms and stand up beside them,
   * exactly as the two upper corners of a wrapped sheet do, and the dip in the
   * middle is where the stems are seen going in.
   */
  const dip = trait(seed, 30, 6, 10);

  /*
   * THE CORNERS ARE NOT SPIKES. A pure sine puts them at the very top of the
   * box, which turns the two upper corners into points and the whole outline
   * into a paper dart — that was the version before this one, and it read as
   * origami rather than as a wrap. Holding them down to a third of the dip
   * keeps the curve and loses the points.
   */
  const rim = Array.from({ length: 8 }, (_, i) => {
    const across = i / 7;
    /*
     * Torn, but not faceted. The jitter is small because the shape being
     * roughened is a CURVE, and a tear deep enough to compete with the curve
     * stops reading as a torn edge and starts reading as a fold.
     */
    const y =
      dip * (0.32 + 0.68 * Math.sin(Math.PI * across)) + trait(seed, 31 + i, -1.2, 1.8);
    return `${r1(across * 100)}% ${r1(Math.max(0, y))}%`;
  });

  const taperL = trait(seed, 41, 36, 43);
  const taperR = trait(seed, 42, 36, 43);

  /*
   * THE SIDES ARE CONCAVE, and the exponent is the whole of it.
   *
   * A straight line from mouth to foot is a funnel, and a funnel is a piece of
   * hardware. Paper gathered in a fist collapses INWARD on the way down — it
   * comes in quickly just below the rim, where there is nothing holding it out,
   * and then runs almost parallel to the pinch. An exponent under 1 is exactly
   * that curve, and three points a side is enough of it to read at 47px.
   */
  const sideAt = (f: number, taper: number, index: number) =>
    taper * Math.pow(f, 0.78) + trait(seed, index, -1, 1.4);

  const sideR = [0.28, 0.55, 0.8].map(
    (f, i) => `${r1(100 - sideAt(f, taperR, 50 + i))}% ${r1(f * 100)}%`,
  );
  const sideL = [0.8, 0.55, 0.28].map(
    (f, i) => `${r1(sideAt(f, taperL, 53 + i))}% ${r1(f * 100)}%`,
  );

  const clip = `polygon(${[
    ...rim,
    ...sideR,
    `${r1(100 - taperR)}% 100%`,
    `${r1(taperL)}% 100%`,
    ...sideL,
  ].join(', ')})`;

  return {
    blooms,
    stems,
    leaves,
    vars: {
      /* The wrapping is the packaging palette — see paletteOf in envelope.ts. */
      '--par-paper': palette.paper,
      '--par-fold': palette.fold,
      '--par-ribbon': palette.wax,

      /*
       * HOW BIG IT IS IN ITS BOX, and why it is wider and shorter than an
       * envelope rather than the same size.
       *
       * The envelope's long edge runs to 0.66–0.76 of the pigeonhole's HEIGHT,
       * standing on end. This one is measured across instead, because the
       * difference in proportion is the entire tell at 47px: a bouquet that
       * happened to occupy the same footprint as an envelope would be an
       * envelope with something drawn on it.
       *
       * This is the PAPER's width. The bunch is drawn wider than it and stands
       * out past both edges — see .bunch in MailObject.module.css.
       */
      '--par-width': t1(seed, 1, 0.56, 0.66),
      /*
       * The paper cone's own height, as a share of the box, and SHORTER than
       * the first version's 0.42–0.5.
       *
       * That is the correction the whole object turned on. At half the box the
       * paper was the largest single shape present and the brightest thing in
       * the pigeonhole, so the eye read the paper and the flowers were a fringe
       * on top of it. Flowers have to own the mass; the wrap is what they are
       * standing in.
       */
      '--par-height': paperHeight.toFixed(3),

      '--par-clip': clip,

      /* Nothing stands quite straight in a box. Wider than the envelope's
       * range: a cone resting on a point is less settled than a flat edge. */
      '--par-tilt': `${t1(seed, 3, -3.4, 3.4)}deg`,
      /*
       * STANDING HIGH IN ITS BOX, where the envelope sits low in one.
       *
       * A pigeonhole's brass number plate covers the bottom quarter of the
       * opening. An envelope does not mind — it is one flat plane and the part
       * behind the plate is the same as the part above it. A cone is all
       * shape, and the shape is at the bottom; sitting it where the envelope
       * sits put the whole taper behind the brass and left a rim above it,
       * which on the wall read as flowers in a saucer.
       */
      '--par-lift': `${t1(seed, 4, -6, -1)}%`,

      /*
       * THE LAP OF THE SHEET.
       *
       * A florist's cone is ONE sheet wrapped round, so one edge laps over the
       * other and the front of the cone is two planes meeting on a diagonal,
       * not one flat face. Drawn as a second tone over the right-hand part,
       * clipped by the paper's own outline.
       *
       * It is a large area of slightly different value rather than a drawn
       * line, which is why it is the one crease that survives at 47px — a
       * hairline there is sub-pixel and disappears, but half a cone being a
       * shade darker than the other half does not.
       */
      '--par-seam-top': `${t1(seed, 45, 50, 68)}%`,
      '--par-seam-foot': `${t1(seed, 46, 34, 50)}%`,

      /*
       * THE RIBBON, AT THE NECK.
       *
       * Measured down from the paper's mouth, and it is tied HIGH — a florist
       * ties where the hand holds the bunch, just under the flowers. The first
       * version tied it at 46–60% of the paper, which is the middle of the
       * cone, and a wide band across the middle of a tapered shape is the
       * label on a tub. It also got narrower for the same reason.
       */
      '--par-ribbon-y': `${r1(ribbonY)}%`,
      /*
       * A percentage of the PAPER's height, not the whole parcel's, because the
       * ribbon is drawn inside the paper so that the paper's clip cuts it.
       */
      '--par-ribbon-w': `${t1(seed, 7, 7, 11)}%`,
      '--par-bow-x': `${r1(bowX)}%`,
      '--par-bow-size': `${t1(seed, 9, 13, 18)}%`,

      /*
       * WHERE THE TIE IS, IN THE WHOLE WRAP'S OWN COORDINATES.
       *
       * Every wrap in this project publishes these two, and they are the only
       * thing the opening sequence needs to know about any of them. Untying a
       * bouquet's ribbon and untying a sleeve's band are the same gesture on the
       * same invisible handle; what differs is where on the object that handle
       * has to sit, and each wrap answers for itself rather than the hand
       * carrying a table of four answers.
       *
       * The vertical one is solved rather than seeded. The ribbon is placed as
       * a percentage of the PAPER, and the paper is only the lower part of the
       * parcel — the blooms stand above it — so the ribbon's position in the
       * whole object is the paper's offset plus its own position scaled into it.
       * Seeding it separately would have been simpler and would have put the
       * handle in the air above short wraps and below the paper on tall ones.
       */
      '--tie-x': `${r1(bowX)}%`,
      '--tie-y': `${((1 - paperHeight) * 100 + ribbonY * paperHeight).toFixed(1)}%`,

      /*
       * THE CREASES IN THE WRAP.
       *
       * Paper gathered at one point radiates folds from it. Hand size only: at
       * 47px they fall below a pixel and would be noise. The lap above is what
       * carries the same idea down to wall size.
       */
      '--par-crease-a': `${t1(seed, 10, -19, -6)}deg`,
      '--par-crease-b': `${t1(seed, 11, -5, 5)}deg`,
      '--par-crease-c': `${t1(seed, 12, 6, 19)}deg`,
    },
  };
}

/* ===========================================================================
 * THE CASSETTE.
 *
 * A real compact cassette is 100mm by 64mm, which is 1.56:1 — and holding that
 * ratio exactly is what makes it read as a cassette rather than as a small dark
 * envelope. Everything below is measured off a real one.
 * ========================================================================= */

/**
 * THE SHELL COLOURS.
 *
 * Cassette shells were smoked grey, black, or an off-white; under a tungsten
 * bulb all three go warm. These are dark enough to be plainly the darkest
 * OBJECT on a wall of pale paper — which is the tell — without going to black,
 * which nothing in this room is (see tokens.css §1).
 */
const SHELLS = ['var(--shell-smoke)', 'var(--shell-char)', 'var(--shell-umber)'] as const;

export function cassetteVars(token: string): Record<string, string> {
  const seed = seedOf(token);

  return {
    '--tape-shell': SHELLS[Math.floor(trait(seed, 20, 0, SHELLS.length)) % SHELLS.length],

    /*
     * Smaller in its box than any other item here, and that is not a
     * space-saving — it is the size a cassette is. An envelope is 220mm across
     * and a cassette is 100mm, so a cassette that filled its pigeonhole the way
     * an envelope does would be a cassette the size of a piece of mail, and the
     * whole wall would lose its sense of scale at once.
     */
    '--tape-width': t1(seed, 21, 0.62, 0.72),

    /* Lying in a box, knocked slightly out of square. A flat object that has
     * been dropped in sits more askew than one standing on edge. */
    '--tape-tilt': `${t1(seed, 22, -4.5, 4.5)}deg`,
    '--tape-lift': `${t1(seed, 23, -4, 4)}%`,
    '--tape-shift': `${t1(seed, 24, -3, 3)}%`,

    /*
     * THE LABEL — the paper strip across the top of the shell, and the thing
     * BRIEF §5.3 actually cares about: "It has a handwritten label — that label
     * is where a title or a date goes."
     *
     * It stops short of the shell's edges on all sides, because a cassette
     * label is a sticker applied by hand and never quite lands square. The
     * bottom edge is well clear of the hub windows: a label over the windows
     * would cover the two circles that are doing all the work at 40px.
     */
    '--tape-label-top': `${t1(seed, 25, 7, 11)}%`,
    '--tape-label-inset': `${t1(seed, 26, 5, 8)}%`,
    '--tape-label-height': `${t1(seed, 27, 40, 47)}%`,
    '--tape-label-skew': `${t1(seed, 28, -1.6, 1.6)}deg`,
    '--tape-label-paper': `var(--letter-${['ivory', 'cream', 'foxed'][Math.floor(trait(seed, 29, 0, 3)) % 3]})`,

    /* The hand that wrote on it, and how hard the pen was pressed. Same
     * treatment as the ink on an envelope, because it is the same person. */
    '--tape-ink-angle': `${t1(seed, 30, -2.2, 2.2)}deg`,
    '--tape-ink-alpha': t1(seed, 31, 0.74, 0.94),

    /*
     * THE TWO HUB WINDOWS.
     *
     * Their positions are NOT seeded, and that is deliberate in a file whose
     * whole job is variation. A cassette's hubs are where the transport's
     * spindles are; they are in the same place on every cassette ever made, and
     * moving them would not read as "a different tape", it would read as a
     * drawing of a tape by someone who had not held one. What varies is how
     * much tape is wound on each side — which is the thing that genuinely
     * differs between two cassettes, and says something true: this one has been
     * played, and stopped partway.
     */
    '--tape-hub-y': '68%',
    '--tape-hub-size': '19%',
    '--tape-hub-gap': '21%',
    /* How full each spool is. Left plus right is roughly constant, because the
     * tape has to be somewhere. */
    '--tape-spool-l': `${t1(seed, 32, 34, 78)}%`,
    '--tape-spool-r': `${t1(seed, 33, 34, 78)}%`,

    /* A scuff on the shell, from a year in a drawer. Seeded position only —
     * every cassette has one somewhere. */
    '--tape-scuff-x': `${t1(seed, 34, 12, 84)}%`,
    '--tape-scuff-y': `${t1(seed, 35, 60, 88)}%`,
    '--tape-scuff-w': `${t1(seed, 36, 6, 15)}%`,

    /*
     * THE TIE, across the sleeve's mouth. See the note on --tie-x in
     * parcelStyle: every wrap publishes these two under the same names, and
     * they are the whole of what the opening sequence has to know about it.
     *
     * A SLEEVE IS CLOSED WITH A BAND, NOT WITH WAX, and that is a decision
     * rather than an omission. BRIEF §11 step 6 breaks a wax seal, and that
     * step belongs to the envelope it describes — wax is poured onto a flap, and
     * a sleeve has no flap. A paper band around a sleeve is what actually holds
     * one shut, it is the same single untying gesture, and it means the object
     * she takes out is not carrying a fitting that has nothing to fasten.
     */
    '--tie-x': `${t1(seed, 37, 38, 62)}%`,
    /* Across the sleeve, which starts at 74% down the cassette's box. */
    '--tie-y': `${t1(seed, 38, 84, 94)}%`,
    '--tie-w': `${t1(seed, 39, 7, 10)}%`,
  };
}

/* ===========================================================================
 * THE DISC, IN ITS PAPER SLEEVE.
 *
 * Square, because a sleeve is square and because square is the one shape no
 * other piece of mail on this wall is. The disc inside shows through the
 * sleeve's window, and it is the only thing in the whole room that is
 * REFLECTIVE — paper, wood, wax, twine and brass all sit dull under this lamp,
 * and a disc throws a hard bright arc back at it.
 * ========================================================================= */

export function discVars(token: string): Record<string, string> {
  const seed = seedOf(token);
  const palette = paletteOf(token);

  return {
    '--disc-sleeve': palette.paper,
    '--disc-sleeve-fold': palette.fold,

    /*
     * A sleeve is 125mm square against an envelope's 220mm long edge, so it is
     * appreciably smaller — but it is measured against the box's WIDTH here
     * where the envelope is measured against its height, and being square it
     * ends up occupying a very different piece of the box: full across, short.
     */
    '--disc-width': t1(seed, 40, 0.74, 0.84),

    '--disc-tilt': `${t1(seed, 41, -2.6, 2.6)}deg`,
    '--disc-lift': `${t1(seed, 42, -3, 2)}%`,

    /*
     * THE WINDOW, and the disc behind it. Centred, because that is where the
     * hole in a sleeve is; sized to leave a decent margin of paper, because a
     * window that reaches the edges would leave the sleeve reading as a ring
     * rather than as a square with a hole in it.
     */
    '--disc-window': `${t1(seed, 43, 62, 70)}%`,
    /*
     * The disc is very slightly LARGER than the window it shows through, which
     * is what stops the two reading as one drawn circle: the paper's edge
     * crosses the disc rather than meeting it.
     *
     * Expressed as a percentage of the WINDOW rather than of the sleeve, so the
     * stylesheet can spend it directly. A percentage of the sleeve would have
     * had to be divided by the window's own percentage to be useful, and CSS
     * calc cannot divide by a percentage at all — the rule would have parsed as
     * invalid and the disc would simply not have drawn.
     */
    '--disc-face-size': `${t1(seed, 44, 104, 112)}%`,
    /* The clear centre and the spindle hole. Fixed proportions: a CD's are. */
    '--disc-centre': '32%',
    '--disc-hole': '15%',

    /*
     * WHERE THE LAMP LANDS ON IT.
     *
     * The one seeded trait on the disc that does real work. A disc's highlight
     * is a hard-edged arc whose angle depends on how the disc happens to be
     * sitting, so two discs in two boxes catch the light differently — and that
     * single difference is what stops a row of them looking like the same
     * clip-art circle stamped twice.
     */
    /*
     * Named "-angle" rather than "--disc-sheen", which is the COLOUR token in
     * tokens.css. A custom property and a design token that share a name is not
     * a clash the browser reports — the nearer declaration simply wins, and the
     * disc's highlight would have been painted in "37.4deg".
     */
    '--disc-sheen-angle': `${t1(seed, 45, -46, 46)}deg`,
    '--disc-sheen-w': `${t1(seed, 46, 16, 30)}%`,

    /*
     * THE THUMB NOTCH — the half-moon cut into the sleeve's edge so a disc can
     * be got out of it. It is small, and it is the detail that says "paper
     * sleeve" rather than "square envelope" at a size where nothing else does.
     */
    '--disc-notch': `${t1(seed, 47, 15, 20)}%`,
    '--disc-notch-x': `${t1(seed, 48, 42, 58)}%`,

    /* The written label, on the paper below the window. */
    '--disc-ink-top': `${t1(seed, 49, 79, 84)}%`,
    '--disc-ink-angle': `${t1(seed, 50, -2, 2)}deg`,
    '--disc-ink-alpha': t1(seed, 51, 0.72, 0.9),

    /*
     * The band across the sleeve's mouth. Near the top, because that is the
     * edge a disc comes out of — see the note on --tie-x in cassetteVars for
     * why a sleeve is banded rather than sealed.
     */
    '--tie-x': `${t1(seed, 52, 36, 64)}%`,
    '--tie-y': `${t1(seed, 53, 9, 15)}%`,
    '--tie-w': `${t1(seed, 54, 6, 9)}%`,
  };
}

/* ===========================================================================
 * THE IN-TRANSIT DOCKET (BRIEF §7).
 *
 * A postal docket: a small buff card, printed with ruled boxes that have not
 * been filled in, and franked with a smudged handstamp. No date and no name,
 * because there is nothing yet to write.
 *
 * ---------------------------------------------------------------------------
 * IT HAS TO LOOK LIKE PAPERWORK, NOT LIKE MAIL.
 *
 * This is the one object on the wall that must NOT be mistaken for something
 * she can open, and the way it says so is by being a different kind of thing
 * altogether. Mail here is soft: aged stock, ink, wax, twine, an object with
 * weight. A docket is administrative — thin card, straight ruled lines, a
 * rubber stamp, and a shape that is plainly a form rather than a container.
 * Nothing about it is sealed, so there is nothing about it to break.
 *
 * It also sits FURTHER BACK IN THE BOX than a real item does, up under the
 * overhang where the lamp does not reach. Envelope.module.css has carried an
 * unused `.sealed` rule for exactly this since the day the sealed state was
 * removed, and its note says so: an object standing at the back of an unlit box
 * is what "not yet" looks like when you are not allowed to write the words.
 */

export function docketVars(token: string): Record<string, string> {
  const seed = seedOf(token);

  return {
    /*
     * Buff card, and notably duller and greyer than any of the envelope papers.
     * It is a form, not stationery.
     */
    '--doc-card': 'var(--docket-card)',
    '--doc-rule': 'var(--docket-rule)',

    /*
     * SMALLER THAN EVERYTHING ELSE, and set back. Both say the same thing
     * without saying it: there is less here than there is in the other boxes.
     */
    '--doc-width': t1(seed, 60, 0.6, 0.68),
    '--doc-ratio': t1(seed, 61, 1.45, 1.62),

    /* Dropped in rather than filed. A card is light and lands askew. */
    '--doc-tilt': `${t1(seed, 62, -5, 5)}deg`,
    '--doc-lift': `${t1(seed, 63, -13, -7)}%`,

    /* The ruled boxes waiting to be filled in. Three or four of them. */
    '--doc-rule-top': `${t1(seed, 64, 40, 48)}%`,
    '--doc-rule-gap': `${t1(seed, 65, 13, 17)}%`,
    '--doc-rule-inset': `${t1(seed, 66, 12, 18)}%`,

    /*
     * THE HANDSTAMP. Struck at an angle, half off the edge of the card, the way
     * a busy counter clerk cancels a hundred of them an hour. It is the only
     * thing on the docket that is not a ruled line, and it is what makes the
     * card read as processed rather than blank.
     */
    '--doc-stamp-x': `${t1(seed, 67, 46, 68)}%`,
    '--doc-stamp-y': `${t1(seed, 68, 14, 26)}%`,
    '--doc-stamp-size': `${t1(seed, 69, 46, 58)}%`,
    '--doc-stamp-angle': `${t1(seed, 70, -28, 28)}deg`,
    '--doc-stamp-alpha': t1(seed, 71, 0.3, 0.46),
  };
}
