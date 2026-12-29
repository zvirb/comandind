/**
 * EC69 — Pure helpers for mixed train cargo allocation and player-facing
 * supply-line / stopped-build explanations shared by `TransportSystem`,
 * `BaseBuildingSystem`, `ShortageTracker` (EC52), and `BaseControls`.
 *
 * Pure deterministic ESM module: zero DOM, zero PIXI, zero bare `.json` imports,
 * zero direct imports of `TransportSystem` (to keep the module graph acyclic).
 */

import { TransformComponent } from "../ecs/Component.js";
import { sideOf } from "../ecs/combat/targeting.js";
import { getResourceDisplayName } from "../ecs/economy/StockpileSpending.js";
import { linesOf } from "../ecs/economy/NetworkLines.js";
import { consistTravelBounds, createConsistSpecs } from "../ecs/economy/trainConsist.js";
import { BASE_REACH_TILES, STORED_IDS, baseAt, baseOfDepot, basesOf } from "./baseStocks.js";
import { lineKey, lineOrder, planMultiHopRoute } from "./lineOrders.js";
import { canWagonCarryMaterial } from "./materialTransport.js";
import { upgradeEffects } from "./upgrades.js";

/**
 * Allocate integer `capacity` across `wanted` materials using round-robin
 * mixing: urgent build needs first, then remaining capacity across non-urgent
 * items (so evening out mixes materials instead of filling every slot with one).
 *
 * @param {Array<{type: string, amount: number, urgent?: boolean}>} wanted
 * @param {number} capacity
 * @returns {Array<{type: string, amount: number, urgent: boolean}>}
 */
export function allocateMixedCargo(wanted, capacity) {
    let room = Math.max(0, Math.floor(Number(capacity) || 0));
    if (room === 0 || !Array.isArray(wanted) || wanted.length === 0) return [];

    const valid = wanted
        .map((w) => ({
            type: w?.type,
            left: Math.floor(Number(w?.amount) || 0),
            alloc: 0,
            urgent: Boolean(w?.urgent)
        }))
        .filter((w) => w.type && w.left >= 1);

    const byAmountThenName = (a, b) => b.left - a.left || a.type.localeCompare(b.type);
    const urgent = valid.filter((w) => w.urgent).sort(byAmountThenName);
    const normal = valid.filter((w) => !w.urgent).sort(byAmountThenName);

    const allocateTier = (list) => {
        while (room > 0 && list.length > 0) {
            let progressed = false;
            for (let i = 0; i < list.length && room > 0; i++) {
                if (list[i].left > 0) {
                    list[i].left -= 1;
                    list[i].alloc += 1;
                    room -= 1;
                    progressed = true;
                }
            }
            if (!progressed) break;
        }
    };

    allocateTier(urgent);
    allocateTier(normal);

    return [...urgent, ...normal]
        .filter((w) => w.alloc > 0)
        .map(({ type, alloc, urgent: isUrgent }) => ({ type, amount: alloc, urgent: isUrgent }));
}

/**
 * Human-readable name for a base: `"Headquarters N"` when it owns a standing
 * headquarters, otherwise `"Base N"` (1-based in match age order).
 */
export function baseDisplayName(base, { bases = [], yards = [] } = {}) {
    if (!base) return "Base";
    if (Array.isArray(yards) && yards.length > 0 && Array.isArray(base.depots)) {
        const sortedYards = [...yards].sort((a, b) => a.id - b.id);
        const hqIdx = sortedYards.findIndex((y) => base.depots.some((d) => d.id === y.id));
        if (hqIdx >= 0) return `Headquarters ${hqIdx + 1}`;
    }
    const baseIdx = Array.isArray(bases) ? bases.findIndex((b) => b === base || (b?.id !== undefined && b.id === base.id)) : -1;
    if (baseIdx >= 0) return `Base ${baseIdx + 1}`;
    return "Base";
}

function getStandingYards(world, side, baseSystem) {
    if (typeof baseSystem?.yardsOf === "function") {
        return baseSystem.yardsOf(side) || [];
    }
    if (!world?.entities) return [];
    const list = [];
    for (const entity of world.entities) {
        if (!entity?.active || entity.destroyed) continue;
        const b = entity.getComponent?.("BuildingComponent");
        if (!b || b.constructing || b.selling || (b.playerId ?? b.faction) !== side) continue;
        const isHq = b.isHeadquarters === true || b.buildingType === "hq";
        if (isHq) list.push(entity);
    }
    return list.sort((a, b) => a.id - b.id);
}

function resolveBaseOfEntity(world, match, side, entityId, tileSize) {
    const direct = baseOfDepot(match, side, entityId);
    if (direct) return direct;
    const tr = world?.getEntityById?.(entityId)?.getComponent?.(TransformComponent);
    return tr ? baseAt(match, side, tr.x, tr.y, BASE_REACH_TILES * tileSize) : null;
}

function estimateLineLengthTiles(world, line, tileSize) {
    if (!line || !world) return 0;
    const fromEnt = world.getEntityById?.(line.from);
    const toEnt = world.getEntityById?.(line.to);
    const fromTr = fromEnt?.getComponent?.(TransformComponent);
    const toTr = toEnt?.getComponent?.(TransformComponent);
    const pts = [];
    if (fromTr) pts.push({ x: fromTr.x, y: fromTr.y });
    if (Array.isArray(line.tiles)) {
        for (const [tx, ty] of line.tiles) {
            pts.push({ x: (tx + 0.5) * tileSize, y: (ty + 0.5) * tileSize });
        }
    }
    if (toTr) pts.push({ x: toTr.x, y: toTr.y });
    if (pts.length < 2) return 0;
    let totalPx = 0;
    for (let i = 1; i < pts.length; i++) {
        totalPx += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    return totalPx / Math.max(1, tileSize);
}

function getActiveTrains(world, side) {
    if (!world?.getEntitiesWith) return [];
    return world.getEntitiesWith("TrainComponent").filter((e) => e?.active && sideOf(e) === side);
}

function trainEtaMeta(train, line, rule, effects, world, tileSize) {
    const lenTiles = Array.isArray(line?.points) && line.points.length >= 2
        ? line.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - line.points[i].x, p.y - line.points[i].y), 0) / Math.max(1, tileSize)
        : estimateLineLengthTiles(world, line, tileSize);
    const consistRule = rule?.train?.consist ?? null;
    const specs = Array.isArray(train?.consist) && train.consist.length > 0
        ? createConsistSpecs(train.consist, consistRule || {})
        : createConsistSpecs(consistRule);
    const bounds = consistTravelBounds(lenTiles, specs);
    const dist = Math.min(bounds.maxCenter, Math.max(bounds.minCenter, Number(train?.distance) || 0));
    const heading = (train?.heading ?? 1) >= 0 ? 1 : -1;
    const remainingTiles = heading > 0 ? Math.max(0, bounds.maxCenter - dist) : Math.max(0, dist - bounds.minCenter);
    const oneWayTiles = Math.max(0, bounds.maxCenter - bounds.minCenter);
    const speed = Math.max(0.1, (rule?.train?.tilesPerSecond || 2.5) * (effects?.speed || 1));
    const waitSec = train?.moving ? 0 : Math.max(0, Number(train?.wait) || 0);
    return {
        remainingTiles,
        oneWayTiles,
        speed,
        waitSec,
        loadSec: Math.max(0, Number(rule?.train?.loadSeconds) || 0),
        etaToDest: Math.max(1, Math.round(waitSec + remainingTiles / speed)),
        oneWaySec: oneWayTiles / speed
    };
}

function collectCarrierLines(world, match, side, rules, tileSize) {
    if (!world || !rules?.lines) return [];
    const effects = upgradeEffects(match, side, rules);
    return linesOf(world, side)
        .filter((line) => Array.isArray(rules.lines[line.kind]?.carries) && rules.lines[line.kind].carries.length > 0)
        .map((line) => ({
            ...line,
            rule: rules.lines[line.kind],
            effects,
            baseA: resolveBaseOfEntity(world, match, side, line.from, tileSize),
            baseB: resolveBaseOfEntity(world, match, side, line.to, tileSize)
        }));
}

function lineOrderAllowsDirection(order, holderIsA) {
    if (order.mode === "off") return false;
    if (holderIsA && order.mode === "back") return false;
    if (!holderIsA && order.mode === "forward") return false;
    return true;
}

function hasCompatibleFixedWagon(order, resource, rules) {
    if (!Array.isArray(order?.fixedWagons) || order.fixedWagons.length === 0) return true;
    return order.fixedWagons.some((w) => canWagonCarryMaterial(w, resource, rules));
}

function evaluateLineForResource({ line, holder, targetBase, resource, order, holderIsA, baseSystem, side }) {
    if (!line.stands) return { status: "line_torn" };
    if (order.mode === "off") return { status: "line_stopped" };
    if (!lineOrderAllowsDirection(order, holderIsA)) return { status: "wrong_way" };
    if (order.stopped.includes(resource)) return { status: "switched_off" };
    return { status: "usable", holderStock: Math.floor(holder.goods?.[resource] ?? 0), holderNeed: Math.max(0, baseSystem?.needOf?.(side, holder)?.[resource] ?? 0), targetRule: order.targets?.[resource] ?? null, targetBase };
}

function rankBlockedReason(kind) {
    const order = {
        giver_needs_own: 1,
        giver_reserve: 2,
        switched_off: 3,
        no_wagon: 4,
        wrong_way: 5,
        line_stopped: 6,
        line_torn: 7,
        other_base_no_line: 8,
        no_line: 9
    };
    return order[kind] ?? 99;
}

function inspectCarrierLinesForPair({
    world, match, side, resource, missingAmount = 1, targetBase, holder, carrierLines, trains, rules, baseSystem, tileSize, bases, yards, lineFilter = null
}) {
    const resName = getResourceDisplayName(resource);
    const holderName = baseDisplayName(holder, { bases, yards });
    const targetName = baseDisplayName(targetBase, { bases, yards });
    const directLines = carrierLines.filter((line) => {
        if (lineFilter && lineKey(line) !== lineFilter) return false;
        if (!line.rule.carries.includes(resource)) return false;
        return (line.baseA === holder && line.baseB === targetBase) || (line.baseA === targetBase && line.baseB === holder);
    });

    let bestFetching = null;
    let bestBlocked = null;
    const recordBlocked = (entry) => {
        if (!bestBlocked || rankBlockedReason(entry.kind) < rankBlockedReason(bestBlocked.kind)) {
            bestBlocked = entry;
        }
    };

    for (const line of directLines) {
        const order = lineOrder(match, side, line);
        const holderIsA = line.baseA === holder;
        const evalRes = evaluateLineForResource({ line, holder, targetBase, resource, order, holderIsA, baseSystem, side });
        if (evalRes.status === "line_torn") {
            recordBlocked({ kind: "line_torn", resource, baseName: holderName, blocked: true, text: `${resName}: line from ${holderName} is torn` });
            continue;
        }
        if (evalRes.status === "line_stopped") {
            recordBlocked({ kind: "line_stopped", resource, baseName: holderName, blocked: true, text: `${resName}: line from ${holderName} is stopped` });
            continue;
        }
        if (evalRes.status === "wrong_way") {
            recordBlocked({ kind: "wrong_way", resource, baseName: holderName, blocked: true, text: `${resName}: line runs only to ${holderName}` });
            continue;
        }
        if (evalRes.status === "switched_off") {
            recordBlocked({ kind: "switched_off", resource, baseName: holderName, blocked: true, text: `${resName}: switched off on the line` });
            continue;
        }
        if (line.rule.train && !hasCompatibleFixedWagon(order, resource, rules)) {
            recordBlocked({ kind: "no_wagon", resource, baseName: holderName, blocked: true, text: `${resName}: no wagon for it on the line` });
            continue;
        }

        const targetCfg = evalRes.targetRule;
        const reserve = targetCfg && ((holderIsA && targetCfg.to === "b") || (!holderIsA && targetCfg.to === "a"))
            ? Math.max(0, Number(targetCfg.leaveAtLeast) || 0)
            : 0;
        const holderStock = Math.max(0, Number(holder.goods?.[resource]) || 0);
        const holderNeed = evalRes.holderNeed;
        const spareByNeed = holderStock - holderNeed;
        const spareByReserve = holderStock - Math.max(holderNeed, reserve);

        if (spareByNeed < 1) {
            recordBlocked({ kind: "giver_needs_own", resource, baseName: holderName, blocked: true, text: `${resName}: ${holderName} needs its own` });
            continue;
        }
        if (spareByReserve < 1 && reserve > holderNeed) {
            recordBlocked({ kind: "giver_reserve", resource, baseName: holderName, reserve, blocked: true, text: `${resName}: ${holderName} keeps ${reserve}` });
            continue;
        }

        if (line.rule.train) {
            const key = lineKey(line);
            const lineTrains = trains.filter((e) => lineKey(e.getComponent("TrainComponent")) === key);
            let etaSec = null;
            for (const ent of lineTrains) {
                const tr = ent.getComponent("TrainComponent");
                const meta = trainEtaMeta(tr, line, line.rule, line.effects, world, tileSize);
                const headingToTarget = holderIsA ? tr.heading > 0 : tr.heading < 0;
                const est = headingToTarget
                    ? Math.max(1, Math.round(meta.waitSec + meta.remainingTiles / meta.speed))
                    : Math.max(1, Math.round(meta.waitSec + meta.remainingTiles / meta.speed + meta.loadSec + meta.oneWaySec));
                if (etaSec === null || est < etaSec) etaSec = est;
            }
            if (etaSec === null) {
                const lenTiles = estimateLineLengthTiles(world, line, tileSize);
                etaSec = Math.max(1, Math.round((line.rule.train.replaceSeconds || 30) + lenTiles / Math.max(0.1, (line.rule.train.tilesPerSecond || 2.5) * (line.effects?.speed || 1))));
            }
            const candidate = { kind: "fetching", resource, baseName: holderName, etaSec, blocked: false, text: `${resName}: train fetching from ${holderName}, ${etaSec} s` };
            if (!bestFetching || candidate.etaSec < bestFetching.etaSec) bestFetching = candidate;
        } else if (line.rule.perSecond > 0) {
            const pipeRate = Math.max(0.05, line.rule.perSecond * (line.effects?.speed || 1));
            const amount = Math.max(1, Math.min(Math.floor(spareByReserve), Math.max(1, Math.ceil(missingAmount))));
            const etaSec = Math.max(1, Math.round(amount / pipeRate));
            const candidate = { kind: "on_the_way", resource, amount, etaSec, blocked: false, text: `${resName}: ${amount} on the way, ${etaSec} s` };
            if (!bestFetching || candidate.etaSec < bestFetching.etaSec) bestFetching = candidate;
        }
    }

    if (bestFetching) return bestFetching;
    if (bestBlocked) return bestBlocked;
    if (lineFilter) return null;

    // Multi-hop check over standing, unblocked lines carrying `resource` (respecting direction orders)
    const multiEdges = [];
    for (const line of carrierLines) {
        if (!line.stands || !line.baseA || !line.baseB || line.baseA === line.baseB) continue;
        if (!line.rule.carries.includes(resource)) continue;
        const order = lineOrder(match, side, line);
        if (order.mode !== "auto" || order.stopped.includes(resource)) continue;
        if (line.rule.train && !hasCompatibleFixedWagon(order, resource, rules)) continue;
        multiEdges.push({ key: lineKey(line), a: line.baseA.id, b: line.baseB.id, active: true });
    }
    const route = planMultiHopRoute(multiEdges, holder.id, targetBase.id);
    if (route.connected && route.hops.length > 0) {
        const holderStock = Math.max(0, Number(holder.goods?.[resource]) || 0);
        const holderNeed = Math.max(0, baseSystem?.needOf?.(side, holder)?.[resource] ?? 0);
        if (holderStock - holderNeed < 1) {
            return { kind: "giver_needs_own", resource, baseName: holderName, blocked: true, text: `${resName}: ${holderName} needs its own` };
        }
        const hopEta = route.hops.length * 25;
        return { kind: "fetching", resource, baseName: holderName, etaSec: hopEta, blocked: false, text: `${resName}: train fetching from ${holderName}, ${hopEta} s` };
    }

    const targetHasAnyCarrierLine = carrierLines.some((line) => (
        line.rule.carries.includes(resource)
        && line.baseA && line.baseB && line.baseA !== line.baseB
        && (line.baseA === targetBase || line.baseB === targetBase)
    ));
    if (targetHasAnyCarrierLine) {
        return { kind: "other_base_no_line", resource, targetName, fromName: holderName, blocked: true, text: `${resName}: at ${holderName}, no line to ${targetName}` };
    }
    return { kind: "no_line", resource, targetName, fromName: holderName, blocked: true, text: `No line to ${targetName}` };
}

/**
 * Explain why `resource` is not currently available at `targetBase` when
 * another base of the same side holds it (or a shipment is already in transit).
 * Returns `null` for single-base matches, global energy/power/ammo, or when
 * no other base holds the material and nothing is inbound.
 */
export function explainResourceSupplyToBase({
    world,
    match,
    side,
    targetBase,
    resource,
    missingAmount = 1,
    rules = null,
    baseSystem = null,
    tileSize = 48
} = {}) {
    if (!world || !match || !targetBase || !resource || !STORED_IDS.includes(resource)) return null;
    const bases = basesOf(match, side);
    if (bases.length <= 1) return null;

    const yards = getStandingYards(world, side, baseSystem);
    const resName = getResourceDisplayName(resource);
    const carrierLines = collectCarrierLines(world, match, side, rules, tileSize);
    const trains = getActiveTrains(world, side);

    // 1. Cargo already aboard an active train heading to `targetBase`
    let inboundAmount = 0;
    let bestEta = null;
    for (const ent of trains) {
        const tr = ent.getComponent("TrainComponent");
        const carried = Number(tr?.cargo?.[resource]) || 0;
        if (carried <= 0) continue;
        const key = lineKey(tr);
        const line = carrierLines.find((l) => lineKey(l) === key && l.stands);
        if (!line) continue;
        const destBase = tr.heading > 0 ? line.baseB : line.baseA;
        if (destBase !== targetBase) continue;
        inboundAmount += carried;
        const meta = trainEtaMeta(tr, line, line.rule, line.effects, world, tileSize);
        if (bestEta === null || meta.etaToDest < bestEta) bestEta = meta.etaToDest;
    }
    if (inboundAmount > 0 && bestEta !== null) {
        const rounded = Math.max(1, Math.floor(inboundAmount));
        return {
            kind: "on_the_way",
            resource,
            amount: rounded,
            etaSec: bestEta,
            blocked: false,
            text: `${resName}: ${rounded} on the way, ${bestEta} s`
        };
    }

    // 2. Active pipeline delivering diesel to `targetBase`
    const holders = bases.filter((b) => b !== targetBase && Math.floor(b.goods?.[resource] ?? 0) >= 1);
    if (holders.length === 0) return null;

    const candidates = [];
    for (const holder of holders) {
        const info = inspectCarrierLinesForPair({
            world, match, side, resource, missingAmount, targetBase, holder, carrierLines, trains, rules, baseSystem, tileSize, bases, yards
        });
        if (info) candidates.push(info);
    }
    if (candidates.length === 0) return null;

    // Pick best: on_the_way > fetching > giver_needs_own > giver_reserve > line state > other_base_no_line > no_line
    const priority = (c) => {
        if (c.kind === "on_the_way") return 0;
        if (c.kind === "fetching") return 1;
        return 10 + rankBlockedReason(c.kind);
    };
    candidates.sort((a, b) => priority(a) - priority(b) || (a.etaSec ?? Infinity) - (b.etaSec ?? Infinity));
    return candidates[0];
}

/**
 * Explain every missing resource of a paused build/unit/research queue entry.
 * Returns `{ reasons, byResource, inbound, text }` or `null` when no
 * cross-base / inbound explanation applies.
 */
export function explainStoppedBuild({
    world,
    match,
    side,
    entry,
    targetBase,
    rules = null,
    baseSystem = null,
    tileSize = 48
} = {}) {
    if (!entry || !targetBase || !world || !match) return null;
    const shortfall = entry.build?.missingResources || null;
    const missingEntries = shortfall
        ? Object.entries(shortfall).filter(([, amt]) => Number(amt) > 0)
        : (entry.missingResource ? [[entry.missingResource, 1]] : []);
    if (missingEntries.length === 0) return null;

    const reasons = [];
    const seenTexts = new Set();
    const byResource = {};
    const inbound = {};
    let anyExplained = false;

    for (const [resource, missingAmount] of missingEntries) {
        const info = explainResourceSupplyToBase({
            world, match, side, targetBase, resource, missingAmount, rules, baseSystem, tileSize
        });
        if (!info) continue;
        anyExplained = true;
        byResource[resource] = info;
        if (info.kind === "on_the_way" && info.amount > 0 && Number.isFinite(info.etaSec)) {
            inbound[resource] = { amount: info.amount, etaSec: info.etaSec };
        }
        if (!seenTexts.has(info.text)) {
            seenTexts.add(info.text);
            reasons.push(info.text);
        }
    }

    if (!anyExplained) return null;
    return {
        reasons,
        byResource,
        inbound,
        text: reasons.join(" · ")
    };
}

function pausedResourcesAtBase(match, side, targetBase, baseSystem, world, tileSize) {
    const needed = new Map();
    const record = (res, amt = 1) => {
        if (!res || !STORED_IDS.includes(res)) return;
        needed.set(res, Math.max(needed.get(res) || 0, Math.max(1, Math.ceil(Number(amt) || 1))));
    };
    const needMap = baseSystem?.needOf?.(side, targetBase) || {};
    for (const [res, amt] of Object.entries(needMap)) {
        if (STORED_IDS.includes(res) && amt > (targetBase.goods?.[res] || 0)) {
            record(res, amt - (targetBase.goods?.[res] || 0));
        }
    }
    const yard = match?.construction?.[side];
    const inspectEntry = (entry) => {
        if (!entry?.paused || !baseSystem?.payingBase) return;
        if (baseSystem.payingBase(side, entry) !== targetBase) return;
        const shortfall = entry.build?.missingResources;
        if (shortfall) {
            for (const [res, amt] of Object.entries(shortfall)) {
                if (amt > 0) record(res, amt);
            }
        } else if (entry.missingResource) {
            record(entry.missingResource, 1);
        }
    };
    if (yard) {
        for (const entry of yard.queue?.items || []) inspectEntry(entry);
        for (const uq of Object.values(yard.unitQueues || {})) {
            for (const entry of uq?.items || []) inspectEntry(entry);
        }
    }
    const research = match?.tierResearch?.[side];
    if (research?.paused && research.missingResource) {
        const resBase = baseSystem?.payingBase
            ? baseSystem.payingBase(side, research)
            : resolveBaseOfEntity(world, match, side, research.hqId, tileSize);
        if (resBase === targetBase) record(research.missingResource, 1);
    }
    return needed;
}

/**
 * Compute per-material status/blocking reasons for the clicked transport line panel.
 * Returns `{ fromName, toName, reasons: Array<{resource, kind, blocked, text}> }`.
 */
export function explainLinePanelReasons({
    world,
    match,
    side,
    line,
    rules = null,
    baseSystem = null,
    tileSize = 48
} = {}) {
    if (!world || !match || !line) return { fromName: null, toName: null, reasons: [] };
    const bases = basesOf(match, side);
    const yards = getStandingYards(world, side, baseSystem);
    const baseA = resolveBaseOfEntity(world, match, side, line.from, tileSize);
    const baseB = resolveBaseOfEntity(world, match, side, line.to, tileSize);
    const fromName = baseA ? baseDisplayName(baseA, { bases, yards }) : null;
    const toName = baseB ? baseDisplayName(baseB, { bases, yards }) : null;
    if (!baseA || !baseB || baseA === baseB) {
        return { fromName, toName, reasons: [] };
    }

    const carries = line.rule?.carries || rules?.lines?.[line.kind]?.carries || [];
    const order = lineOrder(match, side, line);
    const key = lineKey(line);
    const carrierLines = collectCarrierLines(world, match, side, rules, tileSize);
    const enrichedLine = carrierLines.find((l) => lineKey(l) === key) || {
        ...line,
        rule: line.rule || rules?.lines?.[line.kind],
        effects: upgradeEffects(match, side, rules),
        baseA,
        baseB
    };
    const trains = getActiveTrains(world, side);
    const lineTrains = trains.filter((e) => lineKey(e.getComponent("TrainComponent")) === key);

    const reasons = [];
    const coveredResources = new Set();

    // 1. Cargo currently in transit on this specific line
    const transitAgg = new Map();
    for (const ent of lineTrains) {
        const tr = ent.getComponent("TrainComponent");
        const meta = trainEtaMeta(tr, enrichedLine, enrichedLine.rule, enrichedLine.effects, world, tileSize);
        for (const [res, amt] of Object.entries(tr?.cargo || {})) {
            if (!(amt > 0)) continue;
            const prev = transitAgg.get(res);
            if (!prev) transitAgg.set(res, { amount: amt, etaSec: meta.etaToDest });
            else {
                prev.amount += amt;
                prev.etaSec = Math.min(prev.etaSec, meta.etaToDest);
            }
        }
    }
    for (const [res, { amount, etaSec }] of transitAgg.entries()) {
        const rounded = Math.max(1, Math.floor(amount));
        const resName = getResourceDisplayName(res);
        reasons.push({
            resource: res,
            kind: "on_the_way",
            blocked: false,
            text: `${resName}: ${rounded} on the way, ${etaSec} s`
        });
        coveredResources.add(res);
    }

    // 2. Unmet needs at either endpoint of this line
    const endpoints = [
        { target: baseB, other: baseA },
        { target: baseA, other: baseB }
    ];
    for (const { target, other } of endpoints) {
        const needed = pausedResourcesAtBase(match, side, target, baseSystem, world, tileSize);
        for (const [res, missingAmount] of needed.entries()) {
            if (coveredResources.has(res) || !carries.includes(res)) continue;
            let info = null;
            if (Math.floor(other.goods?.[res] ?? 0) >= 1) {
                info = inspectCarrierLinesForPair({
                    world, match, side, resource: res, missingAmount, targetBase: target, holder: other, carrierLines, trains, rules, baseSystem, tileSize, bases, yards, lineFilter: key
                });
            } else {
                const thirdHolders = bases.filter((b) => b !== baseA && b !== baseB && Math.floor(b.goods?.[res] ?? 0) >= 1);
                if (thirdHolders.length > 0) {
                    const third = thirdHolders[0];
                    info = {
                        kind: "other_base_no_line",
                        resource: res,
                        blocked: true,
                        text: `${getResourceDisplayName(res)}: at ${baseDisplayName(third, { bases, yards })}, no line to ${baseDisplayName(target, { bases, yards })}`
                    };
                }
            }
            if (info) {
                reasons.push({
                    resource: res,
                    kind: info.kind,
                    blocked: Boolean(info.blocked),
                    text: info.text
                });
                coveredResources.add(res);
            }
        }
    }

    // 3. Switched-off materials held by either endpoint not already listed
    for (const res of order.stopped || []) {
        if (coveredResources.has(res) || !carries.includes(res)) continue;
        if (Math.floor(baseA.goods?.[res] ?? 0) >= 1 || Math.floor(baseB.goods?.[res] ?? 0) >= 1) {
            reasons.push({
                resource: res,
                kind: "switched_off",
                blocked: true,
                text: `${getResourceDisplayName(res)}: switched off on the line`
            });
            coveredResources.add(res);
        }
    }

    return { fromName, toName, reasons };
}
