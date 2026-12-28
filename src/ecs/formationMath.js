/**
 * Pure deterministic math for group movement, oriented formations, right-drag
 * formation lines, anti-crossing slot assignment, passable-tile clamping, and
 * DS19 expanded group arrival radii (U04, Q43).
 *
 * Zero PIXI, DOM, wall-clock timers, or Math.random so every calculation is
 * unit-tested in Node and identical across lockstep peers.
 */

export const FORMATION_DRAG_THRESHOLD_PX = 14;
export const DEFAULT_FORMATION_SPACING_PX = 52;
export const DEFAULT_UNIT_RADIUS_PX = 18;
export const VALID_FORMATIONS = Object.freeze(["box", "line", "wedge"]);

/**
 * DS19 §3 group arrival radius:
 *   baseRadiusPx + 0.75 * unitRadiusPx * sqrt(groupSize)
 * for multi-unit groups (`groupSize > 1`), preventing perpetual orbiting on
 * crowded or partially occupied destinations.
 */
export function computeGroupArrivalRadius(
    baseRadiusPx = 5,
    unitRadiusPx = DEFAULT_UNIT_RADIUS_PX,
    groupSize = 1
) {
    const base = Math.max(1, Number(baseRadiusPx) || 1);
    const size = Math.max(1, Math.floor(Number(groupSize) || 1));
    if (size <= 1) return base;
    const radius = Math.max(4, Number(unitRadiusPx) || DEFAULT_UNIT_RADIUS_PX);
    return base + 0.75 * radius * Math.sqrt(size);
}

/** Check whether a tile footprint `(tx, ty, navWidth x navWidth)` is passable. */
export function isFormationTilePassable(tileMap, tx, ty, movementClass = "tracked", navWidth = 1) {
    if (!tileMap) return true;
    const w = Math.max(1, Math.floor(Number(navWidth) || 1));
    const half = Math.floor((w - 1) / 2);
    const minX = tx - half;
    const minY = ty - half;
    if (minX < 0 || minY < 0 || minX + w > tileMap.width || minY + w > tileMap.height) {
        return false;
    }
    if (movementClass === "air") return true;
    if (typeof tileMap.isPassable !== "function") return true;
    const resolvedClass = movementClass === "ground" ? "tracked" : movementClass;
    for (let dy = 0; dy < w; dy++) {
        for (let dx = 0; dx < w; dx++) {
            if (!tileMap.isPassable(minX + dx, minY + dy, resolvedClass)) return false;
        }
    }
    return true;
}

/**
 * Deterministically nudge a world coordinate `(x, y)` onto the nearest free
 * passable tile center not already reserved in `usedKeys`.
 */
export function nudgeSlotToPassable(
    tileMap,
    x,
    y,
    movementClass = "tracked",
    navWidth = 1,
    usedKeys = null,
    maxRadiusTiles = 5
) {
    if (!tileMap || !tileMap.tileSize) return { x, y };
    const ts = tileMap.tileSize;
    const originTx = Math.max(0, Math.min(tileMap.width - 1, Math.floor(x / ts)));
    const originTy = Math.max(0, Math.min(tileMap.height - 1, Math.floor(y / ts)));
    const keyOf = (tx, ty) => `${tx},${ty}`;

    if (
        isFormationTilePassable(tileMap, originTx, originTy, movementClass, navWidth)
        && (!usedKeys || !usedKeys.has(keyOf(originTx, originTy)))
    ) {
        if (usedKeys) usedKeys.add(keyOf(originTx, originTy));
        return { x, y };
    }

    for (let r = 1; r <= maxRadiusTiles; r++) {
        let best = null;
        let bestDistSq = Infinity;
        for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
                const tx = originTx + dx;
                const ty = originTy + dy;
                if (!isFormationTilePassable(tileMap, tx, ty, movementClass, navWidth)) continue;
                if (usedKeys && usedKeys.has(keyOf(tx, ty))) continue;
                const dSq = dx * dx + dy * dy;
                if (dSq < bestDistSq) {
                    bestDistSq = dSq;
                    best = { tx, ty };
                }
            }
        }
        if (best) {
            if (usedKeys) usedKeys.add(keyOf(best.tx, best.ty));
            return { x: (best.tx + 0.5) * ts, y: (best.ty + 0.5) * ts };
        }
    }

    return { x, y };
}

/** Generate unrotated local `(colOffset, rankOffset)` positions for a block of `count` units. */
function localFormationGrid(count, formation, spacing, dragCols = null) {
    const offsets = [];
    if (count <= 0) return offsets;

    if (formation === "wedge" && !dragCols) {
        let rank = 0;
        let placed = 0;
        while (placed < count) {
            const rowSize = Math.min(count - placed, Math.min(rank + 1, 5));
            for (let c = 0; c < rowSize; c++) {
                offsets.push({
                    localRight: (c - (rowSize - 1) / 2) * spacing,
                    localBack: rank * spacing,
                    rank,
                    col: c
                });
            }
            placed += rowSize;
            rank++;
        }
        return offsets;
    }

    const cols = dragCols
        ? Math.max(1, Math.min(count, dragCols))
        : formation === "line"
            ? count
            : Math.ceil(Math.sqrt(count));
    const ranks = Math.ceil(count / cols);

    for (let i = 0; i < count; i++) {
        const rank = Math.floor(i / cols);
        const col = i % cols;
        const rowSize = Math.min(cols, count - rank * cols);
        offsets.push({
            localRight: (col - (rowSize - 1) / 2) * spacing,
            localBack: (rank - (ranks - 1) / 2) * spacing,
            rank,
            col
        });
    }
    return offsets;
}

/**
 * Compute deterministic, oriented, non-overlapping world-space formation slots
 * for a list of unit descriptors `{ id, entity, x, y, navWidth, movementClass }`.
 *
 * When `dragEndX/Y` are supplied with length >= `0.5 * defaultSpacing`, the
 * front rank stretches evenly along the dragged line and wraps extra units
 * cleanly into subsequent ranks facing perpendicular to the line.
 */
export function computeOrientedFormationSlots({
    units = [],
    targetX = 0,
    targetY = 0,
    dragEndX = null,
    dragEndY = null,
    formation = "box",
    defaultSpacing = DEFAULT_FORMATION_SPACING_PX,
    tileMap = null
} = {}) {
    if (!Array.isArray(units) || units.length === 0) {
        return {
            slots: [],
            centerX: targetX,
            centerY: targetY,
            headingAngle: 0,
            forward: { x: 1, y: 0 },
            right: { x: 0, y: 1 },
            isDrag: false
        };
    }

    const ts = tileMap?.tileSize || 48;
    const baseSpacing = Math.max(24, Number(defaultSpacing) || DEFAULT_FORMATION_SPACING_PX);
    const mode = VALID_FORMATIONS.includes(formation) ? formation : "box";

    // Deterministic centroid of the selected group
    let sumX = 0;
    let sumY = 0;
    for (const u of units) {
        sumX += Number(u.x) || 0;
        sumY += Number(u.y) || 0;
    }
    const centroidX = sumX / units.length;
    const centroidY = sumY / units.length;

    const hasDrag = Number.isFinite(dragEndX) && Number.isFinite(dragEndY)
        && Math.hypot(dragEndX - targetX, dragEndY - targetY) >= 12;

    let centerX = targetX;
    let centerY = targetY;
    let fx = 1;
    let fy = 0;
    let rx = 0;
    let ry = 1;
    let dragLen = 0;

    if (hasDrag) {
        const dx = dragEndX - targetX;
        const dy = dragEndY - targetY;
        dragLen = Math.hypot(dx, dy);
        rx = dx / dragLen;
        ry = dy / dragLen;
        centerX = (targetX + dragEndX) / 2;
        centerY = (targetY + dragEndY) / 2;
        // Forward normal points from the group centroid toward the dragged line
        const toLineX = centerX - centroidX;
        const toLineY = centerY - centroidY;
        const n1x = ry;
        const n1y = -rx;
        const n2x = -ry;
        const n2y = rx;
        if (toLineX * n1x + toLineY * n1y >= toLineX * n2x + toLineY * n2y) {
            fx = n1x;
            fy = n1y;
        } else {
            fx = n2x;
            fy = n2y;
        }
    } else {
        const vx = targetX - centroidX;
        const vy = targetY - centroidY;
        const vLen = Math.hypot(vx, vy);
        if (vLen > 1) {
            fx = vx / vLen;
            fy = vy / vLen;
        }
        rx = -fy;
        ry = fx;
    }

    const headingAngle = Math.atan2(fy, fx);

    // Group units by navWidth so narrow frontline units stand ahead of wide vehicles
    const byWidth = new Map();
    for (const u of units) {
        const width = tileMap ? Math.max(1, Math.floor(Number(u.navWidth) || 1)) : 1;
        if (!byWidth.has(width)) byWidth.set(width, []);
        byWidth.get(width).push(u);
    }

    const blocks = [...byWidth.entries()]
        .sort(([a], [b]) => a - b)
        .map(([width, members]) => {
            const spacing = width > 1 ? Math.max(baseSpacing, width * ts) : baseSpacing;
            const dragCols = hasDrag
                ? Math.max(1, Math.min(members.length, Math.floor(dragLen / spacing) + 1))
                : null;
            const localSlots = localFormationGrid(members.length, hasDrag ? "line" : mode, spacing, dragCols);
            // Tactical squads/drags use front-to-back then per-rank left-to-right ordering; large crowds keep right-projection ordering for dynamic back-filling
            const useTwoStage = hasDrag || members.length <= 12;
            const orderedMembers = [...members].sort((a, b) => {
                const pa = useTwoStage
                    ? (Number(a.x) || 0) * fx + (Number(a.y) || 0) * fy
                    : (Number(a.x) || 0) * rx + (Number(a.y) || 0) * ry;
                const pb = useTwoStage
                    ? (Number(b.x) || 0) * fx + (Number(b.y) || 0) * fy
                    : (Number(b.x) || 0) * rx + (Number(b.y) || 0) * ry;
                if (Math.abs(pa - pb) > 1e-3) return useTwoStage ? pb - pa : pa - pb;
                return (a.id ?? 0) - (b.id ?? 0);
            });
            const minBack = Math.min(...localSlots.map((s) => s.localBack)) - spacing * 0.5;
            const maxBack = Math.max(...localSlots.map((s) => s.localBack)) + spacing * 0.5;
            return { members: orderedMembers, useTwoStage, localSlots, spacing, minBack, maxBack, depth: maxBack - minBack };
        });

    const totalDepth = blocks.reduce((sum, b) => sum + b.depth, 0);
    let cursorBack = -totalDepth / 2;
    const usedKeys = tileMap ? new Set() : null;
    const slots = [];
    let rankOffset = 0;

    for (const block of blocks) {
        const blockCenterBack = cursorBack - block.minBack;
        // Order slots front-to-back, left-to-right; within each rank slice sort assigned members left-to-right for squads/drags
        const orderedSlots = [...block.localSlots].sort((a, b) => (a.rank - b.rank) || (a.localRight - b.localRight));
        let rankedMembers;
        if (block.useTwoStage) {
            rankedMembers = [];
            for (let start = 0; start < orderedSlots.length;) {
                const rank = orderedSlots[start].rank;
                let end = start + 1;
                while (end < orderedSlots.length && orderedSlots[end].rank === rank) end++;
                const slice = block.members.slice(start, end).sort((a, b) => {
                    const pa = (Number(a.x) || 0) * rx + (Number(a.y) || 0) * ry;
                    const pb = (Number(b.x) || 0) * rx + (Number(b.y) || 0) * ry;
                    if (Math.abs(pa - pb) > 1e-3) return pa - pb;
                    return (a.id ?? 0) - (b.id ?? 0);
                });
                rankedMembers.push(...slice);
                start = end;
            }
        } else {
            rankedMembers = block.members;
        }
        let maxRankInBlock = 0;

        for (let i = 0; i < rankedMembers.length; i++) {
            const member = rankedMembers[i];
            const ls = orderedSlots[i];
            const back = blockCenterBack + ls.localBack;
            const rawX = centerX + rx * ls.localRight - fx * back;
            const rawY = centerY + ry * ls.localRight - fy * back;
            const placed = tileMap
                ? nudgeSlotToPassable(tileMap, rawX, rawY, member.movementClass || "tracked", member.navWidth || 1, usedKeys)
                : { x: rawX, y: rawY };
            slots.push({
                id: member.id,
                entity: member.entity,
                x: placed.x,
                y: placed.y,
                rank: rankOffset + ls.rank,
                col: ls.col
            });
            if (ls.rank > maxRankInBlock) maxRankInBlock = ls.rank;
        }
        rankOffset += maxRankInBlock + 1;
        cursorBack += block.depth;
    }

    return {
        slots,
        centerX,
        centerY,
        headingAngle,
        forward: { x: fx, y: fy },
        right: { x: rx, y: ry },
        isDrag: hasDrag
    };
}
