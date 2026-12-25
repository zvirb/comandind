/**
 * Deterministic low-poly 3D-to-sprite renderer for DS13 / Q09 / Q10 / Q52.
 *
 * Coordinate convention (model local space before facing rotation):
 *   +X = right (starboard)
 *   +Y = forward (nose points along +Y, mapped to North / screen -Y at facing 0)
 *   +Z = up
 *
 * Facing rotation `angle` runs clockwise from North (facing 0 -> 0 rad,
 * facing 4 -> +PI/2 East/+X, facing 8 -> +PI South/+Y, facing 12 -> -PI/2 West).
 *
 * Orthographic 45-degree oblique projection (LIFT = sqrt(1/2)):
 *   sx = wx
 *   sy = -wy * LIFT - wz * LIFT
 *   depth = -wy + wz * 0.99  (larger depth draws later / closer to viewer)
 *
 * Fixed DS13 lighting:
 *   Key sun: azimuth 315° (upper-left), elevation 52°, warm #FFF4E0 (1.00)
 *   Cool sky fill: #9AB4D6 (0.32)
 *   Warm ground bounce: #C8BFA8 (0.12)
 */

export const LIFT = Math.SQRT1_2;

// Upper-left key sun: azimuth 315° (from -X, +Y in model North-up world), elev 52°
const ELEV = (52 * Math.PI) / 180;
const AZIM_X = -Math.SQRT1_2; // left (-X)
const AZIM_Y = Math.SQRT1_2;  // north/up (+Y in world)
const RAW_SUN = [
    AZIM_X * Math.cos(ELEV),
    AZIM_Y * Math.cos(ELEV),
    Math.sin(ELEV)
];
const SUN_LEN = Math.hypot(RAW_SUN[0], RAW_SUN[1], RAW_SUN[2]);
export const SUN_DIR = Object.freeze([
    RAW_SUN[0] / SUN_LEN,
    RAW_SUN[1] / SUN_LEN,
    RAW_SUN[2] / SUN_LEN
]);

const OUTLINE_RGBA = Object.freeze([20, 24, 29, 217]); // #14181D @ 85% alpha (DS13)
const SHADOW_FILL = "rgba(8, 10, 14, 0.45)";           // DS13 contact shadow

/** Parse `#rrggbb` into `[r, g, b]` 0-255. */
export function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));

/** Rotate a 3D point clockwise around +Z (facing 0 = +Y North). */
export function rotateZ([x, y, z], angle) {
    if (!angle) return [x, y, z];
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    // Clockwise from North (+Y -> +X when angle = +PI/2)
    return [x * c + y * s, -x * s + y * c, z];
}

/** Rotate a point around its local +X axis (pitch nose up/down). */
export function rotateX([x, y, z], angle) {
    if (!angle) return [x, y, z];
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [x, y * c - z * s, y * s + z * c];
}

/** Rotate a point around its local +Y axis (roll left/right). */
export function rotateY([x, y, z], angle) {
    if (!angle) return [x, y, z];
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [x * c + z * s, y, -x * s + z * c];
}

/** Project rotated world point (wx, wy, wz) to 2D orthographic oblique coords. */
export function projectPoint([wx, wy, wz], scale = 1, originX = 0, originY = 0) {
    return [
        originX + wx * scale,
        originY + (-wy - wz) * LIFT * scale
    ];
}

/** Compute outward unit normal of a polygon face (at least 3 vertices). */
export function faceNormal(verts) {
    const a = verts[0];
    const b = verts[1];
    const c = verts[2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    return [nx / len, ny / len, nz / len];
}

/**
 * Compute DS13 lit RGB colour for a face normal and material colour.
 * Emissive materials stay bright regardless of sun angle.
 */
export function computeLight(normal, hex, { emissive = false, charAmount = 0 } = {}) {
    const [br, bg, bb] = hexToRgb(hex);
    if (emissive) {
        const boost = 1 - charAmount * 0.65;
        return [clamp255(br * boost), clamp255(bg * boost), clamp255(bb * boost)];
    }
    const dot = Math.max(0, normal[0] * SUN_DIR[0] + normal[1] * SUN_DIR[1] + normal[2] * SUN_DIR[2]);
    // Key warm (#FFF4E0 -> 1.0, 0.96, 0.88), sky fill (#9AB4D6 -> 0.60, 0.71, 0.84), bounce
    const sky = 0.5 + 0.5 * normal[2];
    const bounce = Math.max(0, -normal[2]);
    const kr = dot * 0.86 + sky * 0.25 + bounce * 0.1 + 0.18;
    const kg = dot * 0.83 + sky * 0.29 + bounce * 0.095 + 0.18;
    const kb = dot * 0.76 + sky * 0.34 + bounce * 0.08 + 0.19;
    const fade = 1 - charAmount * 0.68;
    return [
        clamp255(br * kr * fade),
        clamp255(bg * kg * fade),
        clamp255(bb * kb * fade)
    ];
}

/** Compute DS13 shaded greyscale value (144–255) for a team-mask face. */
export function computeTeamShade(normal) {
    const dot = Math.max(0, normal[0] * SUN_DIR[0] + normal[1] * SUN_DIR[1] + normal[2] * SUN_DIR[2]);
    const sky = 0.5 + 0.5 * normal[2];
    const v = Math.min(1, 0.56 + dot * 0.38 + sky * 0.12);
    return clamp255(v * 255);
}

/** Push a quad or polygon face into a mesh list. */
function makeFace(verts, color, opts = {}) {
    return {
        verts,
        color,
        team: opts.team === true,
        emissive: opts.emissive === true,
        alpha: opts.alpha ?? 1,
        noShadow: opts.noShadow === true
    };
}

/** Ensure face winding points outward relative to a given centroid. */
function orientOutward(verts, centre) {
    const n = faceNormal(verts);
    const fx = (verts[0][0] + verts[1][0] + verts[2][0]) / 3;
    const fy = (verts[0][1] + verts[1][1] + verts[2][1]) / 3;
    const fz = (verts[0][2] + verts[1][2] + verts[2][2]) / 3;
    const d = n[0] * (fx - centre[0]) + n[1] * (fy - centre[1]) + n[2] * (fz - centre[2]);
    return d < 0 ? [...verts].reverse() : verts;
}

/** Transform a list of faces in place / returning new list. */
export function transformFaces(faces, fn) {
    return faces.map((f) => ({ ...f, verts: f.verts.map(fn) }));
}

export function translateFaces(faces, dx, dy, dz) {
    return transformFaces(faces, ([x, y, z]) => [x + dx, y + dy, z + dz]);
}

export function rotateZFaces(faces, angle, cx = 0, cy = 0) {
    if (!angle) return faces;
    return transformFaces(faces, ([x, y, z]) => {
        const [rx, ry, rz] = rotateZ([x - cx, y - cy, z], angle);
        return [rx + cx, ry + cy, rz];
    });
}

export function rotateXFaces(faces, angle, cy = 0, cz = 0) {
    if (!angle) return faces;
    return transformFaces(faces, ([x, y, z]) => {
        const [rx, ry, rz] = rotateX([x, y - cy, z - cz], angle);
        return [rx, ry + cy, rz + cz];
    });
}

export function rotateYFaces(faces, angle, cx = 0, cz = 0) {
    if (!angle) return faces;
    return transformFaces(faces, ([x, y, z]) => {
        const [rx, ry, rz] = rotateY([x - cx, y, z - cz], angle);
        return [rx + cx, ry, rz + cz];
    });
}

/** Axis-aligned box centred on (cx, cy), spanning z0..z1. */
export function boxFaces(cx, cy, z0, w, d, h, color, opts = {}) {
    const x0 = cx - w / 2, x1 = cx + w / 2;
    const y0 = cy - d / 2, y1 = cy + d / 2;
    const z1 = z0 + h;
    const c = [cx, cy, z0 + h / 2];
    const quads = [
        [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], // top
        [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], // rear (-Y)
        [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], // front (+Y)
        [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], // left (-X)
        [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], // right (+X)
        [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]  // bottom
    ];
    return quads.map((q, i) => {
        const faceColor = i === 0 && opts.topColor ? opts.topColor : color;
        const faceTeam = i === 0 ? Boolean(opts.team || opts.teamTop) : Boolean(opts.team);
        return makeFace(orientOutward(q, c), faceColor, { ...opts, team: faceTeam });
    });
}

/** Tapered frustum / chamfered hull box (bottom w0×d0 at z0, top w1×d1 at z0+h). */
export function frustumBoxFaces(cx, cy, z0, w0, d0, w1, d1, h, color, opts = {}) {
    const z1 = z0 + h;
    const yShift = opts.yShift ?? 0;
    const b = [
        [cx - w0 / 2, cy - d0 / 2, z0],
        [cx + w0 / 2, cy - d0 / 2, z0],
        [cx + w0 / 2, cy + d0 / 2, z0],
        [cx - w0 / 2, cy + d0 / 2, z0]
    ];
    const t = [
        [cx - w1 / 2, cy + yShift - d1 / 2, z1],
        [cx + w1 / 2, cy + yShift - d1 / 2, z1],
        [cx + w1 / 2, cy + yShift + d1 / 2, z1],
        [cx - w1 / 2, cy + yShift + d1 / 2, z1]
    ];
    const c = [cx, cy + yShift * 0.5, z0 + h / 2];
    const faces = [
        makeFace(orientOutward([t[0], t[1], t[2], t[3]], c), opts.topColor || color, {
            ...opts,
            team: Boolean(opts.team || opts.teamTop)
        }),
        makeFace(orientOutward([b[3], b[2], b[1], b[0]], c), color, opts)
    ];
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        const sideTeam = Boolean(opts.team) || (opts.teamSides && (i === 1 || i === 3));
        faces.push(makeFace(orientOutward([b[i], b[j], t[j], t[i]], c), color, { ...opts, team: sideTeam }));
    }
    return faces;
}

/** Regular polygonal prism / cylinder along Z from z0 to z0+h. */
export function cylinderFaces(cx, cy, z0, rBottom, rTop, h, segments, color, opts = {}) {
    const z1 = z0 + h;
    const c = [cx, cy, z0 + h / 2];
    const b = [];
    const t = [];
    for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        b.push([cx + Math.cos(a) * rBottom, cy + Math.sin(a) * rBottom, z0]);
        t.push([cx + Math.cos(a) * rTop, cy + Math.sin(a) * rTop, z1]);
    }
    const faces = [];
    for (let i = 0; i < segments; i++) {
        const j = (i + 1) % segments;
        if (rBottom > 0.01 && rTop > 0.01) {
            faces.push(makeFace(orientOutward([b[i], b[j], t[j], t[i]], c), color, opts));
        } else if (rBottom > 0.01) {
            faces.push(makeFace(orientOutward([b[i], b[j], t[i]], c), color, opts));
        }
    }
    if (rTop > 0.01 && opts.capTop !== false) {
        faces.push(makeFace(orientOutward(t, c), opts.topColor || color, {
            ...opts,
            team: Boolean(opts.team || opts.teamTop)
        }));
    }
    if (rBottom > 0.01 && opts.capBottom !== false) {
        faces.push(makeFace(orientOutward([...b].reverse(), c), color, opts));
    }
    return faces;
}

/** Cylinder / barrel running along +Y from y0 to y1 at (cx, z). */
export function barrelFaces(cx, y0, y1, cz, radius, segments, color, opts = {}) {
    const faces = cylinderFaces(0, 0, 0, radius, opts.rEnd ?? radius, y1 - y0, segments, color, opts);
    // Rotate +Z cylinder to point along +Y
    return translateFaces(rotateXFaces(faces, -Math.PI / 2), cx, y0, cz);
}

/** Cylinder / axle running along +X from x0 to x1 at (cy, z). */
export function axleFaces(x0, x1, cy, cz, radius, segments, color, opts = {}) {
    const faces = cylinderFaces(0, 0, 0, radius, opts.rEnd ?? radius, x1 - x0, segments, color, opts);
    return translateFaces(rotateYFaces(faces, Math.PI / 2), x0, cy, cz);
}

/** Low-poly dome / sphere built from latitude bands. */
export function domeFaces(cx, cy, cz, rx, ry, rz, rings, segments, color, opts = {}) {
    const startPhi = opts.full ? -Math.PI / 2 : 0;
    const endPhi = Math.PI / 2;
    const centre = [cx, cy, cz + (opts.full ? 0 : rz * 0.25)];
    const grid = [];
    for (let r = 0; r <= rings; r++) {
        const phi = startPhi + (r / rings) * (endPhi - startPhi);
        const cp = Math.cos(phi);
        const sp = Math.sin(phi);
        const ring = [];
        for (let s = 0; s < segments; s++) {
            const theta = (s / segments) * Math.PI * 2;
            ring.push([cx + Math.cos(theta) * rx * cp, cy + Math.sin(theta) * ry * cp, cz + sp * rz]);
        }
        grid.push(ring);
    }
    const faces = [];
    for (let r = 0; r < rings; r++) {
        for (let s = 0; s < segments; s++) {
            const n = (s + 1) % segments;
            faces.push(makeFace(orientOutward([grid[r][s], grid[r][n], grid[r + 1][n], grid[r + 1][s]], centre), color, opts));
        }
    }
    return faces;
}

/** Build a convex extruded polygon prism along +Z from z0 to z0+h. */
export function prismFaces(points2d, z0, h, color, opts = {}) {
    const z1 = z0 + h;
    let sx = 0, sy = 0;
    for (const [x, y] of points2d) { sx += x; sy += y; }
    const c = [sx / points2d.length, sy / points2d.length, z0 + h / 2];
    const b = points2d.map(([x, y]) => [x, y, z0]);
    const t = points2d.map(([x, y]) => [x, y, z1]);
    const faces = [
        makeFace(orientOutward(t, c), opts.topColor || color, { ...opts, team: Boolean(opts.team || opts.teamTop) }),
        makeFace(orientOutward([...b].reverse(), c), color, opts)
    ];
    for (let i = 0; i < points2d.length; i++) {
        const j = (i + 1) % points2d.length;
        faces.push(makeFace(orientOutward([b[i], b[j], t[j], t[i]], c), color, opts));
    }
    return faces;
}

/** Small glowing muzzle flash star burst around (cx, cy, cz). */
export function muzzleFlashFaces(cx, cy, cz, radius, color = "#FFE066") {
    const faces = [];
    faces.push(...domeFaces(cx, cy, cz, radius * 0.55, radius * 0.85, radius * 0.55, 2, 6, "#FFF7CC", {
        emissive: true,
        full: true,
        noShadow: true
    }));
    faces.push(...cylinderFaces(cx, cy + radius * 0.4, cz - radius * 0.15, radius * 0.85, 0.2, radius * 0.3, 5, color, {
        emissive: true,
        noShadow: true
    }));
    return faces;
}

/** Build animated dual tracks (with stepping link bars during `move`). */
export function tracksFaces(offsetX, cy, length, width, height, { frame = 0, frames = 1, isMoving = false, color = "#2A2E33", linkColor = "#60666E", skirtColor = null, skirtTeam = false } = {}) {
    const out = [];
    for (const side of [-1, 1]) {
        const x = side * offsetX;
        out.push(...boxFaces(x, cy, 0, width, length, height, color));
        // Chamfered front/rear track rollers
        out.push(...boxFaces(x, cy + length / 2 + 0.6, 0.8, width * 0.96, 1.8, height - 1.6, color));
        out.push(...boxFaces(x, cy - length / 2 - 0.6, 0.8, width * 0.96, 1.8, height - 1.6, color));
        // Stepping tread cleats (visually advance each move frame)
        const step = 4.5;
        const shift = isMoving ? (frame / Math.max(1, frames)) * step : 0;
        for (let y = -length / 2 + 1 + shift; y < length / 2 - 1; y += step) {
            out.push(...boxFaces(x, cy + y, height - 0.4, width + 0.4, 1.4, 0.9, linkColor));
        }
        if (skirtColor) {
            out.push(...boxFaces(x + side * (width * 0.15), cy, height - 1.8, width * 0.85, length - 1.5, 2.2, skirtColor, {
                team: skirtTeam,
                topColor: skirtColor
            }));
        }
    }
    return out;
}

/** Add a crisp 1px dark exterior silhouette outline (#14181D @ 85%) on base layer. */
export function applySilhouetteOutline(ctx, width, height) {
    const img = ctx.getImageData(0, 0, width, height);
    const data = img.data;
    const len = width * height;
    const alpha = new Uint8Array(len);
    for (let i = 0; i < len; i++) alpha[i] = data[i * 4 + 3];

    const [or, og, ob, oa] = OUTLINE_RGBA;
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const idx = y * width + x;
            // Only outline empty/semi-empty pixels touching solid sprite body (not faint shadow)
            if (alpha[idx] > 40) continue;
            const touches =
                (x > 0 && alpha[idx - 1] > 180) ||
                (x + 1 < width && alpha[idx + 1] > 180) ||
                (y > 0 && alpha[idx - width] > 180) ||
                (y + 1 < height && alpha[idx + width] > 180);
            if (!touches) continue;
            const p = idx * 4;
            if (alpha[idx] === 0) {
                data[p] = or;
                data[p + 1] = og;
                data[p + 2] = ob;
                data[p + 3] = oa;
            } else {
                // Blend outline cleanly over soft shadow edge
                const a = oa / 255;
                data[p] = Math.round(or * a + data[p] * (1 - a));
                data[p + 1] = Math.round(og * a + data[p + 1] * (1 - a));
                data[p + 2] = Math.round(ob * a + data[p + 2] * (1 - a));
                data[p + 3] = Math.max(alpha[idx], oa);
            }
        }
    }
    ctx.putImageData(img, 0, 0);
}

/**
 * Draw projected contact shadow onto ground plane cast toward 135° (+X, -Y in world).
 * Aircraft pass `shadowOffset: [16, 22]` and `shadowScale: 0.85`.
 */
function drawShadow(ctx, rotatedFaces, scale, originX, originY, { shadowOffset = [0, 0], shadowScale = 1, isAir = false } = {}) {
    ctx.save();
    ctx.fillStyle = isAir ? "rgba(8, 10, 14, 0.30)" : SHADOW_FILL;
    for (const f of rotatedFaces) {
        if (f.noShadow || f.emissive) continue;
        ctx.beginPath();
        for (let i = 0; i < f.verts.length; i++) {
            const [wx, wy, wz] = f.verts[i];
            const sx = wx * shadowScale + wz * 0.42 + shadowOffset[0];
            const sy = wy * shadowScale - wz * 0.42 - shadowOffset[1];
            const [px, py] = projectPoint([sx, sy, 0], scale, originX, originY);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
    }
    ctx.restore();
}

/**
 * Render a list of 3D faces onto a 2D Canvas context for `layer` ("base" | "team").
 *
 * For `layer === "team"`, non-team faces erase previously drawn team pixels with
 * `destination-out` so turrets, barrels, coils and hulls occlude team paint cleanly.
 */
export function renderMesh(ctx, rawFaces, {
    layer = "base",
    angle = 0,
    width,
    height,
    anchor = [0.5, 0.5],
    scale = 1,
    offsetX = 0,
    offsetY = 0,
    charAmount = 0,
    outline = true,
    shadow = true,
    isAir = false,
    shadowOffset = isAir ? [10, 14] : [0, 0],
    shadowScale = isAir ? 0.82 : 1,
    deathTilt = 0,
    solidSilhouette = false
} = {}) {
    const originX = width * anchor[0] + offsetX;
    const originY = height * anchor[1] + offsetY;

    // Optional death tilt/collapse
    const posed = deathTilt ? rotateYFaces(rawFaces, deathTilt) : rawFaces;
    const rotated = rotateZFaces(posed, angle);

    if (layer === "base" && shadow && !solidSilhouette) {
        drawShadow(ctx, rotated, scale, originX, originY, { shadowOffset, shadowScale, isAir });
    }

    // Back-face cull (view direction in world space is (0, -1, +1) normalized)
    // Depth sort far-to-near (smaller depth drawn first)
    const drawList = [];
    for (const f of rotated) {
        const n = faceNormal(f.verts);
        // Camera looks from (0, -inf, +inf) toward origin -> vector toward camera is (0, -0.707, +0.707)
        const viewDot = (-n[1] + n[2]) * LIFT;
        if (viewDot < -0.04) continue;
        let avgDepth = 0;
        for (const v of f.verts) avgDepth += -v[1] * 0.92 + v[2] * (isAir ? 1.18 : 1.02);
        avgDepth /= f.verts.length;
        drawList.push({ f, n, depth: avgDepth });
    }
    drawList.sort((a, b) => a.depth - b.depth);

    ctx.save();
    for (const { f, n } of drawList) {
        ctx.beginPath();
        for (let i = 0; i < f.verts.length; i++) {
            const [px, py] = projectPoint(f.verts[i], scale, originX, originY);
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();

        if (layer === "team") {
            if (f.team && !f.emissive) {
                const shade = computeTeamShade(n);
                ctx.globalCompositeOperation = "source-over";
                ctx.globalAlpha = 1;
                ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
                ctx.fill();
            } else {
                // Occlude any team paint behind this non-team foreground part
                ctx.globalCompositeOperation = "destination-out";
                ctx.globalAlpha = 1;
                ctx.fillStyle = "#000000";
                ctx.fill();
            }
            continue;
        }

        if (solidSilhouette) {
            ctx.fillStyle = "#000000";
            ctx.fill();
            continue;
        }

        const [r, g, b] = computeLight(n, f.color, { emissive: f.emissive, charAmount });
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fill();
        // Faint facet seam stroke closes antialiasing gaps between adjoining polygons
        ctx.strokeStyle = f.emissive
            ? `rgba(${r},${g},${b},0.65)`
            : `rgba(${Math.max(0, r - 24)},${Math.max(0, g - 24)},${Math.max(0, b - 24)},0.45)`;
        ctx.lineWidth = 0.65;
        ctx.stroke();
    }
    ctx.restore();

    if (layer === "base" && outline && !solidSilhouette) {
        applySilhouetteOutline(ctx, width, height);
    }
}

/** Shared death animation pose factors for the 4-frame death sequence (0..3). */
export function deathPose(frame, frames = 4) {
    const t = Math.min(1, frame / Math.max(1, frames - 1));
    return {
        charAmount: t * 0.85,
        tilt: t * 0.34,
        sinkZ: -t * 2.5,
        showFlash: frame === 0 || frame === 1,
        flashRadius: frame === 0 ? 9 : 6
    };
}
