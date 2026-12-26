/**
 * Deterministic Canvas2D generator for organic, stepped strip mine pit tiles
 * per biome with haul ramps, haul roads, and mineral seams (HM02 / Q21 / Q70).
 *
 * 49 frames @ 48x48 (`anchor: [0, 0]`, `facings: 1`, `team: false`):
 * - bench-{temperate,desert,winter}: 8 (N, S, E, W, NW, NE, SW, SE)
 * - floor-{temperate,desert,winter}: 4 (graded, rubble, haul road, worked-out)
 * - haul-ramp: 4 (N, S, E, W)
 * - seam-{steel,copper,concrete}: 3 (rich, depleted, worked-out bare rock)
 *
 * Pure deterministic (zero Math.random(), zero DOM dependencies).
 */

export const MINE_TILE_SIZE = 48;

const BIOMES = {
    temperate: {
        rim: "#697553",
        rimEdge: "#9C947C",
        faceLit: "#7E786E",
        faceMid: "#625C54",
        faceDark: "#45403A",
        strata: "#8F887B",
        floor: "#5E584F",
        floorAlt: "#504A42",
        rubble: "#7C756A",
        road: "#6B6458",
        track: "#3E3932",
        shadow: "rgba(18, 16, 14, 0.40)"
    },
    desert: {
        rim: "#C8A973",
        rimEdge: "#DEC492",
        faceLit: "#B08253",
        faceMid: "#8D623C",
        faceDark: "#634227",
        strata: "#C59763",
        floor: "#9E7850",
        floorAlt: "#876541",
        rubble: "#B68F62",
        road: "#A8845B",
        track: "#63482F",
        shadow: "rgba(42, 24, 12, 0.36)"
    },
    winter: {
        rim: "#DCE6EE",
        rimEdge: "#B9C9D6",
        faceLit: "#7C8894",
        faceMid: "#5D6975",
        faceDark: "#3F4954",
        strata: "#9EAAB6",
        floor: "#6A7682",
        floorAlt: "#55616D",
        rubble: "#8E9AA6",
        road: "#737F8C",
        track: "#3C4650",
        shadow: "rgba(14, 20, 28, 0.42)"
    }
};

function hash(i, seed) {
    let h = Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263);
    h = (h ^ (h >>> 13)) >>> 0;
    h = Math.imul(h, 1274126177) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967296;
}

function drawRockSpeckles(ctx, seed, count, cLight, cDark, x0 = 0, y0 = 0, w = 48, h = 48) {
    for (let i = 0; i < count; i++) {
        const px = x0 + Math.floor(hash(i * 3 + 1, seed) * w);
        const py = y0 + Math.floor(hash(i * 3 + 2, seed) * h);
        const sz = 1 + Math.floor(hash(i * 3 + 3, seed) * 2);
        ctx.fillStyle = i % 2 === 0 ? cLight : cDark;
        ctx.fillRect(px, py, sz, sz);
    }
}

function drawFloorBase(ctx, p, seed) {
    ctx.fillStyle = p.floor;
    ctx.fillRect(0, 0, MINE_TILE_SIZE, MINE_TILE_SIZE);
    // Subtle broken grader scuffs across pit floor (avoids rigid horizontal stripes)
    ctx.fillStyle = p.floorAlt;
    for (let i = 0; i < 10; i++) {
        const bx = Math.floor(hash(i * 3 + 1, seed + 19) * 34);
        const by = Math.floor(hash(i * 3 + 2, seed + 29) * 44);
        const bw = 10 + Math.floor(hash(i * 3 + 3, seed + 31) * 14);
        ctx.globalAlpha = 0.45;
        ctx.fillRect(bx, by, bw, 3);
    }
    ctx.globalAlpha = 1;
    drawRockSpeckles(ctx, seed, 52, p.rubble, p.faceDark);
}

function drawFloor(ctx, biome, frame) {
    const p = BIOMES[biome];
    const f = Math.max(0, Math.min(3, frame | 0));
    const seed = biome === "temperate" ? 101 : biome === "desert" ? 202 : 303;

    drawFloorBase(ctx, p, seed + f * 37);

    if (f === 1) {
        // Blast rubble & loose fractured rock chunks
        for (let i = 0; i < 16; i++) {
            const rx = 5 + hash(i, seed + 11) * 38;
            const ry = 5 + hash(i, seed + 23) * 38;
            const rw = 3 + hash(i, seed + 37) * 5;
            const rh = 2.5 + hash(i, seed + 41) * 4;
            ctx.fillStyle = p.shadow;
            ctx.beginPath();
            ctx.ellipse(rx + 1, ry + 1.5, rw * 0.65, rh * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = i % 3 === 0 ? p.strata : p.rubble;
            ctx.strokeStyle = p.faceDark;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(rx - rw * 0.5, ry);
            ctx.lineTo(rx - rw * 0.15, ry - rh * 0.55);
            ctx.lineTo(rx + rw * 0.5, ry - rh * 0.2);
            ctx.lineTo(rx + rw * 0.3, ry + rh * 0.5);
            ctx.lineTo(rx - rw * 0.35, ry + rh * 0.45);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }
    } else if (f === 2) {
        // Dual-track heavy haul road
        ctx.fillStyle = p.road;
        ctx.fillRect(6, 0, 36, 48);
        // Side safety berms
        ctx.fillStyle = p.strata;
        ctx.fillRect(5, 0, 3, 48);
        ctx.fillRect(40, 0, 3, 48);
        ctx.fillStyle = p.faceDark;
        ctx.fillRect(8, 0, 1, 48);
        ctx.fillRect(39, 0, 1, 48);
        // Tire ruts
        ctx.fillStyle = p.track;
        ctx.fillRect(13, 0, 6, 48);
        ctx.fillRect(29, 0, 6, 48);
        // Tread marks
        ctx.fillStyle = p.floorAlt;
        for (let y = 2; y < 48; y += 6) {
            ctx.fillRect(14, y, 4, 2);
            ctx.fillRect(30, y, 4, 2);
        }
    } else if (f === 3) {
        // Worked-out bare bedrock floor with fracture cracks
        ctx.fillStyle = p.faceMid;
        ctx.fillRect(0, 0, 48, 48);
        ctx.fillStyle = p.faceDark;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(0, 0, 48, 48);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#2C2824";
        ctx.lineWidth = 1.0;
        const cracks = [
            [[4, 8], [18, 16], [28, 12], [44, 22]],
            [[6, 36], [20, 30], [34, 38], [46, 34]],
            [[18, 16], [20, 30]],
            [[28, 12], [32, 24], [34, 38]]
        ];
        for (const poly of cracks) {
            ctx.beginPath();
            ctx.moveTo(poly[0][0], poly[0][1]);
            for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
            ctx.stroke();
        }
        drawRockSpeckles(ctx, seed + 99, 26, p.strata, p.faceDark);
    }
}

function drawStrataHorizontal(ctx, p, y0, y1, seed) {
    // Terraced vertical face with two stepped strata bands
    const mid = Math.floor((y0 + y1) * 0.52);
    ctx.fillStyle = p.faceLit;
    ctx.fillRect(0, y0, 48, mid - y0);
    ctx.fillStyle = p.faceDark;
    ctx.fillRect(0, mid, 48, y1 - mid);
    // Horizontal bench shelf line
    ctx.fillStyle = p.strata;
    ctx.fillRect(0, mid - 1, 48, 2);
    ctx.fillStyle = "#2B2723";
    ctx.fillRect(0, y0, 48, 1.5);
    ctx.fillRect(0, y1 - 1, 48, 1.5);
    // Vertical cliff ribs
    ctx.strokeStyle = p.faceDark;
    ctx.lineWidth = 1.1;
    for (let x = 4; x < 48; x += 6) {
        const j = (hash(x, seed) - 0.5) * 3;
        ctx.beginPath();
        ctx.moveTo(x + j, y0 + 2);
        ctx.lineTo(x - j * 0.5, y1 - 2);
        ctx.stroke();
    }
    // Cast shadow onto lower terrace
    ctx.fillStyle = p.shadow;
    ctx.fillRect(0, y1, 48, 5);
}

function drawStrataVertical(ctx, p, x0, x1, litLeft, seed) {
    const mid = Math.floor((x0 + x1) * 0.52);
    ctx.fillStyle = litLeft ? p.faceLit : p.faceMid;
    ctx.fillRect(x0, 0, mid - x0, 48);
    ctx.fillStyle = litLeft ? p.faceDark : p.faceLit;
    ctx.fillRect(mid, 0, x1 - mid, 48);
    ctx.fillStyle = p.strata;
    ctx.fillRect(mid - 1, 0, 2, 48);
    ctx.fillStyle = "#2B2723";
    ctx.fillRect(x0, 0, 1.5, 48);
    ctx.fillRect(x1 - 1, 0, 1.5, 48);
    ctx.strokeStyle = p.faceDark;
    ctx.lineWidth = 1.1;
    for (let y = 4; y < 48; y += 6) {
        const j = (hash(y, seed) - 0.5) * 3;
        ctx.beginPath();
        ctx.moveTo(x0 + 2, y + j);
        ctx.lineTo(x1 - 2, y - j * 0.5);
        ctx.stroke();
    }
}

function drawCornerBand(ctx, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(48, 0);
    ctx.lineTo(48, 48 - r);
    ctx.arc(48, 48, r, Math.PI * 1.5, Math.PI, true);
    ctx.lineTo(0, 48);
    ctx.closePath();
    ctx.fill();
}

function drawBenchCorner(ctx, p, seed, corner) {
    // Base lower floor across whole tile
    drawFloorBase(ctx, p, seed);

    ctx.save();
    // Place origin at the outer plateau corner and rotate to NW canonical orientation
    if (corner === "NE") {
        ctx.translate(48, 0);
        ctx.rotate(Math.PI / 2);
    } else if (corner === "SE") {
        ctx.translate(48, 48);
        ctx.rotate(Math.PI);
    } else if (corner === "SW") {
        ctx.translate(0, 48);
        ctx.rotate(-Math.PI / 2);
    }

    // Paint smallest radius (shadow toe) -> largest radius (outer plateau rim)
    // so radii match the straight N/W wall cross-section at every edge pixel:
    //   r=0..9 floor | r=9..14 shadow | r=14..25 faceDark | r=25..36 faceLit
    //   r=36..39 rimEdge | r=39..68 outer rim plateau
    drawCornerBand(ctx, 9, p.shadow);
    drawCornerBand(ctx, 14, p.faceDark);
    drawCornerBand(ctx, 25, p.faceLit);

    // Mid-terrace shelf contour line between faceLit and faceDark
    ctx.strokeStyle = p.strata;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(48, 48, 25, Math.PI * 1.5, Math.PI, true);
    ctx.stroke();

    drawCornerBand(ctx, 36, p.rimEdge);
    drawCornerBand(ctx, 39, p.rim);

    // Outer lip dark contour + radial cliff ribs strictly inside r=14..36
    ctx.strokeStyle = "#2B2723";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(48, 48, 36, Math.PI * 1.5, Math.PI, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(48, 48, 14, Math.PI * 1.5, Math.PI, true);
    ctx.stroke();

    ctx.lineWidth = 1.1;
    for (let i = 0; i <= 5; i++) {
        const ang = Math.PI + (i / 5) * (Math.PI * 0.5);
        ctx.beginPath();
        ctx.moveTo(48 + Math.cos(ang) * 14, 48 + Math.sin(ang) * 14);
        ctx.lineTo(48 + Math.cos(ang) * 36, 48 + Math.sin(ang) * 36);
        ctx.stroke();
    }
    ctx.restore();
}

function drawBench(ctx, biome, frame) {
    const p = BIOMES[biome];
    const f = Math.max(0, Math.min(7, frame | 0));
    const seed = (biome === "temperate" ? 401 : biome === "desert" ? 503 : 607) + f * 17;

    if (f >= 4) {
        const corners = ["NW", "NE", "SW", "SE"];
        drawBenchCorner(ctx, p, seed, corners[f - 4]);
        return;
    }

    drawFloorBase(ctx, p, seed);

    if (f === 0) {
        // N wall: upper rim on top (0..9), rimEdge (9..12), faceLit (12..23), faceDark (23..34), shadow (34..39)
        ctx.fillStyle = p.rim;
        ctx.fillRect(0, 0, 48, 9);
        ctx.fillStyle = p.rimEdge;
        ctx.fillRect(0, 9, 48, 3);
        drawStrataHorizontal(ctx, p, 12, 34, seed);
        drawRockSpeckles(ctx, seed + 5, 14, p.rimEdge, p.faceDark, 0, 0, 48, 9);
    } else if (f === 1) {
        // S wall: floor on top, shadow (9..14), cliff rising south (14..36), rimEdge (36..39), rim (39..48)
        ctx.fillStyle = p.shadow;
        ctx.fillRect(0, 9, 48, 5);
        drawStrataHorizontal(ctx, p, 14, 36, seed);
        ctx.fillStyle = p.rimEdge;
        ctx.fillRect(0, 36, 48, 3);
        ctx.fillStyle = p.rim;
        ctx.fillRect(0, 39, 48, 9);
        drawRockSpeckles(ctx, seed + 7, 14, p.rimEdge, p.faceDark, 0, 39, 48, 9);
    } else if (f === 2) {
        // E wall: floor on left, shadow (7..12), cliff rising east (12..36), rimEdge (36..39), rim (39..48)
        ctx.fillStyle = p.shadow;
        ctx.fillRect(7, 0, 5, 48);
        drawStrataVertical(ctx, p, 12, 36, true, seed);
        ctx.fillStyle = p.rimEdge;
        ctx.fillRect(36, 0, 3, 48);
        ctx.fillStyle = p.rim;
        ctx.fillRect(39, 0, 9, 48);
        drawRockSpeckles(ctx, seed + 9, 14, p.rimEdge, p.faceDark, 39, 0, 9, 48);
    } else {
        // W wall: rim on left (0..9), rimEdge (9..12), cliff descending east (12..36), shadow (36..41)
        ctx.fillStyle = p.rim;
        ctx.fillRect(0, 0, 9, 48);
        ctx.fillStyle = p.rimEdge;
        ctx.fillRect(9, 0, 3, 48);
        drawStrataVertical(ctx, p, 12, 36, false, seed);
        ctx.fillStyle = p.shadow;
        ctx.fillRect(36, 0, 5, 48);
        drawRockSpeckles(ctx, seed + 13, 14, p.rimEdge, p.faceDark, 0, 0, 9, 48);
    }
}

function drawHaulRamp(ctx, frame) {
    // Canonical N ramp (high ground at top, descending down to pit floor at bottom)
    const f = Math.max(0, Math.min(3, frame | 0));
    const p = BIOMES.temperate;

    ctx.save();
    ctx.translate(24, 24);
    const angles = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
    ctx.rotate(angles[f]);
    ctx.translate(-24, -24);

    // Side rock shoulders cut into cliff face
    ctx.fillStyle = p.faceDark;
    ctx.fillRect(0, 0, 48, 48);
    drawStrataHorizontal(ctx, p, 8, 36, 701 + f * 13);

    // Graded sloped ramp surface with elevation shading
    const grad = ctx.createLinearGradient(0, 0, 0, 48);
    grad.addColorStop(0, "#9C8F79");
    grad.addColorStop(0.5, "#7A6F5E");
    grad.addColorStop(1, "#5C5448");
    ctx.fillStyle = grad;
    ctx.fillRect(7, 0, 34, 48);

    // Side safety rock berms
    ctx.fillStyle = "#B3A792";
    ctx.fillRect(5, 0, 4, 48);
    ctx.fillRect(39, 0, 4, 48);
    ctx.fillStyle = "#2E2A25";
    ctx.fillRect(9, 0, 1.2, 48);
    ctx.fillRect(37.8, 0, 1.2, 48);

    // Heavy truck tire tracks
    ctx.fillStyle = "rgba(44, 38, 32, 0.72)";
    ctx.fillRect(14, 0, 5, 48);
    ctx.fillRect(29, 0, 5, 48);

    // Subtle chevron grade markings showing slope down into pit
    ctx.strokeStyle = "rgba(232, 220, 194, 0.42)";
    ctx.lineWidth = 1.6;
    for (const cy of [12, 24, 36]) {
        ctx.beginPath();
        ctx.moveTo(20, cy - 3);
        ctx.lineTo(24, cy + 2);
        ctx.lineTo(28, cy - 3);
        ctx.stroke();
    }
    ctx.restore();
}

function drawSeam(ctx, kind, frame) {
    // Transparent-edge overlay so seams can sit cleanly over any biome bench or floor
    const f = Math.max(0, Math.min(2, frame | 0));
    const palettes = {
        steel: { dark: "#2F4858", mid: "#6E9BB8", hi: "#C9E0EE", accent: "#4A728C" },
        copper: { dark: "#6B341C", mid: "#D97B4F", hi: "#F7C49C", accent: "#4E9F8B" },
        concrete: { dark: "#475569", mid: "#94A3B8", hi: "#E2E8F0", accent: "#64748B" }
    };
    const pal = palettes[kind];
    const seed = kind === "steel" ? 809 : kind === "copper" ? 907 : 997;

    if (f === 2) {
        // Worked-out bare-rock scar (exhausted seam) with subtle seed-driven fractures & ore dust
        const rot = (hash(1, seed) - 0.5) * 0.45;
        ctx.fillStyle = "rgba(62, 58, 52, 0.86)";
        ctx.strokeStyle = "#262320";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(24, 25, 17, 11, rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Exposed fractured barren stone marks
        ctx.strokeStyle = "#8C857A";
        ctx.lineWidth = 1.1;
        const j1 = (hash(2, seed) - 0.5) * 5;
        const j2 = (hash(3, seed) - 0.5) * 5;
        ctx.beginPath();
        ctx.moveTo(12, 24 + j1); ctx.lineTo(22, 20 + j2); ctx.lineTo(35, 27 - j1);
        ctx.moveTo(16, 30 - j2); ctx.lineTo(27, 26 + j1);
        ctx.stroke();
        ctx.strokeStyle = "#1E1C1A";
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(13, 21 - j1); ctx.lineTo(24, 28 + j2); ctx.lineTo(34, 21 + j1);
        ctx.stroke();
        // Faint residual mineral dust specks along blast scar
        ctx.fillStyle = pal.dark;
        for (let i = 0; i < 6; i++) {
            const dx = 14 + hash(i + 10, seed) * 20;
            const dy = 20 + hash(i + 20, seed) * 10;
            ctx.fillRect(dx, dy, 2, 1.5);
        }
        return;
    }

    // Rich (0) vs depleted (1) vein outcrop
    const rich = f === 0;
    const count = rich ? 8 : 4;
    const scale = rich ? 1.0 : 0.72;

    // Dark mineral bed shadow beneath seam outcrop
    ctx.fillStyle = "rgba(20, 22, 24, 0.55)";
    ctx.beginPath();
    ctx.ellipse(24, 26, 18 * scale, 12 * scale, -0.12, 0, Math.PI * 2);
    ctx.fill();

    // Jagged stratified ore veins
    for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (hash(i, seed) - 0.5) * 0.4;
        const dist = (i === 0 ? 0 : 7 + hash(i, seed + 13) * 7) * scale;
        const cx = 24 + Math.cos(ang) * dist;
        const cy = 25 + Math.sin(ang) * dist * 0.68;
        const rx = (5.5 + hash(i, seed + 29) * 3.8) * scale;
        const ry = (3.8 + hash(i, seed + 43) * 2.6) * scale;

        ctx.fillStyle = pal.dark;
        ctx.strokeStyle = "#141418";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(cx - rx, cy);
        ctx.lineTo(cx - rx * 0.3, cy - ry);
        ctx.lineTo(cx + rx * 0.6, cy - ry * 0.75);
        ctx.lineTo(cx + rx, cy + ry * 0.15);
        ctx.lineTo(cx + rx * 0.2, cy + ry);
        ctx.lineTo(cx - rx * 0.65, cy + ry * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sunlit ore facet
        ctx.fillStyle = i % 4 === 3 ? pal.accent : pal.mid;
        ctx.beginPath();
        ctx.moveTo(cx - rx * 0.75, cy - ry * 0.05);
        ctx.lineTo(cx - rx * 0.22, cy - ry * 0.8);
        ctx.lineTo(cx + rx * 0.48, cy - ry * 0.5);
        ctx.lineTo(cx + rx * 0.1, cy + ry * 0.35);
        ctx.closePath();
        ctx.fill();

        // Bright specular mineral glint
        if (rich || i % 2 === 0) {
            ctx.fillStyle = pal.hi;
            ctx.beginPath();
            ctx.arc(cx - rx * 0.1, cy - ry * 0.35, rich ? 1.5 : 1.1, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

/** Main entry called by `art/shared/strip-mine-pit/draw.js`. */
export function drawStripMineTile(ctx, { animation, frame = 0, layer = "base" }) {
    if (layer !== "base") return;
    switch (animation) {
    case "bench-temperate":
        drawBench(ctx, "temperate", frame);
        break;
    case "bench-desert":
        drawBench(ctx, "desert", frame);
        break;
    case "bench-winter":
        drawBench(ctx, "winter", frame);
        break;
    case "floor-temperate":
        drawFloor(ctx, "temperate", frame);
        break;
    case "floor-desert":
        drawFloor(ctx, "desert", frame);
        break;
    case "floor-winter":
        drawFloor(ctx, "winter", frame);
        break;
    case "haul-ramp":
        drawHaulRamp(ctx, frame);
        break;
    case "seam-steel":
        drawSeam(ctx, "steel", frame);
        break;
    case "seam-copper":
        drawSeam(ctx, "copper", frame);
        break;
    case "seam-concrete":
        drawSeam(ctx, "concrete", frame);
        break;
    default:
        break;
    }
}
