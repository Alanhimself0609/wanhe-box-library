import type { BoxDimensions, BoxStyleDefinition, BoxStyleId, FaceRole, FlapWall, HingeEdge, PanelNode, Point } from "./types";
import { FLAP_WALLS } from "./types";
import { boundsOf, dustFlap, lockTab, rect, tuckFlap } from "./shapes";

let uid = 0;
function nextId(prefix: string) {
  uid += 1;
  return `${prefix}-${uid}`;
}

interface MakeOpts {
  name: string;
  face: FaceRole;
  w: number;
  h: number;
  outline?: PanelNode["outline"];
  holes?: PanelNode["holes"];
  foldAngle?: number;
  hinged?: boolean;
  isInside?: boolean;
  foldStart?: number;
  foldEnd?: number;
}

function makePanel(opts: MakeOpts): PanelNode {
  return {
    id: nextId(opts.face),
    name: opts.name,
    w: opts.w,
    h: opts.h,
    outline: opts.outline,
    holes: opts.holes,
    foldAngle: opts.foldAngle ?? -Math.PI / 2,
    hinged: opts.hinged ?? true,
    face: opts.face,
    isInside: opts.isInside,
    foldStart: opts.foldStart,
    foldEnd: opts.foldEnd,
    children: [],
  };
}

// Assembly order for the fold slider: forming the tube has to happen before any flap
// can close, inner flaps (the ones that get glued/tucked UNDER) close next, and the
// outer flaps that cover everything close last. Purely a presentation nicety — doesn't
// affect the 2D dieline or the fully-open/fully-closed end states.
const PHASE_TUBE = { foldStart: 0, foldEnd: 0.4 };
const PHASE_INNER = { foldStart: 0.4, foldEnd: 0.7 };
const PHASE_OUTER = { foldStart: 0.7, foldEnd: 1 };

/** Attach `child` to `parent` along `edge`, at `offset` mm from that edge's origin corner. */
function attach(parent: PanelNode, edge: HingeEdge, offset: number, child: PanelNode): PanelNode {
  child.parentEdge = edge;
  child.parentOffset = offset;
  child.parentId = parent.id;
  parent.children.push(child);
  return child;
}

// Every "right"-edge tube-wall hinge below uses the SAME sign (TUBE_FOLD) so the
// chain winds consistently and closes back on itself after 4 quarter-turns. This
// sign was brute-force verified against all 4 sign combinations (scripts/brute-fold.ts):
// it's the only one, paired with TOP_FOLD/BOTTOM_FOLD below, that makes every wall's
// FrontSide ("outside" texture) face away from the box AND every flap close inward
// over the opening — the two don't share one root cause, so both had to be checked
// together, not assumed from either one alone.
const TUBE_FOLD = Math.PI / 2;
const TOP_FOLD = -Math.PI / 2;
const BOTTOM_FOLD = Math.PI / 2;

/**
 * Resolves the four per-wall flap depths for a style: the user's explicit value
 * for a wall wins, otherwise the style's own computed default. The SAME resolved
 * value is used for that wall's top and bottom flap, keeping the two symmetrical.
 * A resolved depth of 0 means "no flap on this wall" and the panel is skipped.
 */
function resolveFlaps(dims: BoxDimensions, defaults: Record<FlapWall, number>): Record<FlapWall, number> {
  const out = {} as Record<FlapWall, number>;
  for (const wall of FLAP_WALLS) {
    const v = dims.flaps?.[wall];
    out[wall] = Math.max(0, v ?? defaults[wall]);
  }
  return out;
}

/** The 4-wall tube shared by every "tube" style box, plus its end flap(s). */
function buildTube(dims: BoxDimensions) {
  const { length: L, width: W, height: H } = dims;
  const glue = dims.endFlapRight ?? Math.max(20, W * 0.5);
  const leftEnd = dims.endFlapLeft ?? 0;

  const front = makePanel({ name: "Front", face: "front", w: L, h: H, foldAngle: 0, hinged: false });
  const side1 = attach(front, "right", 0, makePanel({ name: "Side (Left)", face: "left", w: W, h: H, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  const back = attach(side1, "right", 0, makePanel({ name: "Back", face: "back", w: L, h: H, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  const side2 = attach(back, "right", 0, makePanel({ name: "Side (Right)", face: "right", w: W, h: H, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  if (glue > 0) {
    attach(side2, "right", 0, makePanel({ name: "Glue Flap (Right End)", face: "glue", w: glue, h: H, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  }
  if (leftEnd > 0) {
    // Mirror of the glue tab on the opposite end of the strip. Folds the other
    // way (negative TUBE_FOLD) since it wraps inward from the left instead.
    attach(front, "left", 0, makePanel({ name: "End Flap (Left End)", face: "glue", w: leftEnd, h: H, foldAngle: -TUBE_FOLD, ...PHASE_TUBE }));
  }

  return { front, side1, back, side2 };
}

/**
 * The style default per-wall flap depths for an RSC-style closure. Industry
 * convention: flaps on the shorter (W-wide) side walls reach ~L/2 so the two
 * opposing ones meet in the middle, while flaps on the longer (L-wide)
 * front/back walls reach ~W minus a little clearance so they fold over on top.
 */
function rscFlapDefaults(dims: BoxDimensions): Record<FlapWall, number> {
  const { length: L, width: W } = dims;
  const minor = Math.max(8, L / 2 - 1);
  const major = Math.max(8, W - 6);
  return { front: major, back: major, left: minor, right: minor };
}

function attachRSCFlaps(edge: "top" | "bottom", tube: ReturnType<typeof buildTube>, depths: Record<FlapWall, number>) {
  const { front, side1, back, side2 } = tube;
  const foldAngle = edge === "top" ? TOP_FOLD : BOTTOM_FOLD;
  const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  const add = (parent: PanelNode, wall: FlapWall, label: string, phase: typeof PHASE_INNER) => {
    const h = depths[wall];
    if (h <= 0) return; // 0 mm means "no flap on this wall"
    attach(parent, edge, 0, makePanel({ name: `${cap(edge)} Flap (${label})`, face: `flap-${edge}-${wall}`, w: parent.w, h, foldAngle, ...phase }));
  };
  add(side1, "left", "Left", PHASE_INNER);
  add(side2, "right", "Right", PHASE_INNER);
  add(front, "front", "Front", PHASE_OUTER);
  add(back, "back", "Back", PHASE_OUTER);
}

// ---------------------------------------------------------------------------
// 1. Straight Tuck End (STE) carton
// ---------------------------------------------------------------------------
function buildTuckEndCarton(dims: BoxDimensions): PanelNode {
  const { width: W } = dims;
  const tube = buildTube(dims);
  const { front, side1, back, side2 } = tube;
  const tuck = W * 0.55;
  const depths = resolveFlaps(dims, { front: tuck, back: tuck, left: tuck * 0.85, right: tuck * 0.85 });

  // Tuck flaps on front/back fold last; dust flaps on the sides tuck under first.
  // Same depth is used on top and bottom for each wall, so the two stay symmetrical.
  const addTuck = (parent: PanelNode, wall: FlapWall, edge: "top" | "bottom", label: string) => {
    const h = depths[wall];
    if (h <= 0) return;
    const isSide = wall === "left" || wall === "right";
    attach(
      parent,
      edge,
      0,
      makePanel({
        name: `${edge === "top" ? "Top" : "Bottom"} ${isSide ? "Dust" : "Tuck"} Flap (${label})`,
        face: `flap-${edge}-${wall}`,
        w: parent.w,
        h,
        outline: isSide ? dustFlap(parent.w, h) : tuckFlap(parent.w, h),
        foldAngle: edge === "top" ? TOP_FOLD : BOTTOM_FOLD,
        ...(isSide ? PHASE_INNER : PHASE_OUTER),
      }),
    );
  };

  for (const edge of ["top", "bottom"] as const) {
    addTuck(front, "front", edge, "Front");
    addTuck(side1, "left", edge, "Left");
    addTuck(back, "back", edge, "Back");
    addTuck(side2, "right", edge, "Right");
  }

  return front;
}

// ---------------------------------------------------------------------------
// 2. RSC (Regular Slotted Container) shipping box
// ---------------------------------------------------------------------------
// Standard RSC convention: MINOR flaps hinge off the shorter (W-wide) side panels and
// reach depth ~L/2 so the two opposing minor flaps meet at the center underneath.
// MAJOR flaps hinge off the longer (L-wide) front/back panels and reach depth ~W
// (minus a couple mm of clearance) so they fold OVER the minor flaps on top.
function buildRSC(dims: BoxDimensions): PanelNode {
  const tube = buildTube(dims);
  const depths = resolveFlaps(dims, rscFlapDefaults(dims));
  attachRSCFlaps("top", tube, depths);
  attachRSCFlaps("bottom", tube, depths);
  return tube.front;
}

// ---------------------------------------------------------------------------
// 2b. Half Slotted Container / open tray — RSC-style bottom, open top.
//     (Also reused for the Two-Piece Box base & lid presets below.)
// ---------------------------------------------------------------------------
function buildOpenTray(dims: BoxDimensions): PanelNode {
  const tube = buildTube(dims);
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 2c. Auto-lock bottom tray — open top, stylized snap-lock bottom tabs.
//     Note: this shows the general shape of a lock-bottom closure; the mating
//     slots that make opposing tabs actually interlock aren't modeled.
// ---------------------------------------------------------------------------
function buildAutoLockTray(dims: BoxDimensions): PanelNode {
  const { front, side1, back, side2 } = buildTube(dims);
  const depths = resolveFlaps(dims, rscFlapDefaults(dims));
  const addLock = (parent: PanelNode, wall: FlapWall, label: string, phase: typeof PHASE_INNER) => {
    const h = depths[wall];
    if (h <= 0) return;
    attach(parent, "bottom", 0, makePanel({ name: `Lock Flap (${label})`, face: `flap-bottom-${wall}`, w: parent.w, h, outline: lockTab(parent.w, h), foldAngle: BOTTOM_FOLD, ...phase }));
  };
  addLock(side1, "left", "Left", PHASE_INNER);
  addLock(side2, "right", "Right", PHASE_INNER);
  addLock(front, "front", "Front", PHASE_OUTER);
  addLock(back, "back", "Back", PHASE_OUTER);
  return front;
}

// ---------------------------------------------------------------------------
// 2d. Tuck-top, auto-bottom box — glued RSC-style bottom, tuck-end style top.
//     Common for cosmetics/cereal-style retail boxes that ship flat and get
//     erected + bottom-glued by machine, with a reusable tuck lid on top.
// ---------------------------------------------------------------------------
function buildTuckTopAutoBottom(dims: BoxDimensions): PanelNode {
  const { front, side1, back, side2 } = buildTube(dims);
  const depths = resolveFlaps(dims, rscFlapDefaults(dims));
  attachRSCFlaps("bottom", { front, side1, back, side2 }, depths);

  // Top is a tuck closure rather than a glued one, but it uses the SAME per-wall
  // depths as the bottom so the two stay symmetrical.
  const addTop = (parent: PanelNode, wall: FlapWall, label: string) => {
    const h = depths[wall];
    if (h <= 0) return;
    const isSide = wall === "left" || wall === "right";
    attach(
      parent,
      "top",
      0,
      makePanel({
        name: `Top ${isSide ? "Dust" : "Tuck"} Flap (${label})`,
        face: `flap-top-${wall}`,
        w: parent.w,
        h,
        outline: isSide ? dustFlap(parent.w, h) : tuckFlap(parent.w, h),
        foldAngle: TOP_FOLD,
        ...(isSide ? PHASE_INNER : PHASE_OUTER),
      }),
    );
  };
  addTop(front, "front", "Front");
  addTop(side1, "left", "Left");
  addTop(back, "back", "Back");
  addTop(side2, "right", "Right");

  return front;
}

// ---------------------------------------------------------------------------
// 3. Mailer box (tuck lid on top, auto-lock tabs on the bottom)
// ---------------------------------------------------------------------------
function buildMailer(dims: BoxDimensions): PanelNode {
  const { width: W, height: H } = dims;
  const { front, side1, back, side2 } = buildTube(dims);
  const lidDepth = dims.lidDepth ?? H * 0.9;
  const lockDefault = Math.min(W * 0.6, 30);
  const depths = resolveFlaps(dims, { front: lockDefault, back: lockDefault, left: lockDefault, right: lockDefault });
  back.name = "Back / Lid";

  // Lid hinges off the back panel (mailer style: lid folds over the top). A 180 degree
  // hinge is symmetric in its resting angle regardless of sign, so TOP_FOLD*2 here just
  // means "use the same winding convention as everything else" for consistency.
  const lid = attach(back, "top", 0, makePanel({ name: "Lid Top", face: "top", w: back.w, h: H, foldAngle: TOP_FOLD * 2, foldStart: 0.55, foldEnd: 0.85 }));
  // Lid Top is already flipped 180 degrees, which reverses which sign of its own
  // children's rotation reads as "inward" — hence -TOP_FOLD here, not TOP_FOLD.
  attach(lid, "top", 0, makePanel({ name: "Lid Tuck Flap", face: "flap-top-back", w: lid.w, h: lidDepth, outline: tuckFlap(lid.w, lidDepth), foldAngle: -TOP_FOLD, foldStart: 0.85, foldEnd: 1 }));
  // Side dust flaps under the lid use the same per-wall depth as their matching
  // bottom lock tab, so left/right stay symmetrical top-to-bottom.
  const addSideDust = (parent: PanelNode, wall: FlapWall, label: string) => {
    const h = depths[wall];
    if (h <= 0) return;
    attach(parent, "top", 0, makePanel({ name: `Lid Side Dust (${label})`, face: `flap-top-${wall}`, w: W, h, outline: dustFlap(W, h), foldAngle: TOP_FOLD, ...PHASE_INNER }));
  };
  addSideDust(side1, "left", "Left");
  addSideDust(side2, "right", "Right");

  // Bottom: auto-lock style tabs.
  const addLock = (parent: PanelNode, wall: FlapWall, label: string, phase: typeof PHASE_INNER) => {
    const h = depths[wall];
    if (h <= 0) return;
    attach(parent, "bottom", 0, makePanel({ name: `Bottom Lock (${label})`, face: `flap-bottom-${wall}`, w: parent.w, h, outline: lockTab(parent.w, h), foldAngle: BOTTOM_FOLD, ...phase }));
  };
  addLock(front, "front", "Front", PHASE_OUTER);
  addLock(side1, "left", "Left", PHASE_INNER);
  addLock(back, "back", "Back", PHASE_OUTER);
  addLock(side2, "right", "Right", PHASE_INNER);

  return front;
}

// ---------------------------------------------------------------------------
// 2e. Card Deck Box (Lock Lid) — from the reference card-deck drawing.
//     Strip order matches the drawing: Side(W), Front(L), Side(W), Back(L),
//     Glue(18). Per wall (top & bottom mirrored):
//       - Side dust flaps are L/2 deep (35 on the 70mm deck) so the two meet
//         exactly in the middle under the lid (35 + 35 = 70).
//       - The BACK inner flap is short (~W-6 = 18) so it folds in first and
//         stops clear of the cards.
//       - The FRONT flap is the LID: exactly W deep (24) so it closes flush
//         over the top of the cards. Not glued — it can be re-opened.
//       - The glue panel carries its own small LOCK flap (drawing's flap 5,
//         same depth as the back flap) that folds inward and sits UNDER the
//         lid's leading edge, locking it shut.
// ---------------------------------------------------------------------------
function buildCardDeckLockLid(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const glue = dims.endFlapRight ?? 18;
  const depths = resolveFlaps(dims, {
    left: L / 2,
    right: L / 2,
    front: W,
    back: Math.max(8, W - 6),
  });
  // The lock flap (drawing's flap 5) mirrors the back inner flap's depth so the
  // two always sit at the same level under the lid (18mm in the drawing).
  const lockDepth = depths.back;

  // STRICTLY SEQUENTIAL fold windows: each layer of the closure finishes folding
  // completely before the next one starts, so the animation never shows a flap
  // closing onto a layer that is itself still moving. Order matches how you'd
  // actually close the box: form the tube, fold the side dust flaps all the way
  // in, then the short back flap and the lock flap onto them, and the lid last.
  const SEQ_TUBE = { foldStart: 0, foldEnd: 0.3 };
  const SEQ_DUST = { foldStart: 0.3, foldEnd: 0.55 };
  const SEQ_INNER = { foldStart: 0.55, foldEnd: 0.78 };
  const SEQ_LID = { foldStart: 0.78, foldEnd: 1 };

  // Tube in the drawing's own strip order (root is the LEFT side wall). Same
  // TUBE_FOLD winding convention as buildTube, so outsides still face out.
  const side1 = makePanel({ name: "Side (Left)", face: "left", w: W, h: H, foldAngle: 0, hinged: false });
  const front = attach(side1, "right", 0, makePanel({ name: "Front", face: "front", w: L, h: H, foldAngle: TUBE_FOLD, ...SEQ_TUBE }));
  const side2 = attach(front, "right", 0, makePanel({ name: "Side (Right)", face: "right", w: W, h: H, foldAngle: TUBE_FOLD, ...SEQ_TUBE }));
  const back = attach(side2, "right", 0, makePanel({ name: "Back", face: "back", w: L, h: H, foldAngle: TUBE_FOLD, ...SEQ_TUBE }));
  const gluePanel =
    glue > 0 ? attach(back, "right", 0, makePanel({ name: "Glue Flap", face: "glue", w: glue, h: H, foldAngle: TUBE_FOLD, ...SEQ_TUBE })) : null;

  for (const edge of ["top", "bottom"] as const) {
    const foldAngle = edge === "top" ? TOP_FOLD : BOTTOM_FOLD;
    const cap = edge === "top" ? "Top" : "Bottom";
    const add = (parent: PanelNode, wall: FlapWall, label: string, h: number, phase: typeof PHASE_INNER) => {
      if (h <= 0) return;
      attach(parent, edge, 0, makePanel({ name: `${cap} ${label}`, face: `flap-${edge}-${wall}`, w: parent.w, h, foldAngle, ...phase }));
    };
    // Dust flaps + short back flap close first; the lid covers everything last.
    add(side1, "left", "Dust Flap (Left)", depths.left, SEQ_DUST);
    add(side2, "right", "Dust Flap (Right)", depths.right, SEQ_DUST);
    add(back, "back", "Inner Flap (Back)", depths.back, SEQ_INNER);
    add(front, "front", "Lid (Front)", depths.front, SEQ_LID);
    if (gluePanel && lockDepth > 0) {
      // Drawing's flap 5: hinges off the glue panel, folds inward together with the
      // back inner flap (after the dust flaps are fully closed), and ends up under the lid's edge as the lock. After the
      // tube's four quarter-turns the glue panel is parallel to the root wall,
      // so the same TOP_FOLD/BOTTOM_FOLD sign folds this flap inward too.
      attach(gluePanel, edge, 0, makePanel({ name: `${cap} Lock Flap`, face: "glue", w: gluePanel.w, h: lockDepth, foldAngle, ...SEQ_INNER }));
    }
  }

  return side1;
}

// ---------------------------------------------------------------------------
// Shared helpers for the extended catalog (12 commercial styles below).
// ---------------------------------------------------------------------------

/** Tuck-end style closure on one edge: tuck flaps front/back, dust flaps on the sides. */
function attachTuckFlaps(edge: "top" | "bottom", tube: ReturnType<typeof buildTube>, depths: Record<FlapWall, number>) {
  const foldAngle = edge === "top" ? TOP_FOLD : BOTTOM_FOLD;
  for (const [parent, wall] of [
    [tube.front, "front"],
    [tube.side1, "left"],
    [tube.back, "back"],
    [tube.side2, "right"],
  ] as [PanelNode, FlapWall][]) {
    const h = depths[wall];
    if (h <= 0) continue;
    const isSide = wall === "left" || wall === "right";
    attach(parent, edge, 0, makePanel({
      name: `${edge} ${isSide ? "dust" : "tuck"} (${wall})`,
      face: `flap-${edge}-${wall}`,
      w: parent.w,
      h,
      outline: isSide ? dustFlap(parent.w, h) : tuckFlap(parent.w, h),
      foldAngle,
      ...(isSide ? PHASE_INNER : PHASE_OUTER),
    }));
  }
}

/** Side dust flaps that tuck under a flip lid. */
function attachLidDust(tube: ReturnType<typeof buildTube>, depth: number) {
  for (const [parent, wall] of [[tube.side1, "left"], [tube.side2, "right"]] as [PanelNode, FlapWall][]) {
    if (depth <= 0) continue;
    attach(parent, "top", 0, makePanel({
      name: `Lid dust (${wall})`,
      face: `flap-top-${wall}`,
      w: parent.w,
      h: depth,
      outline: dustFlap(parent.w, depth),
      foldAngle: TOP_FOLD,
      ...PHASE_INNER,
    }));
  }
}

// ---------------------------------------------------------------------------
// 4. Book-style magnetic gift box — hinged lid opens like a book cover.
// ---------------------------------------------------------------------------
function buildBookMagnetic(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  attachLidDust(tube, Math.min(W * 0.45, H * 0.85));
  const lid = attach(tube.back, "top", 0, makePanel({ name: "Book Lid", face: "top", w: L, h: W, foldAngle: TOP_FOLD, foldStart: 0.55, foldEnd: 0.85 }));
  attach(lid, "top", 0, makePanel({ name: "Magnetic Skirt", face: "flap-top-back", w: L, h: H * 0.92, foldAngle: TOP_FOLD, foldStart: 0.85, foldEnd: 1 }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 5. Shoulder (neck) box — base with an inner neck step, cap slips over it.
// ---------------------------------------------------------------------------
function buildShoulderBox(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const Hb = H * 0.55;
  const Hn = H * 0.45;
  const tube = buildTube({ ...dims, height: Hb });
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  const walls = [tube.front, tube.side1, tube.back, tube.side2];
  const necks = walls.map((wall, i) =>
    attach(wall, "top", 2, makePanel({ name: `Shoulder Neck ${i + 1}`, face: "inner-neck", w: wall.w - 4, h: Hn, foldAngle: 0, isInside: true })),
  );
  const lid = attach(necks[2], "top", -1, makePanel({ name: "Cap Lid", face: "top", w: L - 2, h: W - 2, foldAngle: TOP_FOLD, foldStart: 0.55, foldEnd: 0.85 }));
  const skirtH = Hn + 10;
  attach(lid, "top", 0, makePanel({ name: "Cap Front Skirt", face: "flap-top-back", w: L - 2, h: skirtH, foldAngle: TOP_FOLD, foldStart: 0.85, foldEnd: 1 }));
  attach(lid, "right", 0, makePanel({ name: "Cap Right Skirt", face: "flap-top-right", w: skirtH, h: W - 2, foldAngle: TUBE_FOLD, foldStart: 0.85, foldEnd: 1 }));
  attach(lid, "left", 0, makePanel({ name: "Cap Left Skirt", face: "flap-top-left", w: skirtH, h: W - 2, foldAngle: -TUBE_FOLD, foldStart: 0.85, foldEnd: 1 }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 6. Hang-tab tuck carton — euro-slot display tab extends the back panel.
// ---------------------------------------------------------------------------
function euroSlot(cx: number, cy: number, w: number, h: number): Point[] {
  const r = w / 2;
  const pts: Point[] = [];
  for (let i = 0; i <= 8; i++) {
    const a = (Math.PI * i) / 8;
    pts.push([cx + r * Math.cos(a), cy + h - r + r * Math.sin(a)]);
  }
  pts.push([cx - r, cy], [cx + r, cy]);
  return pts;
}

function buildHangTabTuck(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  const tuck = W * 0.55;
  attachTuckFlaps("bottom", tube, resolveFlaps(dims, { front: tuck, back: tuck, left: tuck * 0.85, right: tuck * 0.85 }));
  // Top closes from the FRONT so the back stays free for the hang tab.
  const topTuck = W * 0.9;
  attach(tube.front, "top", 0, makePanel({ name: "Top Tuck (Front)", face: "flap-top-front", w: L, h: topTuck, outline: tuckFlap(L, topTuck), foldAngle: TOP_FOLD, ...PHASE_OUTER }));
  attachLidDust(tube, tuck * 0.85);
  const tabH = Math.max(24, H * 0.16);
  const slotW = Math.min(26, L * 0.4);
  const slotH = slotW * 0.75;
  attach(tube.back, "top", 0, makePanel({
    name: "Hang Tab",
    face: "tab-hang",
    w: L,
    h: tabH,
    foldAngle: 0,
    holes: [euroSlot(L / 2, tabH * 0.5 - slotH / 2, slotW, slotH)],
  }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 7. Window tuck carton — die-cut viewing window on the front panel.
// ---------------------------------------------------------------------------
function buildWindowTuck(dims: BoxDimensions): PanelNode {
  const root = buildTuckEndCarton(dims);
  const { length: L, height: H } = dims;
  const x0 = L * 0.18, x1 = L * 0.82, y0 = H * 0.22, y1 = H * 0.74;
  const r = Math.min(6, (x1 - x0) * 0.12);
  root.holes = [[
    [x0 + r, y0], [x1 - r, y0], [x1, y0 + r], [x1, y1 - r],
    [x1 - r, y1], [x0 + r, y1], [x0, y1 - r], [x0, y0 + r],
  ]];
  return root;
}

// ---------------------------------------------------------------------------
// 8. Double-wall tuck carton — side walls fold back inside as crash rims.
// ---------------------------------------------------------------------------
function buildDoubleWallTuck(dims: BoxDimensions): PanelNode {
  const { width: W, height: H } = dims;
  const tube = buildTube(dims);
  const tuck = W * 0.55;
  attachTuckFlaps("bottom", tube, resolveFlaps(dims, { front: tuck, back: tuck, left: tuck * 0.85, right: tuck * 0.85 }));
  // Top: only front/back tucks — the side tops carry the inner rims instead.
  for (const [parent, wall] of [[tube.front, "front"], [tube.back, "back"]] as [PanelNode, FlapWall][]) {
    attach(parent, "top", 0, makePanel({ name: `Top Tuck (${wall})`, face: `flap-top-${wall}`, w: parent.w, h: tuck, outline: tuckFlap(parent.w, tuck), foldAngle: TOP_FOLD, ...PHASE_OUTER }));
  }
  const rimH = H * 0.8;
  // Just short of 180° so the rim leans a hair inward instead of z-fighting the wall.
  const rimAngle = -(Math.PI - 0.08);
  attach(tube.side1, "top", 0, makePanel({ name: "Inner Rim (Left)", face: "inner-rim", w: W, h: rimH, foldAngle: rimAngle, isInside: true, ...PHASE_INNER }));
  attach(tube.side2, "top", 0, makePanel({ name: "Inner Rim (Right)", face: "inner-rim", w: W, h: rimH, foldAngle: rimAngle, isInside: true, ...PHASE_INNER }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 9. Pizza-style flip lid — beveled one-piece lid with a tuck skirt.
// ---------------------------------------------------------------------------
function buildPizzaFlip(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  attachLidDust(tube, Math.min(W * 0.35, H * 0.8));
  const b = Math.min(18, W * 0.08);
  const lid = attach(tube.back, "top", 0, makePanel({
    name: "Flip Lid",
    face: "top",
    w: L,
    h: W,
    outline: [[0, 0], [L, 0], [L, W - b], [L - b, W], [b, W], [0, W - b]],
    foldAngle: TOP_FOLD,
    foldStart: 0.55,
    foldEnd: 0.85,
  }));
  const skirtH = H * 0.9;
  attach(lid, "top", b, makePanel({ name: "Lid Tuck", face: "flap-top-back", w: L - 2 * b, h: skirtH, outline: tuckFlap(L - 2 * b, skirtH), foldAngle: TOP_FOLD, foldStart: 0.85, foldEnd: 1 }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 10/11. Sloped display tray — tall back board, low front wall, angled sides.
// ---------------------------------------------------------------------------
function buildSlopedTray(dims: BoxDimensions, frontHeight: number): PanelNode {
  const { length: L, width: W, height: Hs } = dims;
  const Hf = frontHeight;
  const glue = dims.endFlapRight ?? Math.max(16, W * 0.4);
  const board = makePanel({ name: "Display Board", face: "front", w: L, h: Hs, foldAngle: 0, hinged: false });
  const side1 = attach(board, "right", 0, makePanel({ name: "Sloped Side (Left)", face: "left", w: W, h: Hs, outline: [[0, 0], [W, 0], [W, Hf], [0, Hs]], foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  const low = attach(side1, "right", 0, makePanel({ name: "Low Front Wall", face: "back", w: L, h: Hf, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  const side2 = attach(low, "right", 0, makePanel({ name: "Sloped Side (Right)", face: "right", w: W, h: Hs, outline: [[0, 0], [W, 0], [W, Hs], [0, Hf]], foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  attach(side2, "right", 0, makePanel({ name: "Glue Flap", face: "glue", w: glue, h: Hs, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  const minor = Math.max(8, L / 2 - 1);
  const major = Math.max(8, W - 6);
  const addBottom = (parent: PanelNode, wall: FlapWall, h: number, phase: typeof PHASE_INNER) =>
    attach(parent, "bottom", 0, makePanel({ name: `Bottom Flap (${wall})`, face: `flap-bottom-${wall}`, w: parent.w, h, foldAngle: BOTTOM_FOLD, ...phase }));
  addBottom(side1, "left", minor, PHASE_INNER);
  addBottom(side2, "right", minor, PHASE_INNER);
  addBottom(board, "front", major, PHASE_OUTER);
  addBottom(low, "back", major, PHASE_OUTER);
  return board;
}

// ---------------------------------------------------------------------------
// 12. FOL — full overlap slotted container, major flaps cover the whole top.
// ---------------------------------------------------------------------------
function buildFOL(dims: BoxDimensions): PanelNode {
  const { length: L, width: W } = dims;
  const tube = buildTube(dims);
  const depths = resolveFlaps(dims, { front: W, back: W, left: L / 2, right: L / 2 });
  attachRSCFlaps("top", tube, depths);
  attachRSCFlaps("bottom", tube, depths);
  return tube.front;
}

// ---------------------------------------------------------------------------
// 13. Five-panel folder — long wrap for tubes/lamps/keyboards. The strip wraps
//      via TOP hinges; end flaps close both ends from the left/right edges.
// ---------------------------------------------------------------------------
function buildFivePanelFolder(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const root = makePanel({ name: "Wrap Panel A", face: "front", w: L, h: H, foldAngle: 0, hinged: false });
  const top = attach(root, "top", 0, makePanel({ name: "Wrap Panel B (Top)", face: "top", w: L, h: W, foldAngle: TOP_FOLD, ...PHASE_TUBE }));
  const back = attach(top, "top", 0, makePanel({ name: "Wrap Panel C", face: "back", w: L, h: H, foldAngle: TOP_FOLD, ...PHASE_TUBE }));
  const bottom = attach(back, "top", 0, makePanel({ name: "Wrap Panel D (Bottom)", face: "bottom", w: L, h: W, foldAngle: TOP_FOLD, ...PHASE_TUBE }));
  attach(bottom, "top", 0, makePanel({ name: "Wrap Glue Tab", face: "glue", w: L, h: Math.min(Math.max(12, W * 0.35), H * 0.8), foldAngle: TOP_FOLD, ...PHASE_TUBE }));
  const minor = W * 0.5;
  const ends: [PanelNode, number, boolean][] = [[root, minor, false], [top, H * 0.6, true], [back, minor, false], [bottom, H * 0.6, true]];
  for (const [panel, depth, isDust] of ends) {
    for (const edge of ["left", "right"] as const) {
      attach(panel, edge, 0, makePanel({
        name: `End Flap (${edge})`,
        face: `flap-top-${edge}`,
        w: depth,
        h: panel.h,
        outline: isDust ? dustFlap(depth, panel.h) : rect(depth, panel.h),
        foldAngle: edge === "right" ? TUBE_FOLD : -TUBE_FOLD,
        ...(isDust ? PHASE_OUTER : PHASE_INNER),
      }));
    }
  }
  return root;
}

// ---------------------------------------------------------------------------
// 14. Telescope mailer — shallow tray with a deep cap (single-tree rendition:
//      the cap stays hinged at the back and skirts three sides).
// ---------------------------------------------------------------------------
function buildTelescopeTray(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  const lid = attach(tube.back, "top", 0, makePanel({ name: "Telescope Cap", face: "top", w: L, h: W, foldAngle: TOP_FOLD, foldStart: 0.55, foldEnd: 0.85 }));
  const skirtH = H * 0.95;
  attach(lid, "top", 0, makePanel({ name: "Cap Front Skirt", face: "flap-top-back", w: L, h: skirtH, foldAngle: TOP_FOLD, foldStart: 0.85, foldEnd: 1 }));
  attach(lid, "right", 0, makePanel({ name: "Cap Right Skirt", face: "flap-top-right", w: skirtH, h: W, foldAngle: TUBE_FOLD, foldStart: 0.85, foldEnd: 1 }));
  attach(lid, "left", 0, makePanel({ name: "Cap Left Skirt", face: "flap-top-left", w: skirtH, h: W, foldAngle: -TUBE_FOLD, foldStart: 0.85, foldEnd: 1 }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 15. Mini gable box — pentagon sides, pitched roofs, twin upright handles.
// ---------------------------------------------------------------------------
function buildGableMini(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const rise = W * 0.35;
  const glue = dims.endFlapRight ?? Math.max(14, W * 0.35);
  const pentagon: Point[] = [[0, 0], [W, 0], [W, H], [W / 2, H + rise], [0, H]];
  const front = makePanel({ name: "Front", face: "front", w: L, h: H, foldAngle: 0, hinged: false });
  const side1 = attach(front, "right", 0, makePanel({ name: "Gable Side (Left)", face: "left", w: W, h: H + rise, outline: pentagon, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  const back = attach(side1, "right", 0, makePanel({ name: "Back", face: "back", w: L, h: H, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  const side2 = attach(back, "right", 0, makePanel({ name: "Gable Side (Right)", face: "right", w: W, h: H + rise, outline: pentagon, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  attach(side2, "right", 0, makePanel({ name: "Glue Flap", face: "glue", w: glue, h: H, foldAngle: TUBE_FOLD, ...PHASE_TUBE }));
  const beta = Math.atan2(rise, W / 2);
  const roofDepth = Math.hypot(W / 2, rise);
  const roofAngle = -(Math.PI / 2 - beta);
  const handleH = rise * 0.55 + 8;
  const roofPhase = { foldStart: 0.4, foldEnd: 0.7 };
  const roofF = attach(front, "top", 0, makePanel({ name: "Roof (Front)", face: "roof-front", w: L, h: roofDepth, foldAngle: roofAngle, ...roofPhase }));
  const roofB = attach(back, "top", 0, makePanel({ name: "Roof (Back)", face: "roof-back", w: L, h: roofDepth, foldAngle: roofAngle, ...roofPhase }));
  attach(roofF, "top", L * 0.3, makePanel({ name: "Handle (Front)", face: "tab-handle", w: L * 0.4, h: handleH, foldAngle: -roofAngle, foldStart: 0.7, foldEnd: 1 }));
  // A hair past vertical so the two handles don't z-fight at the ridge.
  attach(roofB, "top", L * 0.3, makePanel({ name: "Handle (Back)", face: "tab-handle", w: L * 0.4, h: handleH, foldAngle: -roofAngle + 0.06, foldStart: 0.7, foldEnd: 1 }));
  const tuck = W * 0.55;
  attachTuckFlaps("bottom", { front, side1, back, side2 }, resolveFlaps(dims, { front: tuck, back: tuck, left: tuck * 0.85, right: tuck * 0.85 }));
  return front;
}

// ---------------------------------------------------------------------------
// Shared helpers for batch-1 commercial styles.
// ---------------------------------------------------------------------------

/** Front-panel outline with a semicircular thumb notch centered on the TOP edge. */
function thumbNotch(w: number, h: number, r: number): Point[] {
  const cx = w / 2;
  const pts: Point[] = [[0, 0], [w, 0], [w, h], [cx + r, h]];
  for (let i = 0; i <= 12; i++) {
    const a = (Math.PI * i) / 12;
    pts.push([cx + r * Math.cos(a), h - r * Math.sin(a)]);
  }
  pts.push([0, h]);
  return pts;
}

/** Closed circular cut-out (bottle necks, pull holes) as a 24-gon. */
function circleHole(cx: number, cy: number, r: number): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (Math.PI * 2 * i) / 24;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/** Depth-first search for the first panel with a given face role. */
function findByFace(node: PanelNode, face: FaceRole): PanelNode | null {
  if (node.face === face) return node;
  for (const child of node.children) {
    const hit = findByFace(child, face);
    if (hit) return hit;
  }
  return null;
}

function roundedWindow(x0: number, y0: number, x1: number, y1: number): Point[] {
  const r = Math.min(6, (x1 - x0) * 0.12);
  return [
    [x0 + r, y0], [x1 - r, y0], [x1, y0 + r], [x1, y1 - r],
    [x1 - r, y1], [x0 + r, y1], [x0, y1 - r], [x0, y0 + r],
  ];
}

// ---------------------------------------------------------------------------
// 16. Double-door gift box — two lids swing in from the side walls and meet.
// ---------------------------------------------------------------------------
function buildDoubleDoorGift(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  for (const [parent, wall, sign] of [[tube.side1, "left", 0], [tube.side2, "right", 0.06]] as [PanelNode, FlapWall, number][]) {
    const door = attach(parent, "top", 0, makePanel({ name: `Door Lid (${wall})`, face: "top", w: W, h: L / 2, foldAngle: TOP_FOLD, foldStart: 0.55, foldEnd: 0.85 }));
    attach(door, "top", 0, makePanel({ name: `Door Lip (${wall})`, face: "flap-top-front", w: W, h: Math.min(14, H * 0.25), foldAngle: TOP_FOLD - sign, foldStart: 0.85, foldEnd: 1 }));
  }
  return tube.front;
}

// ---------------------------------------------------------------------------
// 17. Drawer-ribbon gift box — thumb-notched sleeve with a pull-tab inner box.
// ---------------------------------------------------------------------------
function buildDrawerRibbon(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  tube.front.outline = thumbNotch(L, H, Math.min(14, H * 0.32));
  const floor = attach(tube.front, "bottom", 0, makePanel({ name: "Drawer Floor", face: "bottom", w: L, h: W, foldAngle: BOTTOM_FOLD, isInside: true, ...PHASE_INNER }));
  const inner = attach(floor, "top", 0, makePanel({ name: "Drawer Back", face: "inner-drawer", w: L, h: H * 0.82, foldAngle: BOTTOM_FOLD, isInside: true, ...PHASE_OUTER }));
  attach(inner, "top", L * 0.35, makePanel({ name: "Pull Tab", face: "tab-handle", w: L * 0.3, h: 16, foldAngle: 0, foldStart: 0.85, foldEnd: 1 }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 18. Window sleeve — open-ended drawer sleeve with a centered viewing window.
// ---------------------------------------------------------------------------
function buildWindowSleeve(dims: BoxDimensions): PanelNode {
  const { length: L, height: H } = dims;
  const tube = buildTube(dims);
  tube.front.holes = [roundedWindow(L * 0.2, H * 0.25, L * 0.8, H * 0.75)];
  return tube.front;
}

// ---------------------------------------------------------------------------
// 19. Reverse tuck lock — top tucks from the back, bottom from the front.
// ---------------------------------------------------------------------------
function buildReverseTuckLock(dims: BoxDimensions): PanelNode {
  const { width: W } = dims;
  const tube = buildTube(dims);
  const tuck = W * 0.55;
  attachTuckFlaps("top", tube, resolveFlaps(dims, { front: 0, back: tuck, left: tuck * 0.85, right: tuck * 0.85 }));
  attachTuckFlaps("bottom", tube, resolveFlaps(dims, { front: tuck, back: 0, left: tuck * 0.85, right: tuck * 0.85 }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 20. Crash-lock bottom — tuck top with 1-2-3 interlocking bottom tabs.
// ---------------------------------------------------------------------------
function buildCrashLockBottom(dims: BoxDimensions): PanelNode {
  const { width: W } = dims;
  const tube = buildTube(dims);
  const tuck = W * 0.55;
  attachTuckFlaps("top", tube, resolveFlaps(dims, { front: tuck, back: tuck, left: tuck * 0.85, right: tuck * 0.85 }));
  const depths = resolveFlaps(dims, rscFlapDefaults(dims));
  for (const [parent, wall, phase] of [
    [tube.side1, "left", PHASE_INNER],
    [tube.side2, "right", PHASE_INNER],
    [tube.front, "front", PHASE_OUTER],
    [tube.back, "back", PHASE_OUTER],
  ] as [PanelNode, FlapWall, typeof PHASE_INNER][]) {
    const h = depths[wall];
    if (h <= 0) continue;
    attach(parent, "bottom", 0, makePanel({ name: `Crash Lock (${wall})`, face: `flap-bottom-${wall}`, w: parent.w, h, outline: lockTab(parent.w, h), foldAngle: BOTTOM_FOLD, ...phase }));
  }
  return tube.front;
}

// ---------------------------------------------------------------------------
// 21. Dispenser tuck — retail tuck carton with a bottom-front tear-out.
// ---------------------------------------------------------------------------
function buildDispenserTuck(dims: BoxDimensions): PanelNode {
  const { length: L, height: H } = dims;
  const root = buildTuckEndCarton(dims);
  root.holes = [roundedWindow(L * 0.1, H * 0.06, L * 0.55, H * 0.2)];
  return root;
}

// ---------------------------------------------------------------------------
// 22. Bottle-neck carton — tuck lid plus an inner collar that centres a bottle.
// ---------------------------------------------------------------------------
function buildBottleNeckCarton(dims: BoxDimensions): PanelNode {
  const { length: L, width: W } = dims;
  const tube = buildTube(dims);
  const tuck = W * 0.55;
  attachTuckFlaps("bottom", tube, resolveFlaps(dims, { front: tuck, back: tuck, left: tuck * 0.85, right: tuck * 0.85 }));
  attach(tube.back, "top", 0, makePanel({
    name: "Neck Insert",
    face: "inner-neck",
    w: L,
    h: W,
    foldAngle: TOP_FOLD,
    isInside: true,
    ...PHASE_INNER,
    holes: [circleHole(L / 2, W / 2, Math.min(L, W) * 0.26)],
  }));
  attach(tube.front, "top", 0, makePanel({ name: "Top Tuck", face: "flap-top-front", w: L, h: tuck, outline: tuckFlap(L, tuck), foldAngle: TOP_FOLD, ...PHASE_OUTER }));
  return tube.front;
}

// ---------------------------------------------------------------------------
// 23. Side-window carton — front AND right side viewing windows.
// ---------------------------------------------------------------------------
function buildSideWindowCarton(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const root = buildTuckEndCarton(dims);
  root.holes = [roundedWindow(L * 0.16, H * 0.24, L * 0.84, H * 0.76)];
  const side = findByFace(root, "right");
  if (side) side.holes = [roundedWindow(W * 0.16, H * 0.24, W * 0.84, H * 0.76)];
  return root;
}

// ---------------------------------------------------------------------------
// 24. Card tuck thumb — re-openable deck box with a thumb notch on the front.
// ---------------------------------------------------------------------------
function buildCardTuckThumb(dims: BoxDimensions): PanelNode {
  const root = buildCardDeckLockLid(dims);
  const front = findByFace(root, "front");
  if (front) front.outline = thumbNotch(front.w, front.h, Math.min(9, front.h * 0.1));
  return root;
}

// ---------------------------------------------------------------------------
// Batch-2 builders: mailers, trays, shippers, dividers.
// ---------------------------------------------------------------------------

/** Round-ended cherry lock tab (semicircular nose on a straight stem). */
function cherryTab(w: number, h: number): Point[] {
  const r = w / 2;
  const pts: Point[] = [[0, 0], [w, 0], [w, h - r]];
  for (let i = 0; i <= 12; i++) {
    const a = (Math.PI * i) / 12;
    pts.push([w / 2 + r * Math.cos(a), h - r + r * Math.sin(a)]);
  }
  return pts;
}

/** Shared flip-lid body for the two lock-front mailer variants. */
function buildLockFrontMailer(dims: BoxDimensions): { lid: PanelNode; root: PanelNode } {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  attachLidDust(tube, Math.min(W * 0.45, H * 0.85));
  const lid = attach(tube.back, "top", 0, makePanel({ name: "Mailer Lid", face: "top", w: L, h: W, foldAngle: TOP_FOLD, foldStart: 0.55, foldEnd: 0.85 }));
  return { lid, root: tube.front };
}

/** Mailer with front lock tabs: one wide tab, or two half-width tabs. */
function buildMailerFrontLock(dims: BoxDimensions): PanelNode {
  const { length: L, height: H } = dims;
  const { lid, root } = buildLockFrontMailer(dims);
  for (const off of [0, L / 2]) {
    attach(lid, "top", off, makePanel({ name: "Front Lock Tab", face: "flap-top-back", w: L / 2, h: H * 0.9, outline: lockTab(L / 2, H * 0.9), foldAngle: TOP_FOLD, foldStart: 0.85, foldEnd: 1 }));
  }
  return root;
}

function buildMailerCherryLock(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const { lid, root } = buildLockFrontMailer(dims);
  const skirt = attach(lid, "top", 0, makePanel({ name: "Front Skirt", face: "flap-top-back", w: L, h: H * 0.55, foldAngle: TOP_FOLD, foldStart: 0.85, foldEnd: 1 }));
  const h = Math.min(W * 0.4, H * 0.28, 26), w = Math.min(L * 0.3, 40, h * 1.6);
  attach(skirt, "top", (L - w) / 2, makePanel({ name: "Cherry Lock", face: "flap-top-front", w, h, outline: cherryTab(w, h), foldAngle: 0, foldStart: 0.85, foldEnd: 1 }));
  return root;
}

/** Open tray whose four walls roll back inside as double-thickness rims. */
function buildRollEndTray(dims: BoxDimensions): PanelNode {
  const { height: H } = dims;
  const root = buildOpenTray(dims);
  const rimAngle = -(Math.PI - 0.08);
  const walls = [findByFace(root, "front"), findByFace(root, "left"), findByFace(root, "back"), findByFace(root, "right")];
  for (const wall of walls) {
    if (!wall) continue;
    attach(wall, "top", 0, makePanel({ name: "Roll Rim", face: "inner-rim", w: wall.w, h: H * 0.75, foldAngle: rimAngle, isInside: true, ...PHASE_INNER }));
  }
  return root;
}

/** Tray with a shallow band cap (skirt covers only the upper half). */
function buildSleeveTrayCombo(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  const lid = attach(tube.back, "top", 0, makePanel({ name: "Band Cap", face: "top", w: L, h: W, foldAngle: TOP_FOLD, foldStart: 0.55, foldEnd: 0.85 }));
  const skirtH = H * 0.55;
  attach(lid, "top", 0, makePanel({ name: "Band Front", face: "flap-top-back", w: L, h: skirtH, foldAngle: TOP_FOLD, foldStart: 0.85, foldEnd: 1 }));
  attach(lid, "right", 0, makePanel({ name: "Band Right", face: "flap-top-right", w: skirtH, h: W, foldAngle: TUBE_FOLD, foldStart: 0.85, foldEnd: 1 }));
  attach(lid, "left", 0, makePanel({ name: "Band Left", face: "flap-top-left", w: skirtH, h: W, foldAngle: -TUBE_FOLD, foldStart: 0.85, foldEnd: 1 }));
  return tube.front;
}

/** Partial-overlap (CSS-style) shipper: major flaps cover 3/4 of the span. */
function buildCssOverlap(dims: BoxDimensions): PanelNode {
  const { length: L, width: W } = dims;
  const tube = buildTube(dims);
  const depths = resolveFlaps(dims, { front: W * 0.75, back: W * 0.75, left: L / 2, right: L / 2 });
  attachRSCFlaps("top", tube, depths);
  attachRSCFlaps("bottom", tube, depths);
  return tube.front;
}

/** Snap-bottom shipper: RSC top, 1-2-3 lock bottom. */
function buildSnapBottomShipper(dims: BoxDimensions): PanelNode {
  const tube = buildTube(dims);
  attachRSCFlaps("top", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  const depths = resolveFlaps(dims, rscFlapDefaults(dims));
  for (const [parent, wall, phase] of [
    [tube.side1, "left", PHASE_INNER],
    [tube.side2, "right", PHASE_INNER],
    [tube.front, "front", PHASE_OUTER],
    [tube.back, "back", PHASE_OUTER],
  ] as [PanelNode, FlapWall, typeof PHASE_INNER][]) {
    const h = depths[wall];
    if (h <= 0) continue;
    attach(parent, "bottom", 0, makePanel({ name: `Snap Lock (${wall})`, face: `flap-bottom-${wall}`, w: parent.w, h, outline: lockTab(parent.w, h), foldAngle: BOTTOM_FOLD, ...phase }));
  }
  return tube.front;
}

/**
 * Four-cell divider shipper. All four bottom flaps reach the sheet center
 * (depths W/2 on front/back, L/2 on sides). Two vertical partitions rise from
 * the flaps' center edges: one at x=L/2 (from the side flap), one at z=-W/2
 * (from the front flap), forming a real cross grid inside the closed box.
 */
function buildDivider4Cell(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  const depths: Record<FlapWall, number> = { front: W / 2, back: W / 2, left: L / 2, right: L / 2 };
  const flaps = {} as Record<FlapWall, PanelNode>;
  for (const [parent, wall] of [
    [tube.front, "front"],
    [tube.side1, "left"],
    [tube.back, "back"],
    [tube.side2, "right"],
  ] as [PanelNode, FlapWall][]) {
    flaps[wall] = attach(parent, "bottom", 0, makePanel({ name: `Bottom Flap (${wall})`, face: `flap-bottom-${wall}`, w: parent.w, h: depths[wall], foldAngle: BOTTOM_FOLD, ...PHASE_INNER }));
  }
  attach(flaps.front, "top", 0, makePanel({ name: "Divider X", face: "divider-x", w: L, h: H * 0.75, foldAngle: Math.PI / 2, isInside: true, ...PHASE_OUTER }));
  attach(flaps.left, "top", 0, makePanel({ name: "Divider Z", face: "divider-z", w: W, h: H * 0.75, foldAngle: Math.PI / 2, isInside: true, ...PHASE_OUTER }));
  attachRSCFlaps("top", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  return tube.front;
}

// ---------------------------------------------------------------------------
// Batch-3 builders: shaped and specialty styles.
// ---------------------------------------------------------------------------

/** Trapezoid prism — four walls taper inward toward the open top. */
function buildTrapezoidPrism(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  const t = L * 0.15, s = W * 0.15;
  tube.front.outline = [[0, 0], [L, 0], [L - t, H], [t, H]];
  tube.back.outline = [[0, 0], [L, 0], [L - t, H], [t, H]];
  tube.side1.outline = [[0, 0], [W, 0], [W - s, H], [s, H]];
  tube.side2.outline = [[0, 0], [W, 0], [W - s, H], [s, H]];
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  return tube.front;
}

/** Arced free edge for pillow-box end flaps (the body panels stay rectangular). */
function pillowFlapOutline(w: number, h: number, rise: number): Point[] {
  const pts: Point[] = [[0, 0], [w, 0], [w, h]];
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    pts.push([w - w * t, h + rise * Math.sin(Math.PI * t)]);
  }
  return pts;
}

function buildPillowGift(dims: BoxDimensions): PanelNode {
  const { length: L, width: W } = dims;
  const tube = buildTube(dims);
  const tuck = W * 0.55;
  attachTuckFlaps("top", tube, resolveFlaps(dims, { front: tuck, back: tuck, left: tuck * 0.85, right: tuck * 0.85 }));
  attachTuckFlaps("bottom", tube, resolveFlaps(dims, { front: tuck, back: tuck, left: tuck * 0.85, right: tuck * 0.85 }));
  void L;
  for (const wall of [tube.front, tube.back]) {
    for (const child of wall.children) {
      if (child.face.startsWith("flap-")) child.outline = pillowFlapOutline(child.w, child.h, child.h * 0.45);
    }
  }
  return tube.front;
}

/**
 * Pyramid box — short square tube whose four triangular roof panels lean
 * inward and meet exactly at the apex (L/2, H, -W/2). Each roof's fold angle
 * is derived from the slant geometry rather than a hardcoded constant.
 */
function buildPyramidBox(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const Hb = Math.max(8, H * 0.1);
  const tube = buildTube({ ...dims, height: Hb });
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  const slantX = Math.hypot(H - Hb, L / 2), phiX = Math.atan2(L / 2, H - Hb);
  const slantZ = Math.hypot(H - Hb, W / 2), phiZ = Math.atan2(W / 2, H - Hb);
  const roof = (w: number, slant: number): Point[] => [[0, 0], [w, 0], [w / 2, slant]];
  attach(tube.front, "top", 0, makePanel({ name: "Pyramid Roof (Front)", face: "roof-front", w: L, h: slantX, outline: roof(L, slantX), foldAngle: -phiX, ...PHASE_OUTER }));
  attach(tube.back, "top", 0, makePanel({ name: "Pyramid Roof (Back)", face: "roof-back", w: L, h: slantX, outline: roof(L, slantX), foldAngle: -phiX, ...PHASE_OUTER }));
  attach(tube.side1, "top", 0, makePanel({ name: "Pyramid Roof (Left)", face: "roof-left", w: W, h: slantZ, outline: roof(W, slantZ), foldAngle: -phiZ, ...PHASE_OUTER }));
  attach(tube.side2, "top", 0, makePanel({ name: "Pyramid Roof (Right)", face: "roof-right", w: W, h: slantZ, outline: roof(W, slantZ), foldAngle: -phiZ, ...PHASE_OUTER }));
  return tube.front;
}

/** Stand-up paper tote: folded bottom, inner top rims, twin punched handles. */
function buildPaperToteBag(dims: BoxDimensions): PanelNode {
  const { length: L, width: W, height: H } = dims;
  const tube = buildTube(dims);
  attachRSCFlaps("bottom", tube, resolveFlaps(dims, rscFlapDefaults(dims)));
  const hw = L * 0.36, hh = Math.min(40, H * 0.16);
  for (const [parent, wall, sign] of [[tube.front, "front", 0], [tube.back, "back", 0.05]] as [PanelNode, FlapWall, number][]) {
    attach(parent, "top", (L - hw) / 2, makePanel({ name: `Tote Handle (${wall})`, face: "tab-handle", w: hw, h: hh, foldAngle: sign, holes: [circleHole(hw / 2, hh * 0.55, Math.min(7, hh * 0.22))], ...PHASE_OUTER }));
  }
  for (const wall of [tube.side1, tube.side2]) {
    attach(wall, "top", 2, makePanel({ name: "Top Rim", face: "inner-rim", w: wall.w - 4, h: Math.min(18, H * 0.08), foldAngle: 0, isInside: true }));
  }
  return tube.front;
}

/** Plain open-ended sleeve for small electronics accessories. */
function buildPlainSleeve(dims: BoxDimensions): PanelNode {
  return buildTube(dims).front;
}

/** Flip deck box: magnetic flip lid plus a thumb notch on the front wall. */
function buildCardFlipDeck(dims: BoxDimensions): PanelNode {
  const { length: L, height: H } = dims;
  const root = buildBookMagnetic(dims);
  root.outline = thumbNotch(L, H, Math.min(12, H * 0.15));
  return root;
}

export const BOX_STYLES: BoxStyleDefinition[] = [
  {
    id: "tuck-end",
    label: "Straight Tuck End Carton",
    description: "Classic retail folding carton with tuck flaps top & bottom.",
    defaultDimensions: { length: 100, width: 60, height: 150, endFlapRight: 15 },
    build: buildTuckEndCarton,
  },
  {
    id: "rsc",
    label: "RSC Shipping Box",
    description: "Regular Slotted Container — the standard corrugated shipping box.",
    defaultDimensions: { length: 300, width: 200, height: 200, endFlapRight: 40 },
    build: buildRSC,
  },
  {
    id: "card-deck",
    label: "Card Deck Box (Glued)",
    description: "Glued RSC-style tuck box sized for a deck of cards — minor flaps meet in the middle, major flaps glue down on top.",
    defaultDimensions: { length: 70, width: 24, height: 100, endFlapRight: 18 },
    build: buildRSC,
  },
  {
    id: "card-deck-lock",
    label: "Card Deck Box (Lock Lid)",
    description:
      "Re-openable card deck box: side dust flaps meet in the middle, a short inner back flap, a lid exactly one box-depth deep that closes flush over the cards, and a lock flap on the glue panel that tucks under the lid.",
    defaultDimensions: { length: 70, width: 24, height: 100, endFlapRight: 18 },
    build: buildCardDeckLockLid,
  },
  {
    id: "mailer",
    label: "Mailer Box",
    description: "Tuck-lid mailer box with auto-lock bottom tabs.",
    defaultDimensions: { length: 250, width: 180, height: 80, endFlapRight: 15 },
    build: buildMailer,
  },
  {
    id: "hsc",
    label: "Open Tray (HSC)",
    description: "Half Slotted Container — RSC-style glued bottom, open top. Used on its own as a tray, or as the base under a separate lid.",
    defaultDimensions: { length: 300, width: 200, height: 100, endFlapRight: 40 },
    build: buildOpenTray,
  },
  {
    id: "auto-lock-tray",
    label: "Auto-Lock Bottom Tray",
    description: "Open-top tray with snap-lock bottom tabs instead of glue. Shows the general tab shape — the interlocking slots between tabs aren't modeled.",
    defaultDimensions: { length: 220, width: 150, height: 90, endFlapRight: 30 },
    build: buildAutoLockTray,
  },
  {
    id: "tuck-top-auto-bottom",
    label: "Tuck-Top Auto-Bottom Box",
    description: "Glued RSC-style bottom with a reusable tuck lid on top — common for cosmetics and cereal-style retail boxes.",
    defaultDimensions: { length: 180, width: 90, height: 250, endFlapRight: 20 },
    build: buildTuckTopAutoBottom,
  },
  {
    id: "two-piece-base",
    label: "Two-Piece Box — Base",
    description: "Open-top base tray for a telescoping lid-and-base box. Pair with the matching Lid template below.",
    defaultDimensions: { length: 150, width: 100, height: 60, endFlapRight: 25 },
    build: buildOpenTray,
  },
  {
    id: "two-piece-lid",
    label: "Two-Piece Box — Lid",
    description: "Shallow cap that slips over the Base template. Enter L/W a few mm larger than the base (board thickness + a little clearance) and a shallow height.",
    defaultDimensions: { length: 154, width: 104, height: 35, endFlapRight: 25 },
    build: buildOpenTray,
  },
  {
    id: "book-magnetic",
    label: "Book-Style Magnetic Gift Box",
    description: "Rigid-gift look with a book-like hinged lid and a magnetic front skirt.",
    defaultDimensions: { length: 260, width: 180, height: 55, endFlapRight: 20 },
    build: buildBookMagnetic,
  },
  {
    id: "shoulder-box",
    label: "Shoulder / Neck Box",
    description: "Base with an inner neck step; a shallow cap slips over the shoulder.",
    defaultDimensions: { length: 220, width: 150, height: 90, endFlapRight: 20 },
    build: buildShoulderBox,
  },
  {
    id: "hang-tab-tuck",
    label: "Hang-Tab Tuck Carton",
    description: "Retail tuck carton with a euro-slot hang tab extending the back panel.",
    defaultDimensions: { length: 90, width: 45, height: 160, endFlapRight: 14 },
    build: buildHangTabTuck,
  },
  {
    id: "window-tuck",
    label: "Window Tuck Carton",
    description: "Tuck carton with a die-cut viewing window on the front panel.",
    defaultDimensions: { length: 100, width: 55, height: 160, endFlapRight: 15 },
    build: buildWindowTuck,
  },
  {
    id: "double-wall-tuck",
    label: "Double-Wall Tuck Carton",
    description: "Side walls fold back inside as crash-proof double walls for bottles.",
    defaultDimensions: { length: 80, width: 50, height: 170, endFlapRight: 15 },
    build: buildDoubleWallTuck,
  },
  {
    id: "pizza-flip",
    label: "Pizza-Style Flip Lid",
    description: "Flat one-piece flip lid with beveled corners, tuck skirt and side dust ears.",
    defaultDimensions: { length: 260, width: 200, height: 45, endFlapRight: 20 },
    build: buildPizzaFlip,
  },
  {
    id: "display-counter",
    label: "Counter Display Box",
    description: "Tall display back board with a low front wall and sloped sides.",
    defaultDimensions: { length: 200, width: 120, height: 160, endFlapRight: 25 },
    build: (dims) => buildSlopedTray(dims, dims.height * 0.28),
  },
  {
    id: "angled-tray",
    label: "Angled Shelf Tray",
    description: "Shelf-ready tray with a sloped open front for easy picking.",
    defaultDimensions: { length: 240, width: 90, height: 70, endFlapRight: 20 },
    build: (dims) => buildSlopedTray(dims, dims.height * 0.42),
  },
  {
    id: "fol-box",
    label: "Full Overlap Slotted Container (FOL)",
    description: "Heavy-duty RSC whose major flaps fully overlap for extra stacking strength.",
    defaultDimensions: { length: 300, width: 200, height: 200, endFlapRight: 40 },
    build: buildFOL,
  },
  {
    id: "five-panel-folder",
    label: "Five-Panel Folder",
    description: "Long continuous wrap for tubes, lamps and keyboards; ends close with flaps.",
    defaultDimensions: { length: 420, width: 80, height: 80, endFlapRight: 20 },
    build: buildFivePanelFolder,
  },
  {
    id: "telescope-tray",
    label: "Telescope Mailer Tray",
    description: "Shallow mailer tray with a deep cap skirt on three sides (hinged rendition).",
    defaultDimensions: { length: 280, width: 200, height: 40, endFlapRight: 20 },
    build: buildTelescopeTray,
  },
  {
    id: "gable-mini",
    label: "Mini Gable Box",
    description: "Compact gable-top box with pitched roofs and twin upright handles.",
    defaultDimensions: { length: 90, width: 60, height: 120, endFlapRight: 16 },
    build: buildGableMini,
  },
  {
    id: "flip-clamshell",
    label: "Flip Clamshell Gift Box",
    description: "Book-style clamshell with a magnetic front skirt for premium gift sets.",
    defaultDimensions: { length: 220, width: 160, height: 55, endFlapRight: 18 },
    build: buildBookMagnetic,
  },
  {
    id: "double-door-gift",
    label: "Double-Door Gift Box",
    description: "Two symmetrical lids swing in from the side walls and close at the center.",
    defaultDimensions: { length: 240, width: 180, height: 70, endFlapRight: 20 },
    build: buildDoubleDoorGift,
  },
  {
    id: "drawer-ribbon",
    label: "Drawer Box with Thumb Notch",
    description: "Open-ended sleeve with a thumb notch and an inner drawer with a pull tab.",
    defaultDimensions: { length: 180, width: 110, height: 45, endFlapRight: 16 },
    build: buildDrawerRibbon,
  },
  {
    id: "collar-lidbase",
    label: "Tall Collar Lid-and-Base Box",
    description: "Tall shoulder box: deep base, high neck collar and a slipping cap.",
    defaultDimensions: { length: 120, width: 120, height: 220, endFlapRight: 16 },
    build: buildShoulderBox,
  },
  {
    id: "window-sleeve",
    label: "Window Sleeve",
    description: "Open-ended drawer sleeve with a centered die-cut viewing window.",
    defaultDimensions: { length: 180, width: 120, height: 50, endFlapRight: 16 },
    build: buildWindowSleeve,
  },
  {
    id: "reverse-tuck-lock",
    label: "Reverse Tuck Lock Carton",
    description: "Top tucks from the back, bottom from the front — opposite-direction lock.",
    defaultDimensions: { length: 85, width: 45, height: 145, endFlapRight: 12 },
    build: buildReverseTuckLock,
  },
  {
    id: "crash-lock-bottom",
    label: "Crash-Lock Bottom Carton",
    description: "Tuck top with 1-2-3 interlocking bottom tabs for heavier contents.",
    defaultDimensions: { length: 110, width: 80, height: 160, endFlapRight: 16 },
    build: buildCrashLockBottom,
  },
  {
    id: "dispenser-tuck",
    label: "Dispenser Tuck Carton",
    description: "Tuck carton with a tear-out dispenser opening at the lower front.",
    defaultDimensions: { length: 95, width: 75, height: 165, endFlapRight: 14 },
    build: buildDispenserTuck,
  },
  {
    id: "euro-slot-box",
    label: "Euro-Slot Hang Box",
    description: "Tuck carton with a back-extended euro-slot hang header.",
    defaultDimensions: { length: 90, width: 40, height: 150, endFlapRight: 12 },
    build: buildHangTabTuck,
  },
  {
    id: "bottle-neck-carton",
    label: "Bottle-Neck Carton",
    description: "Tuck carton with an inner neck insert that centres a bottle or vial.",
    defaultDimensions: { length: 75, width: 75, height: 170, endFlapRight: 12 },
    build: buildBottleNeckCarton,
  },
  {
    id: "side-window-carton",
    label: "Side-Window Carton",
    description: "Lock-bottom style tuck carton with front and right-side display windows.",
    defaultDimensions: { length: 120, width: 80, height: 150, endFlapRight: 16 },
    build: buildSideWindowCarton,
  },
  {
    id: "card-tuck-thumb",
    label: "Card Tuck Box with Thumb Notch",
    description: "Re-openable card deck box with a semicircular thumb notch on the front.",
    defaultDimensions: { length: 66, width: 22, height: 92, endFlapRight: 14 },
    build: buildCardTuckThumb,
  },
  {
    id: "mailer-front-lock",
    label: "Mailer with Twin Front Locks",
    description: "Double-wall mailer whose front edge carries two lock tabs.",
    defaultDimensions: { length: 250, width: 180, height: 65, endFlapRight: 15 },
    build: buildMailerFrontLock,
  },
  {
    id: "mailer-cherry-lock",
    label: "Cherry-Lock Mailer",
    description: "Flat-front mailer closed by a round-nosed cherry lock tab.",
    defaultDimensions: { length: 220, width: 160, height: 55, endFlapRight: 15 },
    build: buildMailerCherryLock,
  },
  {
    id: "roll-end-tray",
    label: "Roll-End Deep Tray",
    description: "Lidless tray whose four walls roll inward for double thickness.",
    defaultDimensions: { length: 260, width: 180, height: 70, endFlapRight: 22 },
    build: buildRollEndTray,
  },
  {
    id: "hinged-cake-box",
    label: "Hinged Cake Box",
    description: "Square cake box with a large hinged lid for easy access.",
    defaultDimensions: { length: 220, width: 220, height: 120, endFlapRight: 20 },
    build: buildBookMagnetic,
  },
  {
    id: "sleeve-tray-combo",
    label: "Sleeve-and-Tray Combo",
    description: "Inner tray with a shallow band cap covering the upper half.",
    defaultDimensions: { length: 200, width: 140, height: 55, endFlapRight: 18 },
    build: buildSleeveTrayCombo,
  },
  {
    id: "tiered-display-tray",
    label: "Tiered Counter Display Tray",
    description: "Tall ad back board with a low stepped front for counter display.",
    defaultDimensions: { length: 240, width: 160, height: 130, endFlapRight: 24 },
    build: (dims) => buildSlopedTray(dims, dims.height * 0.3),
  },
  {
    id: "css-overlap",
    label: "Partial-Overlap Shipper (CSS)",
    description: "FEFCO 0202 style: major flaps overlap three quarters for stronger top and bottom.",
    defaultDimensions: { length: 320, width: 220, height: 200, endFlapRight: 40 },
    build: buildCssOverlap,
  },
  {
    id: "book-wrap-mailer",
    label: "Book Wrap Mailer",
    description: "FEFCO 0429 style wrap with edge protection for books and frames.",
    defaultDimensions: { length: 310, width: 230, height: 45, endFlapRight: 18 },
    build: buildFivePanelFolder,
  },
  {
    id: "snap-bottom-shipper",
    label: "Snap-Bottom Shipper",
    description: "FEFCO 0713 style: tape-free snap-lock bottom, RSC top flaps.",
    defaultDimensions: { length: 260, width: 180, height: 120, endFlapRight: 30 },
    build: buildSnapBottomShipper,
  },
  {
    id: "flat-apparel-box",
    label: "Flat Apparel Flip Box",
    description: "Wide flat flip-lid box with dust ears for shirts and knitwear.",
    defaultDimensions: { length: 340, width: 250, height: 50, endFlapRight: 22 },
    build: buildPizzaFlip,
  },
  {
    id: "divider-4cell",
    label: "Four-Cell Divider Shipper",
    description: "RSC outer with a real cross partition rising from the center-meeting bottom flaps.",
    defaultDimensions: { length: 240, width: 240, height: 160, endFlapRight: 36 },
    build: buildDivider4Cell,
  },
  {
    id: "card-two-piece",
    label: "Two-Piece Card Storage Box",
    description: "Thick-wall telescoping card box, upright storage for deluxe decks.",
    defaultDimensions: { length: 95, width: 70, height: 115, endFlapRight: 14 },
    build: buildShoulderBox,
  },
  {
    id: "trapezoid-prism",
    label: "Trapezoid Prism Box",
    description: "Four walls taper inward toward the open top — a tapered prism.",
    defaultDimensions: { length: 140, width: 80, height: 150, endFlapRight: 18 },
    build: buildTrapezoidPrism,
  },
  {
    id: "pillow-gift",
    label: "Pillow Gift Box",
    description: "Arced pillow-style body with tuck-in ends for candies and small gifts.",
    defaultDimensions: { length: 140, width: 45, height: 95, endFlapRight: 12 },
    build: buildPillowGift,
  },
  {
    id: "pyramid-box",
    label: "Pyramid Gift Box",
    description: "Square base with four triangular roofs that converge to a single apex.",
    defaultDimensions: { length: 110, width: 110, height: 125, endFlapRight: 16 },
    build: buildPyramidBox,
  },
  {
    id: "paper-tote-bag",
    label: "Stand-Up Paper Tote Bag",
    description: "Folded-bottom shopping bag with inner top rims and punched handles.",
    defaultDimensions: { length: 220, width: 100, height: 280, endFlapRight: 20 },
    build: buildPaperToteBag,
  },
  {
    id: "takeaway-handle",
    label: "Takeaway Gable Handle Box",
    description: "Gable-top takeaway box with pitched roofs and integrated handles.",
    defaultDimensions: { length: 190, width: 120, height: 145, endFlapRight: 22 },
    build: buildGableMini,
  },
  {
    id: "card-flip-deck",
    label: "Flip Deck Card Box",
    description: "Magnetic flip lid and a front thumb notch for TCG decks.",
    defaultDimensions: { length: 80, width: 65, height: 105, endFlapRight: 14 },
    build: buildCardFlipDeck,
  },
  {
    id: "slim-device-box",
    label: "Slim Device Lid-and-Base Box",
    description: "Low-profile telescoping box for phones, earbuds and watches.",
    defaultDimensions: { length: 175, width: 95, height: 38, endFlapRight: 14 },
    build: buildShoulderBox,
  },
  {
    id: "cable-sleeve-box",
    label: "Cable Sleeve Box",
    description: "Flat open-ended sleeve with a snug inner fit for chargers and cables.",
    defaultDimensions: { length: 110, width: 75, height: 28, endFlapRight: 14 },
    build: buildPlainSleeve,
  },
];

export function getBoxStyle(id: BoxStyleId): BoxStyleDefinition {
  const found = BOX_STYLES.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown box style: ${id}`);
  return found;
}

export function panelBounds(node: PanelNode) {
  return boundsOf(node.outline ?? rect(node.w, node.h));
}
