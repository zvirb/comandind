/**
 * Mining districts: ores that lie together as they do in real mining areas (M53).
 *
 * The map is divided into three kinds of country, read from
 * `public/assets/data/mining-districts.json`:
 * - ironstone country round every start: iron ore (steel) with limestone (concrete);
 * - copper mountains: copper in the middle, iron ore round it, limestone at the edge;
 * - oil basins: several seeps close together, limestone at the border, no metal.
 *
 * A pit's patches take the materials of its country by the shares in the data
 * file; each patch has one main material, and some of a second one comes up
 * with it (`pocket.byproduct`). See docs/gameplay/where-ore-lies.md.
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random.
 */

import { MINING_DISTRICT_JSON as districtData } from "./miningDistrictData.js";

export const MINING_DISTRICT_DATA = Object.freeze(districtData);
export const DISTRICT_KINDS = Object.freeze(["ironstone", "copper", "oil"]);
export const METALS = Object.freeze(["steel", "copper"]);

const round = (v) => Math.round(v);
const symRound = (v) => (v < 0 ? -Math.round(-v) : Math.round(v));

/** The district kind a generated pit belongs to, from its id (`steel-p0`, `copper-exp-1`, `oil-limestone-2`). */
export function districtKindOfSite(site) {
    if (!site) return null;
    if (site.districtKind && DISTRICT_KINDS.includes(site.districtKind)) return site.districtKind;
    const id = String(site.id || "");
    if (id.startsWith("oil-limestone-")) return "oil";
    if (id.startsWith("copper-")) return "copper";
    if (/^(steel|concrete)-p\d+$/.test(id)) return "ironstone";
    return null;
}

/** The second material that comes up with `material`, and its share: `{ material, share }` or null. */
export function byproductOf(material) {
    const b = MINING_DISTRICT_DATA.byproducts?.[material];
    return b && b.material && b.share > 0 ? { material: b.material, share: b.share } : null;
}

/**
 * The stone every pit gives up as it is dug, hauled as concrete (crushed stone is
 * concrete's aggregate): `{ material, share }`, or null for a limestone patch,
 * whose stone is its own material already.
 */
export function stoneOf(material) {
    const st = MINING_DISTRICT_DATA.stone;
    if (!st || !st.material || !(st.share > 0) || material === st.material) return null;
    return { material: st.material, share: st.share };
}

function pocketAmount(pocket) {
    if (Number.isFinite(pocket?.amount) && pocket.amount > 0) return pocket.amount;
    return (pocket?.tiles || []).reduce((sum, t) => sum + (Number(t.maxAmount ?? t.amount) || 0), 0);
}

function setPocketMaterial(site, pocket, material) {
    pocket.resourceType = material;
    const by = byproductOf(material);
    const stone = stoneOf(material);
    // Stone of the same material as the by-product goes on the same heap
    if (by && stone && stone.material === by.material) {
        pocket.byproduct = { material: by.material, share: Math.round((by.share + stone.share) * 1000) / 1000 };
        pocket.stone = null;
    } else {
        pocket.byproduct = by;
        pocket.stone = stone;
    }
    const ids = new Set((pocket.tiles || []).map((t) => `${t.x},${t.y}`));
    for (const tile of pocket.tiles || []) {
        tile.resourceType = material;
        if (tile.surface !== "rock") tile.surface = material;
    }
    for (const seam of site.seamTiles || []) {
        if (seam.pocketId !== pocket.id && !ids.has(`${seam.x},${seam.y}`)) continue;
        seam.resourceType = material;
        if (seam.surface !== "rock") seam.surface = material;
    }
}

/**
 * Give the patches of the pits of one district their materials by the district's
 * shares. Every pit keeps its own material on its first patch; the others go,
 * richest first, to the material furthest below its share. Returns the amounts
 * per material.
 */
export function assignDistrictPockets(sites, kind, { keepPits = false } = {}) {
    const def = MINING_DISTRICT_DATA.kinds?.[kind];
    const totals = {};
    if (!def || !Array.isArray(sites) || sites.length === 0) return totals;
    if (keepPits) {
        // Every patch keeps its pit's own material (the pits at a start: the EC59 balance rests on them)
        for (const site of sites) {
            site.districtKind = kind;
            for (const pocket of site.seamPockets || []) {
                setPocketMaterial(site, pocket, site.resourceType);
                totals[site.resourceType] = (totals[site.resourceType] || 0) + pocketAmount(pocket);
            }
        }
        return totals;
    }
    const shares = def.shares || {};
    const materials = Object.keys(shares);
    let sum = 0;
    const rest = [];
    for (const site of sites) {
        site.districtKind = kind;
        const pockets = Array.isArray(site.seamPockets) ? site.seamPockets : [];
        pockets.forEach((pocket, i) => {
            const amount = pocketAmount(pocket);
            sum += amount;
            if (i === 0 && materials.includes(site.resourceType)) {
                setPocketMaterial(site, pocket, site.resourceType);
                totals[site.resourceType] = (totals[site.resourceType] || 0) + amount;
            } else {
                rest.push({ site, pocket, amount, order: rest.length });
            }
        });
    }
    rest.sort((a, b) => b.amount - a.amount || a.order - b.order);
    for (const item of rest) {
        let best = materials[0];
        let bestGap = -Infinity;
        for (const m of materials) {
            const gap = shares[m] * sum - (totals[m] || 0);
            if (gap > bestGap + 1e-9) {
                bestGap = gap;
                best = m;
            }
        }
        setPocketMaterial(item.site, item.pocket, best);
        totals[best] = (totals[best] || 0) + item.amount;
    }
    return totals;
}

/**
 * Where the oil basins lie: one for every start, all the same distance from
 * their start and at the same turn from its way outwards, chosen among a few
 * turns so that the basins keep furthest from the copper.
 */
export function planOilBasins(width, height, startingPositions = [], copperCenters = [], metalPits = [], terrainCost = null) {
    const rules = MINING_DISTRICT_DATA.oilBasin;
    const minDim = Math.min(width, height);
    if (!Array.isArray(startingPositions) || startingPositions.length === 0 || minDim < 48) return [];
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const distance = minDim >= 192
        ? rules.distanceLargeTiles
        : Math.max(rules.minDistanceTiles, round(minDim * rules.distanceShare));
    const pad = rules.radiusTiles + 2;
    const turns = [];
    for (let k = 0; k < 24; k++) turns.push(-2 * Math.PI / 3 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 12));
    const centersFor = (turn, dist) => startingPositions.map((pos, i) => {
        const out = Math.atan2(pos.y - centerY, pos.x - centerX);
        const a = out + turn;
        const distance = dist;
        return {
            startIndex: i,
            playerId: pos.playerId ?? pos.id ?? i,
            centerX: Math.max(pad, Math.min(width - 1 - pad, pos.x + symRound(Math.cos(a) * distance))),
            centerY: Math.max(pad, Math.min(height - 1 - pad, pos.y + symRound(Math.sin(a) * distance)))
        };
    });
    const needCopper = minDim >= 192 ? rules.minFromCopperLargeTiles : round(minDim * rules.minFromCopperShare);
    let best = null;
    const distances = [distance, round(distance * 0.85), round(distance * 1.15), round(distance * 0.7)];
    for (const dist of distances) for (const turn of turns) {
        const centers = centersFor(turn, dist);
        // No metal pit in a basin
        let clear = 0;
        for (const c of centers) {
            for (const p of metalPits) {
                if (Math.hypot(c.centerX - p.x, c.centerY - p.y) <= rules.radiusTiles + p.r + 1) clear++;
            }
        }
        let copperGap = Infinity;
        let otherGap = Infinity;
        for (const c of centers) {
            for (const cu of copperCenters) copperGap = Math.min(copperGap, Math.hypot(c.centerX - cu.x, c.centerY - cu.y));
            for (const o of centers) if (o !== c) otherGap = Math.min(otherGap, Math.hypot(c.centerX - o.centerX, c.centerY - o.centerY));
        }
        // Every start lies nearest its own basin, and all the same way from it
        const ways = centers.map((c) => Math.hypot(c.centerX - startingPositions[c.startIndex].x, c.centerY - startingPositions[c.startIndex].y));
        const nearest = startingPositions.map((pos) => Math.min(...centers.map((o) => Math.hypot(o.centerX - pos.x, o.centerY - pos.y))));
        const avg = ways.reduce((a, b) => a + b, 0) / ways.length;
        const fair = (Math.max(...nearest) - Math.min(...nearest)) <= avg * 0.04;
        // Flat, open land: count water and cliffs (heavy) and woods or rock (light) in the basins
        let wet = 0;
        let rough = 0;
        if (typeof terrainCost === "function") {
            const r = rules.radiusTiles;
            for (const c of centers) {
                for (let y = c.centerY - r; y <= c.centerY + r; y++) {
                    for (let x = c.centerX - r; x <= c.centerX + r; x++) {
                        if ((x - c.centerX) ** 2 + (y - c.centerY) ** 2 > r * r) continue;
                        const cost = terrainCost(x, y);
                        if (cost >= 2) wet++;
                        else if (cost >= 1) rough++;
                    }
                }
            }
        }
        const score = [fair ? 1 : 0, -clear, -wet, Math.min(copperGap, needCopper + 8), -rough, Math.min(otherGap, 2 * pad), -Math.abs(dist - distance)];
        const better = (a, b) => {
            for (let k = 0; k < a.length; k++) {
                if (a[k] > b[k] + 1e-9) return true;
                if (a[k] < b[k] - 1e-9) return false;
            }
            return false;
        };
        if (!best || better(score, best.score)) best = { score, centers, clear, otherGap };
    }
    // A map too crowded for basins clear of the pits and of one another gets none: the seeps by the starts remain
    if (best.clear > 0 || best.otherGap < 2 * rules.radiusTiles + 4) return [];
    return best.centers.map((c, i) => ({ id: `oil-basin-${i}`, ...c, radius: rules.radiusTiles }));
}

/** Seep tiles of one basin: a tight cluster round its centre. */
export function oilBasinSeepTiles(basin, count = MINING_DISTRICT_DATA.oilBasin.seeps) {
    const spread = MINING_DISTRICT_DATA.oilBasin.seepSpreadTiles;
    const tiles = [];
    for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 - Math.PI / 2;
        tiles.push({ x: basin.centerX + symRound(Math.cos(a) * spread), y: basin.centerY + symRound(Math.sin(a) * spread) });
    }
    return tiles;
}

function radiusAround(cx, cy, rects, pad) {
    let r = 0;
    for (const s of rects) {
        const corners = [[s.x, s.y], [s.x + s.width, s.y], [s.x, s.y + s.height], [s.x + s.width, s.y + s.height]];
        for (const [x, y] of corners) r = Math.max(r, Math.hypot(x - cx, y - cy));
    }
    return round(r + pad);
}

/**
 * The districts of a generated map, with what lies in each:
 * `[{ id, kind, centerX, centerY, radius, siteIds, seepIds, ownerPlayerId }]`.
 */
export function buildMiningDistricts({ stripMines = [], dieselSeeps = [], startingPositions = [], oilBasins = null } = {}) {
    const districts = [];
    const d = MINING_DISTRICT_DATA;
    stripMines = Array.isArray(stripMines) ? stripMines : [];
    dieselSeeps = Array.isArray(dieselSeeps) ? dieselSeeps : [];
    startingPositions = Array.isArray(startingPositions) ? startingPositions : [];
    if (!Array.isArray(oilBasins) || oilBasins.length === 0) oilBasins = oilBasinsFromSeeps(dieselSeeps);
    if (startingPositions.length === 0) {
        const owners = [...new Set(stripMines
            .filter((s) => districtKindOfSite(s) === "ironstone" && s.ownerPlayerId !== null && s.ownerPlayerId !== undefined)
            .map((s) => s.ownerPlayerId))];
        startingPositions = owners.map((pid) => {
            const own = stripMines.filter((s) => districtKindOfSite(s) === "ironstone" && s.ownerPlayerId === pid);
            return {
                playerId: pid,
                x: round(own.reduce((sum, s) => sum + s.centerX, 0) / own.length),
                y: round(own.reduce((sum, s) => sum + s.centerY, 0) / own.length)
            };
        });
    }
    startingPositions.forEach((pos, i) => {
        const pid = pos.playerId ?? pos.id ?? i;
        const own = stripMines.filter((s) => districtKindOfSite(s) === "ironstone" && s.ownerPlayerId === pid);
        districts.push({
            id: `ironstone-${i}`,
            kind: "ironstone",
            centerX: pos.x,
            centerY: pos.y,
            radius: Math.max(12, radiusAround(pos.x, pos.y, own, d.ironstoneRadiusPadTiles)),
            siteIds: own.map((s) => s.id),
            seepIds: dieselSeeps.filter((s) => s.ownerPlayerId === pid && !s.districtId).map((s) => s.id),
            ownerPlayerId: pid
        });
    });
    // Ironstone placed by hand (the editor): its pits name their district
    const handIron = new Map();
    for (const site of stripMines) {
        if (districtKindOfSite(site) !== "ironstone" || !site.districtId) continue;
        if (districts.some((dd) => dd.siteIds.includes(site.id))) continue;
        if (!handIron.has(site.districtId)) handIron.set(site.districtId, []);
        handIron.get(site.districtId).push(site);
    }
    for (const [id, sites] of handIron) {
        const cx = round(sites.reduce((sum, s) => sum + s.centerX, 0) / sites.length);
        const cy = round(sites.reduce((sum, s) => sum + s.centerY, 0) / sites.length);
        districts.push({
            id,
            kind: "ironstone",
            centerX: cx,
            centerY: cy,
            radius: radiusAround(cx, cy, sites, d.ironstoneRadiusPadTiles),
            siteIds: sites.map((s) => s.id),
            seepIds: [],
            ownerPlayerId: null
        });
    }
    for (const site of stripMines) {
        if (districtKindOfSite(site) !== "copper") continue;
        districts.push({
            id: `copper-${site.id}`,
            kind: "copper",
            centerX: site.centerX,
            centerY: site.centerY,
            radius: radiusAround(site.centerX, site.centerY, [site], d.copperRadiusPadTiles),
            siteIds: [site.id],
            seepIds: [],
            ownerPlayerId: null
        });
    }
    for (const basin of oilBasins) {
        const sites = stripMines.filter((s) => s.districtId === basin.id);
        const seeps = dieselSeeps.filter((s) => s.districtId === basin.id);
        districts.push({
            id: basin.id,
            kind: "oil",
            centerX: basin.centerX,
            centerY: basin.centerY,
            radius: Math.max(basin.radius ?? d.oilBasin.radiusTiles, radiusAround(basin.centerX, basin.centerY, sites, 0)),
            siteIds: sites.map((s) => s.id),
            seepIds: seeps.map((s) => s.id),
            ownerPlayerId: null,
        });
    }
    return districts;
}

/** The oil basins as their seeps say: the middle of the seeps that name the same basin. Saves and grown maps keep only the seeps. */
export function oilBasinsFromSeeps(dieselSeeps = []) {
    const groups = new Map();
    for (const seep of dieselSeeps || []) {
        if (!seep?.districtId) continue;
        if (!groups.has(seep.districtId)) groups.set(seep.districtId, []);
        groups.get(seep.districtId).push(seep);
    }
    return [...groups.entries()]
        .sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true }))
        .map(([id, seeps]) => ({
            id,
            centerX: round(seeps.reduce((sum, s) => sum + s.x, 0) / seeps.length),
            centerY: round(seeps.reduce((sum, s) => sum + s.y, 0) / seeps.length),
            radius: MINING_DISTRICT_DATA.oilBasin.radiusTiles
        }));
}

/** The district whose circle holds tile `(tx, ty)`, the nearest centre first; null outside all. */
export function districtAt(districts = [], tx, ty) {
    let best = null;
    let bestD = Infinity;
    for (const d of districts) {
        const dist = Math.hypot(tx - d.centerX, ty - d.centerY);
        if (dist <= d.radius && dist < bestD) {
            bestD = dist;
            best = d;
        }
    }
    return best;
}

/** The same district after the map grew (see MapShift). */
export function shiftMiningDistrict(district, shift) {
    const c = shift.tile({ x: district.centerX, y: district.centerY });
    return { ...district, centerX: c.x, centerY: c.y };
}

/** Materials per district kind that a patch may hold; a patch outside them breaks the rules. */
export function checkDistrictMaterials(stripMines = []) {
    const problems = [];
    for (const site of stripMines) {
        const kind = districtKindOfSite(site);
        if (!kind) continue;
        const allowed = MINING_DISTRICT_DATA.kinds[kind]?.allowed || [];
        for (const pocket of site.seamPockets || []) {
            const m = pocket.resourceType ?? site.resourceType;
            if (!allowed.includes(m)) problems.push(`${site.id}/${pocket.id}: ${m} in ${kind}`);
            if (kind === "oil" && METALS.includes(m)) problems.push(`${site.id}/${pocket.id}: metal in an oil basin`);
        }
    }
    return problems;
}

/** Richness per material of a set of pits, by their patches. */
export function materialAmounts(sites = []) {
    const out = {};
    for (const site of sites) {
        for (const pocket of site.seamPockets || []) {
            const m = pocket.resourceType ?? site.resourceType;
            out[m] = (out[m] || 0) + pocketAmount(pocket);
        }
    }
    return out;
}

/**
 * For every start: the material in its own ironstone country and the way to
 * the nearest copper mountain and oil basin (straight line, tiles). `maxDiffPct`
 * per key says how far the starts lie apart.
 */
export function computeDistrictFairness({ districts = [], stripMines = [], startingPositions = [] } = {}) {
    const byId = new Map(stripMines.map((s) => [s.id, s]));
    const per = startingPositions.map((pos, i) => {
        const pid = pos.playerId ?? pos.id ?? i;
        const home = districts.find((d) => d.kind === "ironstone" && d.ownerPlayerId === pid);
        const amounts = materialAmounts((home?.siteIds || []).map((id) => byId.get(id)).filter(Boolean));
        const way = (kind) => {
            let best = Infinity;
            for (const d of districts) if (d.kind === kind) best = Math.min(best, Math.hypot(d.centerX - pos.x, d.centerY - pos.y));
            return best;
        };
        return { playerId: pid, steel: amounts.steel || 0, concrete: amounts.concrete || 0, wayToCopper: way("copper"), wayToOil: way("oil") };
    });
    const spread = (key) => {
        const vals = per.map((p) => p[key]).filter((v) => Number.isFinite(v));
        if (vals.length === 0) return 0;
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        return avg > 0 ? ((Math.max(...vals) - Math.min(...vals)) / avg) * 100 : 0;
    };
    const maxDiffPct = {};
    for (const key of ["steel", "concrete", "wayToCopper", "wayToOil"]) maxDiffPct[key] = spread(key);
    return { perStart: per, maxDiffPct };
}

function hexToRgb(hex) {
    const n = parseInt(String(hex).replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `[r, g, b]` tint of a district kind, for the minimap and the map preview. */
export function districtTintRgb(kind) {
    const tint = MINING_DISTRICT_DATA.kinds?.[kind]?.tint;
    return tint ? hexToRgb(tint) : null;
}

/** Lay a light tint of every district over an RGBA buffer of `w x h` pixels showing a `mapW x mapH` map. */
export function tintDistrictsRGBA(rgba, w, h, mapW, mapH, districts = [], alpha = MINING_DISTRICT_DATA.tintAlpha) {
    if (!rgba || !Array.isArray(districts) || districts.length === 0 || mapW <= 0 || mapH <= 0) return;
    for (const d of districts) {
        const rgb = districtTintRgb(d.kind);
        if (!rgb) continue;
        const sx = w / mapW;
        const sy = h / mapH;
        const x0 = Math.max(0, Math.floor((d.centerX - d.radius) * sx));
        const x1 = Math.min(w - 1, Math.ceil((d.centerX + d.radius) * sx));
        const y0 = Math.max(0, Math.floor((d.centerY - d.radius) * sy));
        const y1 = Math.min(h - 1, Math.ceil((d.centerY + d.radius) * sy));
        for (let py = y0; py <= y1; py++) {
            for (let px = x0; px <= x1; px++) {
                const tx = (px + 0.5) / sx;
                const ty = (py + 0.5) / sy;
                if (Math.hypot(tx - d.centerX, ty - d.centerY) > d.radius) continue;
                const o = (py * w + px) * 4;
                for (let c = 0; c < 3; c++) rgba[o + c] = Math.round(rgba[o + c] * (1 - alpha) + rgb[c] * alpha);
            }
        }
    }
}

/**
 * Where the three kinds of country lie in a small picture of a random map
 * (the skirmish preview), from the start points alone: ironstone round every
 * start, copper mountains on the ring between them, an oil basin for each start.
 */
export function previewDistrictSpots(startPoints = [], width, height) {
    const minDim = Math.min(width, height);
    if (!Array.isArray(startPoints) || startPoints.length === 0 || !(minDim > 0)) return [];
    const cx = width / 2;
    const cy = height / 2;
    const spots = startPoints.map((p) => ({ kind: "ironstone", x: p.x, y: p.y, r: minDim * 0.09 }));
    const n = startPoints.length;
    const copper = [];
    const angles = startPoints.map((p) => Math.atan2(p.y - cy, p.x - cx)).sort((a, b) => a - b);
    for (let i = 0; i < n; i++) {
        let a0 = angles[i];
        let a1 = angles[(i + 1) % n];
        if (a1 <= a0) a1 += Math.PI * 2;
        const mid = (a0 + a1) / 2;
        copper.push({ x: cx + Math.cos(mid) * minDim * 0.21, y: cy + Math.sin(mid) * minDim * 0.21 });
    }
    for (const c of copper) spots.push({ kind: "copper", x: c.x, y: c.y, r: minDim * 0.06 });
    const starts = startPoints.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), playerId: i }));
    const scale = 256 / minDim;
    const basins = planOilBasins(256, 256, starts.map((s) => ({ ...s, x: Math.round(s.x * scale), y: Math.round(s.y * scale) })),
        copper.map((c) => ({ x: c.x * scale, y: c.y * scale })));
    for (const b of basins) spots.push({ kind: "oil", x: b.centerX / scale, y: b.centerY / scale, r: minDim * 0.06 });
    return spots;
}

/**
 * True when a stretch of shore within `radius` tiles of `(x, y)` has deep water
 * (depth 3) within `reach` tiles in front of it: room for a container quay (NV17).
 * `isWater(x, y)` and `depthAt(x, y)` read the map.
 */
export function hasDeepShoreNear({ width, height, isWater, depthAt }, x, y, radius = 24, reach = 10) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let ty = Math.max(0, y - radius); ty <= Math.min(height - 1, y + radius); ty++) {
        for (let tx = Math.max(0, x - radius); tx <= Math.min(width - 1, x + radius); tx++) {
            if (isWater(tx, ty) || (tx - x) ** 2 + (ty - y) ** 2 > radius * radius) continue;
            for (const [dx, dy] of dirs) {
                if (!isWater(tx + dx, ty + dy)) continue;
                for (let step = 1; step <= reach; step++) {
                    const wx = tx + dx * step;
                    const wy = ty + dy * step;
                    if (wx < 0 || wy < 0 || wx >= width || wy >= height || !isWater(wx, wy)) break;
                    if (depthAt(wx, wy) >= 3) return true;
                }
            }
        }
    }
    return false;
}

/** Where a district's loads leave it: the outer ends of its pits' ramps, else its middle. */
export function districtExits(district, stripMines = []) {
    const pits = stripMines.filter((s) => district.siteIds?.includes(s.id));
    const exits = pits.flatMap((s) => (s.ramps || []).map((r) => r?.tiles?.[r.tiles.length - 1]).filter(Boolean));
    return exits.length > 0 ? exits.map((t) => ({ x: t.x, y: t.y })) : [{ x: district.centerX, y: district.centerY }];
}

/**
 * On maps with a sea (M53, NV17): make sure a stretch of shore near each given
 * point has deep water in front of it, deepening the water straight out from
 * the nearest shore when none has. Mutates `waterDepth`; returns how many points needed it.
 */
export function ensureDeepShore({ width, height, terrain, waterDepth }, points = [], radius = 40, reach = 10) {
    if (!waterDepth || !terrain) return 0;
    const isWater = (x, y) => x >= 0 && y >= 0 && x < width && y < height && String(terrain[y]?.[x] ?? "").startsWith("water");
    const depthAt = (x, y) => waterDepth[y * width + x];
    const map = { width, height, isWater, depthAt };
    let fixed = 0;
    for (const p of points) {
        if (hasDeepShoreNear(map, p.x, p.y, radius, reach)) continue;
        let best = null;
        for (let ty = Math.max(0, p.y - radius); ty <= Math.min(height - 1, p.y + radius); ty++) {
            for (let tx = Math.max(0, p.x - radius); tx <= Math.min(width - 1, p.x + radius); tx++) {
                if (isWater(tx, ty)) continue;
                const d2 = (tx - p.x) ** 2 + (ty - p.y) ** 2;
                if (d2 > radius * radius || (best && d2 >= best.d2)) continue;
                for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                    let run = 0;
                    while (run < reach && isWater(tx + dx * (run + 1), ty + dy * (run + 1))) run++;
                    if (run >= 4) best = { d2, tx, ty, dx, dy, run };
                }
            }
        }
        if (!best) continue;
        // A berth three tiles wide, deepening outwards from the second tile
        const px = best.dy !== 0 ? 1 : 0;
        const py = best.dx !== 0 ? 1 : 0;
        for (let step = 2; step <= best.run; step++) {
            for (let side = -1; side <= 1; side++) {
                const wx = best.tx + best.dx * step + px * side;
                const wy = best.ty + best.dy * step + py * side;
                if (!isWater(wx, wy)) continue;
                const i = wy * width + wx;
                waterDepth[i] = Math.max(waterDepth[i], step >= 4 ? 3 : 2);
            }
        }
        fixed++;
    }
    return fixed;
}
