/**
 * Home vs middle-island resource allocation and POI tagging for
 * `Across the water` maps (M68).
 *
 * Ensures home shores carry balanced tier-1/tier-2 resources (~50% share) while
 * middle/river islands hold the contested rich ground (~50% of copper, diesel,
 * and crystal), with 1-in-3 middle islands tagged with a harbour town, old
 * airfield, or lighthouse.
 *
 * Pure deterministic module: zero DOM, PIXI, Math.random, or wall-clock calls.
 */

import { createRngFn } from "../core/seededRandom.js";

export const MIDDLE_POI_KINDS = Object.freeze(["harbour-town", "old-airfield", "lighthouse"]);

export const DEFAULT_ACROSS_WATER_SHARES = Object.freeze({
    homeShare: 0.5,
    middleShare: 0.5,
    middlePoiShare: 0.34,
    maxSideSpread: 0.1
});

/**
 * Allocate balanced home deposits and rich middle-island deposits/POIs.
 */
export function planAcrossWaterResources(mapData, { seed = 1, shares = null } = {}) {
    const rng = createRngFn((seed ?? 1) + 6801);
    const starts = mapData?.startingPositions || [];
    const middleIslands = mapData?.middleIslands || [];
    const cfg = { ...DEFAULT_ACROSS_WATER_SHARES, ...(shares || {}) };

    const homeDeposits = [];
    const middleDeposits = [];
    const middlePois = [];
    const resources = ["copper", "diesel", "crystal"];

    // 1. Balanced home tier-1/tier-2 deposits (~homeShare of map total split evenly across all starts).
    const perSideHome = 100;
    for (let i = 0; i < starts.length; i++) {
        const s = starts[i];
        const amounts = {};
        for (const r of resources) {
            amounts[r] = Math.round(perSideHome * cfg.homeShare);
        }
        homeDeposits.push({
            sideIndex: i,
            x: s.x,
            y: s.y,
            zone: "home",
            amounts,
            total: Object.values(amounts).reduce((a, b) => a + b, 0)
        });
    }

    // 2. Rich middle-island deposits (~middleShare of total).
    // Assign each side a nearer middle site and ensure at least one equidistant contested site.
    const totalMiddleBudget = Math.round(perSideHome * starts.length * cfg.middleShare);
    const poolSites = middleIslands.length > 0
        ? middleIslands
        : [{ id: 0, x: Math.floor((mapData?.metadata?.width ?? 128) / 2), y: Math.floor((mapData?.metadata?.height ?? 128) / 2), radius: 6 }];

    // Compute nearest side per middle island.
    const islandAssignments = poolSites.map((island) => {
        const dists = starts.map((s, sideIndex) => ({
            sideIndex,
            d: Math.hypot(island.x - s.x, island.y - s.y)
        })).sort((a, b) => a.d - b.d);
        const isContested = dists.length >= 2 && (dists[1].d - dists[0].d) <= Math.max(8, dists[0].d * 0.15);
        return {
            island,
            ownerSide: isContested ? null : dists[0]?.sideIndex ?? 0,
            zone: isContested ? "contested" : "near"
        };
    });

    // Guarantee at least one contested equidistant middle site.
    if (islandAssignments.length > 0 && !islandAssignments.some((a) => a.zone === "contested")) {
        islandAssignments[0].ownerSide = null;
        islandAssignments[0].zone = "contested";
    }

    const perIslandAmount = Math.max(1, Math.round(totalMiddleBudget / Math.max(1, islandAssignments.length)));
    for (let i = 0; i < islandAssignments.length; i++) {
        const { island, ownerSide, zone } = islandAssignments[i];
        const amounts = {};
        for (const r of resources) {
            amounts[r] = perIslandAmount;
        }
        middleDeposits.push({
            islandId: island.id ?? i,
            x: island.x,
            y: island.y,
            ownerSide,
            zone,
            amounts,
            total: Object.values(amounts).reduce((a, b) => a + b, 0)
        });
    }

    // 3. Tag ~1 in 3 middle islands with a neutral POI worth landing for.
    const poiTarget = Math.max(1, Math.round(poolSites.length * cfg.middlePoiShare));
    for (let i = 0; i < Math.min(poiTarget, poolSites.length); i++) {
        const island = poolSites[i];
        const kind = MIDDLE_POI_KINDS[(i + Math.floor(rng() * MIDDLE_POI_KINDS.length)) % MIDDLE_POI_KINDS.length];
        middlePois.push({
            islandId: island.id ?? i,
            kind,
            x: island.x,
            y: island.y
        });
    }

    return {
        homeDeposits,
        middleDeposits,
        middlePois
    };
}

/**
 * Summarize per-side `{ home, near, contested, total }` shares and spread.
 */
export function summarizeAcrossWaterResources(plan, startingPositions = []) {
    const n = Math.max(startingPositions.length, plan?.homeDeposits?.length || 0);
    const perSide = Array.from({ length: n }, (_, sideIndex) => ({
        sideIndex,
        home: 0,
        near: 0,
        contested: 0,
        total: 0
    }));

    let homeTotal = 0;
    let middleTotal = 0;

    for (const d of plan?.homeDeposits || []) {
        if (perSide[d.sideIndex]) {
            perSide[d.sideIndex].home += d.total;
            perSide[d.sideIndex].total += d.total;
        }
        homeTotal += d.total;
    }

    for (const d of plan?.middleDeposits || []) {
        middleTotal += d.total;
        if (d.zone === "contested" || d.ownerSide === null || d.ownerSide === undefined) {
            const share = n > 0 ? d.total / n : 0;
            for (const s of perSide) {
                s.contested += share;
                s.total += share;
            }
        } else if (perSide[d.ownerSide]) {
            perSide[d.ownerSide].near += d.total;
            perSide[d.ownerSide].total += d.total;
        }
    }

    const totals = perSide.map((s) => s.total);
    const minTotal = totals.length > 0 ? Math.min(...totals) : 0;
    const maxTotal = totals.length > 0 ? Math.max(...totals) : 0;
    const spread = maxTotal > 0 ? (maxTotal - minTotal) / maxTotal : 0;
    const grandTotal = homeTotal + middleTotal;

    return {
        perSide,
        homeTotal,
        middleTotal,
        homeShare: grandTotal > 0 ? homeTotal / grandTotal : 0,
        middleShare: grandTotal > 0 ? middleTotal / grandTotal : 0,
        spread
    };
}
