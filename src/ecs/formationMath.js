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
export const VALID_FORMATIONS = Object.freeze(["box", "line", "wedge", "column", "echelon"]);
export const MARCH_ROLES = Object.freeze(["scout", "tank", "infantry", "gun", "truck"]);
export const MARCH_ROLE_ORDER = Object.freeze({ scout: 0, tank: 1, infantry: 2, gun: 3, truck: 4 });

/**
 * Classify a unit entity or descriptor into its combined-arms march echelon:
 *   scout -> tank -> infantry -> gun -> truck
 */
export function classifyMarchRole(input, tileSize = 48) {
    if (!input) return "tank";
    let unitType = "";
    let unitClass = "";
    let movementClass = "";
    let isBuilder = false;
    let hasWeapon = null;
    let minRange = 0;
    let range = 0;
    let trajectory = "";
    let targets = null;

    if (typeof input.getComponent === "function") {
        const unit = input.getComponent("UnitComponent") || [...(input.components?.values() || [])].find((c) => c.constructor?.name === "UnitComponent");
        const movement = input.getComponent("MovementComponent") || [...(input.components?.values() || [])].find((c) => c.constructor?.name === "MovementComponent");
        const combat = input.getComponent("CombatComponent") || [...(input.components?.values() || [])].find((c) => c.constructor?.name === "CombatComponent");
        unitType = String(unit?.unitType || "");
        unitClass = String(unit?.unitClass || "");
        isBuilder = Boolean(unit?.isBuilder);
        movementClass = String(movement?.movementClass || "");
        if (combat) {
            hasWeapon = Boolean(combat.weapon !== null || combat.damage > 0);
        } else if (
            input.hasComponent?.("SupplySourceComponent")
            || input.hasComponent?.("HarvesterComponent")
            || input.hasComponent?.("FoodHarvesterComponent")
            || input.hasComponent?.("MobileMineComponent")
            || input.hasComponent?.("MetalTruckComponent")
        ) {
            hasWeapon = false;
        } else {
            hasWeapon = null;
        }
        minRange = Number(combat?.minRange) || 0;
        range = Number(combat?.range) || 0;
        trajectory = String(combat?.weapon?.trajectory || "");
        targets = Array.isArray(combat?.weapon?.targets) ? combat.weapon.targets : null;
    } else {
        unitType = String(input.unitType || "");
        unitClass = String(input.unitClass || input.class || "");
        isBuilder = Boolean(input.isBuilder);
        movementClass = String(input.movementClass || "");
        if (input.hasWeapon !== undefined) hasWeapon = Boolean(input.hasWeapon);
        else if (input.weapon !== undefined) hasWeapon = Boolean(input.weapon);
        minRange = Number(input.minRange) || 0;
        range = Number(input.range) || 0;
        trajectory = String(input.trajectory || "");
        targets = Array.isArray(input.targets) ? input.targets : null;
    }

    if (movementClass === "infantry" || unitClass === "infantry") return "infantry";
    if (unitType === "scout" || /scout|recon|spotter|motorcycle|patrol-car/i.test(unitType)) return "scout";
    if (
        isBuilder
        || hasWeapon === false
        || /supply-truck|mine-truck|oil-rig|oil-tanker|scrap-truck|decoy-truck|smoke-truck|computing-truck|harvester|builder|mobile-mine|tender|reclaimer|cutter|train/i.test(unitType)
    ) {
        return "truck";
    }
    const aaOnly = Boolean(targets && targets.length === 1 && targets[0] === "air");
    if (
        unitType === "artillery"
        || unitType === "aa"
        || /artillery|howitzer|mortar|rocket-truck|flak|missile/i.test(unitType)
        || minRange > 0
        || range >= 6.5 * tileSize
        || trajectory === "ballistic"
        || aaOnly
    ) {
        return "gun";
    }
    return "tank";
}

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
            isDrag: false,
            formation: VALID_FORMATIONS.includes(formation) ? formation : "box",
            hasEchelons: false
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
    const tagged = units.map((u) => ({
        ...u,
        marchRole: u.marchRole || classifyMarchRole(typeof u.entity?.getComponent === "function" ? u.entity : u, ts),
        navWidth: tileMap ? Math.max(1, Math.floor(Number(u.navWidth) || 1)) : 1
    }));
    const distinctRoles = new Set(tagged.map((u) => u.marchRole));

    const unitSpacing = (u) => (u.navWidth > 1 ? Math.max(baseSpacing, u.navWidth * ts) : baseSpacing);
    const sortFront = (list) => [...list].sort((a, b) => {
        const pa = (Number(a.x) || 0) * fx + (Number(a.y) || 0) * fy;
        const pb = (Number(b.x) || 0) * fx + (Number(b.y) || 0) * fy;
        if (Math.abs(pb - pa) > 1e-3) return pb - pa;
        return (a.id ?? 0) - (b.id ?? 0);
    });
    const sortRight = (list) => [...list].sort((a, b) => {
        const pa = (Number(a.x) || 0) * rx + (Number(a.y) || 0) * ry;
        const pb = (Number(b.x) || 0) * rx + (Number(b.y) || 0) * ry;
        if (Math.abs(pa - pb) > 1e-3) return pa - pb;
        return (a.id ?? 0) - (b.id ?? 0);
    });
    const orderBand = (list, cols) => {
        const byFront = sortFront(list);
        const rows = [];
        for (let i = 0; i < byFront.length; i += cols) {
            rows.push(sortRight(byFront.slice(i, i + cols)));
        }
        return rows;
    };
    const assignRowRights = (rowMembers) => {
        const widths = rowMembers.map((u) => unitSpacing(u));
        const totalW = widths.reduce((a, b) => a + b, 0);
        let cursor = -totalW / 2;
        return rowMembers.map((u, idx) => {
            const w = widths[idx];
            const localRight = cursor + w / 2;
            cursor += w;
            return { member: u, localRight, depth: w };
        });
    };

    // Column mode (no drag): tight 2-abreast march column (1-abreast for wide vehicles) ordered by role
    if (mode === "column" && !hasDrag) {
        const ordered = [...tagged].sort((a, b) => {
            const ra = MARCH_ROLE_ORDER[a.marchRole] ?? 1;
            const rb = MARCH_ROLE_ORDER[b.marchRole] ?? 1;
            if (ra !== rb) return ra - rb;
            const pa = (Number(a.x) || 0) * fx + (Number(a.y) || 0) * fy;
            const pb = (Number(b.x) || 0) * fx + (Number(b.y) || 0) * fy;
            if (Math.abs(pb - pa) > 1e-3) return pb - pa;
            return (a.id ?? 0) - (b.id ?? 0);
        });
        const rows = [];
        for (let i = 0; i < ordered.length;) {
            const cur = ordered[i];
            if (cur.navWidth >= 2 || i + 1 >= ordered.length || ordered[i + 1].navWidth >= 2) {
                rows.push(assignRowRights([cur]));
                i += 1;
            } else {
                rows.push(assignRowRights(sortRight([cur, ordered[i + 1]])));
                i += 2;
            }
        }
        const rowDepths = rows.map((r) => Math.max(...r.map((x) => x.depth)));
        const totalDepth = rowDepths.reduce((a, b) => a + b, 0);
        const usedKeys = tileMap ? new Set() : null;
        const slots = [];
        let cursorBack = -totalDepth / 2;
        for (let r = 0; r < rows.length; r++) {
            const localBack = cursorBack + rowDepths[r] / 2;
            cursorBack += rowDepths[r];
            for (let c = 0; c < rows[r].length; c++) {
                const { member, localRight } = rows[r][c];
                const rawX = centerX + rx * localRight - fx * localBack;
                const rawY = centerY + ry * localRight - fy * localBack;
                const placed = tileMap
                    ? nudgeSlotToPassable(tileMap, rawX, rawY, member.movementClass || "tracked", member.navWidth || 1, usedKeys)
                    : { x: rawX, y: rawY };
                slots.push({
                    id: member.id,
                    entity: member.entity,
                    x: placed.x,
                    y: placed.y,
                    rank: r,
                    col: c,
                    marchRole: member.marchRole,
                    localRight,
                    localBack,
                    columnIndex: slots.length
                });
            }
        }
        return {
            slots,
            centerX,
            centerY,
            headingAngle,
            forward: { x: fx, y: fy },
            right: { x: rx, y: ry },
            isDrag: false,
            formation: "column",
            hasEchelons: distinctRoles.size >= 2
        };
    }

    // Combined-arms echelon layout: scouts ahead, tanks front center with infantry beside & behind, guns, trucks
    if (distinctRoles.size >= 2) {
        const scouts = tagged.filter((u) => u.marchRole === "scout");
        const tanks = tagged.filter((u) => u.marchRole === "tank");
        const infantry = tagged.filter((u) => u.marchRole === "infantry");
        const guns = tagged.filter((u) => u.marchRole === "gun");
        const trucks = tagged.filter((u) => u.marchRole === "truck");

        const frontCols = hasDrag
            ? Math.max(2, Math.min(tagged.length, Math.floor(dragLen / baseSpacing) + 1))
            : (mode === "line"
                ? Math.max(2, tagged.length)
                : Math.max(3, Math.ceil(Math.sqrt(tagged.length) * 1.15)));

        const rowEntries = [];
        const addBandRows = (rows, extraGapAfter = 0) => {
            for (let i = 0; i < rows.length; i++) {
                rowEntries.push({
                    items: assignRowRights(rows[i]),
                    gapAfter: i === rows.length - 1 ? extraGapAfter : 0
                });
            }
        };

        // 1. Scouts ahead (vanguard)
        if (scouts.length > 0) {
            const scoutRows = orderBand(scouts, Math.max(2, frontCols));
            addBandRows(scoutRows, 0.35 * baseSpacing);
        }

        // 2. Tanks in front center, infantry flanking beside them and filling ranks immediately behind
        if (tanks.length > 0) {
            const sortedInf = sortFront(infantry);
            const wingReserve = infantry.length >= 2 && frontCols >= 4
                ? Math.min(4, Math.max(2, Math.floor(frontCols * 0.35)))
                : 0;
            const tankCols = Math.max(1, frontCols - wingReserve);
            const tankRows = orderBand(tanks, tankCols);
            let infCursor = 0;
            for (const rowTanks of tankRows) {
                const wingRoom = Math.max(0, frontCols - rowTanks.length);
                const flankCount = Math.min(wingRoom, sortedInf.length - infCursor);
                const flanks = sortRight(sortedInf.slice(infCursor, infCursor + flankCount));
                infCursor += flankCount;
                const leftCount = Math.floor(flanks.length / 2);
                const combined = [...flanks.slice(0, leftCount), ...rowTanks, ...flanks.slice(leftCount)];
                rowEntries.push({ items: assignRowRights(combined), gapAfter: 0 });
            }
            const remainingInf = sortedInf.slice(infCursor);
            if (remainingInf.length > 0) {
                addBandRows(orderBand(remainingInf, frontCols), 0);
            }
        } else if (infantry.length > 0) {
            addBandRows(orderBand(infantry, frontCols), 0);
        }

        // 3. Guns behind infantry & tanks
        if (guns.length > 0) {
            addBandRows(orderBand(guns, frontCols), 0);
        }

        // 4. Trucks in protected rear
        if (trucks.length > 0) {
            addBandRows(orderBand(trucks, frontCols), 0);
        }

        // Spread scouts evenly across frontage when there is more than one scout
        const maxRowWidth = Math.max(...rowEntries.map((r) => r.items.reduce((s, it) => s + it.depth, 0)), baseSpacing);
        if (scouts.length > 1 && rowEntries.length > 0 && rowEntries[0].items.every((it) => it.member.marchRole === "scout")) {
            const scoutRow = rowEntries[0].items;
            const spread = Math.min(maxRowWidth * 0.8, (scoutRow.length - 1) * baseSpacing * 1.4);
            if (spread > (scoutRow.length - 1) * baseSpacing) {
                for (let i = 0; i < scoutRow.length; i++) {
                    scoutRow[i].localRight = -spread / 2 + (spread * i) / (scoutRow.length - 1);
                }
            }
        }

        const rowDepths = rowEntries.map((r) => Math.max(...r.items.map((it) => it.depth)));
        const totalDepth = rowDepths.reduce((a, b) => a + b, 0) + rowEntries.reduce((a, r) => a + r.gapAfter, 0);
        const usedKeys = tileMap ? new Set() : null;
        const slots = [];
        let cursorBack = -totalDepth / 2;

        for (let r = 0; r < rowEntries.length; r++) {
            const localBack = cursorBack + rowDepths[r] / 2;
            cursorBack += rowDepths[r] + rowEntries[r].gapAfter;
            for (let c = 0; c < rowEntries[r].items.length; c++) {
                const { member, localRight } = rowEntries[r].items[c];
                const rawX = centerX + rx * localRight - fx * localBack;
                const rawY = centerY + ry * localRight - fy * localBack;
                const placed = tileMap
                    ? nudgeSlotToPassable(tileMap, rawX, rawY, member.movementClass || "tracked", member.navWidth || 1, usedKeys)
                    : { x: rawX, y: rawY };
                slots.push({
                    id: member.id,
                    entity: member.entity,
                    x: placed.x,
                    y: placed.y,
                    rank: r,
                    col: c,
                    marchRole: member.marchRole,
                    localRight,
                    localBack,
                    columnIndex: 0
                });
            }
        }

        const colOrder = [...slots].sort((a, b) => (
            (MARCH_ROLE_ORDER[a.marchRole] - MARCH_ROLE_ORDER[b.marchRole])
            || (a.rank - b.rank)
            || (a.col - b.col)
            || (a.id - b.id)
        ));
        colOrder.forEach((s, idx) => { s.columnIndex = idx; });

        return {
            slots,
            centerX,
            centerY,
            headingAngle,
            forward: { x: fx, y: fy },
            right: { x: rx, y: ry },
            isDrag: hasDrag,
            formation: hasDrag ? "line" : (mode === "box" ? "echelon" : mode),
            hasEchelons: true
        };
    }

    // Group units by navWidth so narrow frontline units stand ahead of wide vehicles (single-role U04 path)
    const byWidth = new Map();
    for (const u of tagged) {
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
                col: ls.col,
                marchRole: member.marchRole,
                localRight: ls.localRight,
                localBack: back,
                columnIndex: slots.length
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
        isDrag: hasDrag,
        formation: mode,
        hasEchelons: false
    };
}
