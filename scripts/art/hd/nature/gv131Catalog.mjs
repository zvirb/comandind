/**
 * GV131 — Single source of truth catalog mapping all 51 GV27 (`n-wl-*`),
 * GV28 (`n-poll-*`), and GV73 (`n-flood-*`) sheets to either:
 *   - 3D HD PBR rendering (`GV131_3D_SPECS`), or
 *   - Soft ground/water/atmosphere overlays kept as-is (`GV131_SOFT_OVERLAY_IDS`).
 *
 * Every sheet's original `sprite.json` metadata (size, anchor, facings, team,
 * animation names, frame counts, fps, loop) is preserved verbatim from HEAD.
 */

export const GV131_SOFT_OVERLAY_IDS = Object.freeze([
    // GV73 — soft water, Wang edges, ripples, river, bore wave front
    "n-flood-water",
    "n-flood-edge",
    "n-flood-ripples",
    "n-flood-river",
    "n-flood-wavefront",
    // GV28 — soft water dye, oil sheen, translucent pea-souper smog
    "n-poll-coloured-river",
    "n-poll-oil-slick",
    "n-poll-great-smog",
    // GV27 — soft oil sheen & wet tidal flats
    "n-wl-oil-slick",
    "n-wl-tide-flats"
]);

/**
 * Per-sheet 3D rendering parameters matched to RA02's 50 deg oblique camera:
 *   - `module`: which model builder file handles this sprite
 *   - `ppu`: pixels per world unit (tuned for zero 2 px border clipping!)
 *   - `kind`: "solid" (RA02 rock/ruin lighting) | "plant" (RA02 bright leaf lighting)
 *   - `shadow`: whether to capture a separate ground shadow-only pass
 *   - `offset`: optional [ox, oy, oz] world centering tweak so the object sits cleanly on its preserved anchor
 */
export const GV131_3D_SPECS = Object.freeze({
    // ── GV73 Flood (5 3D sheets) ──
    "n-flood-debris":      { module: "flood", ppu: 14.2, kind: "solid", shadow: false },
    "n-flood-drain":       { module: "flood", ppu: 11.4, kind: "solid", shadow: true, offset: [-0.15, 0, -0.15] },
    "n-flood-roof-wavers": { module: "flood", ppu: 9.4,  kind: "solid", shadow: false, offset: [0, 0, -0.35] },
    "n-flood-building":    { module: "flood", ppu: 13.5, kind: "solid", shadow: true, offset: [0, 0, -0.25] },
    "n-flood-dike":        { module: "flood", ppu: 12.2, kind: "solid", shadow: true, offset: [-0.10, 0, -0.10] },

    // ── GV28 Pollution (17 3D sheets) ──
    "n-poll-masked-walker":       { module: "poll", ppu: 9.2,  kind: "solid", shadow: true },
    "n-poll-coughing-adult":      { module: "poll", ppu: 9.2,  kind: "solid", shadow: true },
    "n-poll-hand-on-wall":        { module: "poll", ppu: 8.0,  kind: "solid", shadow: true, offset: [-0.26, 0, -0.18] },
    "n-poll-washing-line":        { module: "poll", ppu: 11.8, kind: "solid", shadow: true, offset: [0, 0, -0.18] },
    "n-poll-shutters":            { module: "poll", ppu: 13.8, kind: "solid", shadow: true, offset: [0, 0, -0.18] },
    "n-poll-waiting-room":        { module: "poll", ppu: 9.8,  kind: "solid", shadow: true, offset: [0, 0, -0.42] },
    "n-poll-family-suitcases":    { module: "poll", ppu: 8.4,  kind: "solid", shadow: true },
    "n-poll-filter-unit":         { module: "poll", ppu: 12.2, kind: "solid", shadow: true, offset: [0, 0, -0.38] },
    "n-poll-tall-chimney":        { module: "poll", ppu: 11.8, kind: "solid", shadow: true, offset: [0, 0, -0.22] },
    "n-poll-measuring-post":      { module: "poll", ppu: 12.4, kind: "solid", shadow: true, offset: [0, 0, -0.22] },
    "n-poll-inspector":           { module: "poll", ppu: 9.0,  kind: "solid", shadow: true },
    "n-poll-trees-decline":       { module: "poll", ppu: 10.8, kind: "plant", shadow: true, offset: [0, 0, -0.26] },
    "n-poll-stone-figure":        { module: "poll", ppu: 11.0, kind: "solid", shadow: true, offset: [0, 0, -0.28] },
    "n-poll-parked-vehicle-rust": { module: "poll", ppu: 12.6, kind: "solid", shadow: true, offset: [0, 0, -0.32] },
    "n-poll-dead-fish":           { module: "poll", ppu: 11.4, kind: "solid", shadow: false },
    "n-poll-floating-barrier":    { module: "poll", ppu: 15.0, kind: "solid", shadow: false },
    "n-poll-beach-cleanup":       { module: "poll", ppu: 9.6,  kind: "solid", shadow: true, offset: [0, 0, -0.58] },

    // ── GV27 Twenty Ideas / WL (19 3D sheets) ──
    "n-wl-pipe-fire":     { module: "wl", ppu: 13.0, kind: "solid", shadow: true, offset: [0, 0, -0.18] },
    "n-wl-squad-dog":     { module: "wl", ppu: 13.6, kind: "solid", shadow: true },
    "n-wl-pigeon-basket": { module: "wl", ppu: 14.5, kind: "solid", shadow: true, offset: [0, 0, -0.15] },
    "n-wl-saplings":      { module: "wl", ppu: 11.6, kind: "plant", shadow: true, offset: [0, 0, -0.22] },
    "n-wl-hedge":         { module: "wl", ppu: 11.6, kind: "plant", shadow: true, offset: [0, 0, -0.18] },
    "n-wl-bucket-chain":  { module: "wl", ppu: 9.2,  kind: "solid", shadow: true },
    "n-wl-signpost":      { module: "wl", ppu: 11.6, kind: "solid", shadow: true, offset: [-0.08, 0, -0.20] },
    "n-wl-sign-turner":   { module: "wl", ppu: 10.2, kind: "solid", shadow: true, offset: [0, 0, -0.18] },
    "n-wl-surrender":     { module: "wl", ppu: 9.0,  kind: "solid", shadow: true },
    "n-wl-pow-camp":      { module: "wl", ppu: 12.2, kind: "solid", shadow: true, offset: [0, 0, -0.34] },
    "n-wl-dam":           { module: "wl", ppu: 12.6, kind: "solid", shadow: false, offset: [0, 0, -0.24] },
    "n-wl-dam-wave":      { module: "wl", ppu: 13.8, kind: "solid", shadow: false },
    "n-wl-dam-debris":    { module: "wl", ppu: 14.8, kind: "solid", shadow: false },
    "n-wl-well":          { module: "wl", ppu: 11.6, kind: "solid", shadow: true, offset: [0, 0, -0.32] },
    "n-wl-oasis":         { module: "wl", ppu: 13.2, kind: "plant", shadow: true, offset: [0, 0, -0.24] },
    "n-wl-breakdown":     { module: "wl", ppu: 13.5, kind: "solid", shadow: true, offset: [0, 0, -0.12] },
    "n-wl-repair-crew":   { module: "wl", ppu: 8.6,  kind: "solid", shadow: true },
    "n-wl-trophy":        { module: "wl", ppu: 12.2, kind: "solid", shadow: true, offset: [0, 0, -0.20] },
    "n-wl-memorial":      { module: "wl", ppu: 10.8, kind: "solid", shadow: true, offset: [0, 0, -0.26] }
});

export const GV131_3D_IDS = Object.freeze(Object.keys(GV131_3D_SPECS));
