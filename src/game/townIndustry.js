/**
 * TW36 — What a town makes and sells, and where its money comes from and goes.
 *
 * Pure ESM module (zero bare `.json` imports, zero DOM/PIXI deps) so
 * HeadlessMatchRunner runs cleanly. Mirrors `public/assets/data/town-industry.json`.
 */

export const TOWN_INDUSTRY_DATA = {
    goods: {
        grain: { exportPrice: 2, localUse: true },
        bread: { exportPrice: 0, localUse: true },
        trunks: { exportPrice: 2, localUse: true },
        timber: { exportPrice: 5, localUse: true },
        milk: { exportPrice: 2, localUse: true },
        butter: { exportPrice: 6, localUse: true },
        steel: { exportPrice: 4, localUse: true },
        goods: { exportPrice: 9, localUse: true },
        food: { exportPrice: 3, localUse: true },
        tins: { exportPrice: 7, localUse: true },
        stone: { exportPrice: 2, localUse: true },
        bricks: { exportPrice: 5, localUse: true },
        cloth: { exportPrice: 8, localUse: true }
    },
    chains: [
        {
            id: "bakery",
            kind: "local",
            steps: 1,
            jobs: 2,
            ratePerMin: 2,
            inputs: { grain: 2 },
            outputs: { bread: 2 },
            taxPerUnit: 1,
            exportPrice: 0
        },
        {
            id: "sawmill",
            kind: "export",
            steps: 1,
            jobs: 3,
            ratePerMin: 2,
            inputs: { trunks: 2 },
            outputs: { timber: 2 },
            taxPerUnit: 0,
            exportPrice: 5
        },
        {
            id: "dairy",
            kind: "export",
            steps: 1,
            jobs: 2,
            ratePerMin: 1.5,
            inputs: { milk: 2 },
            outputs: { butter: 2 },
            taxPerUnit: 0,
            exportPrice: 6
        },
        {
            id: "workshop-row",
            kind: "export",
            steps: 2,
            jobs: 4,
            ratePerMin: 1.5,
            inputs: { steel: 1, timber: 1 },
            outputs: { goods: 2 },
            taxPerUnit: 0,
            exportPrice: 9
        },
        {
            id: "cannery",
            kind: "export",
            steps: 1,
            jobs: 3,
            ratePerMin: 1.5,
            inputs: { food: 2 },
            outputs: { tins: 2 },
            taxPerUnit: 0,
            exportPrice: 7
        },
        {
            id: "brickworks",
            kind: "export",
            steps: 1,
            jobs: 3,
            ratePerMin: 1.5,
            inputs: { stone: 2 },
            outputs: { bricks: 2 },
            taxPerUnit: 0,
            exportPrice: 5
        },
        {
            id: "textile-mill",
            kind: "export",
            steps: 2,
            jobs: 4,
            ratePerMin: 1.2,
            inputs: { grain: 1, timber: 1 },
            outputs: { cloth: 2 },
            taxPerUnit: 0,
            exportPrice: 8
        }
    ],
    shops: [
        {
            id: "grocer",
            rare: false,
            customerThreshold: 12,
            reachTiles: 10,
            jobs: 2,
            taxPerCustomerPerMin: 0.15,
            sells: ["bread", "butter", "tins"]
        },
        {
            id: "butcher",
            rare: false,
            customerThreshold: 15,
            reachTiles: 12,
            jobs: 2,
            taxPerCustomerPerMin: 0.16,
            sells: ["food", "tins"]
        },
        {
            id: "barber",
            rare: false,
            customerThreshold: 20,
            reachTiles: 14,
            jobs: 1,
            taxPerCustomerPerMin: 0.12,
            sells: []
        },
        {
            id: "bookshop",
            rare: true,
            customerThreshold: 45,
            reachTiles: 24,
            jobs: 2,
            taxPerCustomerPerMin: 0.22,
            sells: ["goods"]
        },
        {
            id: "chemist",
            rare: true,
            customerThreshold: 40,
            reachTiles: 22,
            jobs: 2,
            taxPerCustomerPerMin: 0.2,
            sells: ["goods"]
        },
        {
            id: "department-store",
            rare: true,
            customerThreshold: 90,
            reachTiles: 36,
            jobs: 6,
            taxPerCustomerPerMin: 0.25,
            sells: ["goods", "cloth"]
        }
    ],
    upkeep: {
        serviceWagePerStaffPerMin: 1.2,
        fuelPerServiceBuildingPerMin: 0.8,
        streetRepairPerTilePerMin: 0.05,
        pipeRepairPerTilePerMin: 0.04
    },
    armyTradeIncomeCapRatio: 0.1
};

export const CHAIN_MAP = new Map(TOWN_INDUSTRY_DATA.chains.map((c) => [c.id, c]));
export const SHOP_MAP = new Map(TOWN_INDUSTRY_DATA.shops.map((s) => [s.id, s]));

export function findUnusedOutputs(data = TOWN_INDUSTRY_DATA) {
    const consumed = new Set();
    const sold = new Set();
    for (const c of data.chains || []) {
        for (const inp of Object.keys(c.inputs || {})) consumed.add(inp);
    }
    for (const s of data.shops || []) {
        for (const g of s.sells || []) sold.add(g);
    }
    const unused = [];
    for (const c of data.chains || []) {
        for (const out of Object.keys(c.outputs || {})) {
            const meta = data.goods?.[out];
            const exported = Boolean((meta && meta.exportPrice > 0) || c.exportPrice > 0);
            if (!consumed.has(out) && !sold.has(out) && !exported) {
                unused.push({ chainId: c.id, output: out });
            }
        }
    }
    return unused;
}

export function createTownIndustryState(init = {}) {
    const stock = {};
    if (init.stock && typeof init.stock === "object") {
        for (const [k, v] of Object.entries(init.stock)) {
            if (Number.isFinite(Number(v))) stock[k] = Math.max(0, Number(v));
        }
    }
    return {
        coins: Number.isFinite(Number(init.coins)) ? Number(init.coins) : 40,
        stock,
        inDebt: Boolean(init.inDebt),
        canBuild: init.canBuild === undefined ? true : Boolean(init.canBuild),
        openShops: Array.isArray(init.openShops) ? [...init.openShops] : [],
        closedShops: Array.isArray(init.closedShops) ? [...init.closedShops] : [],
        stalledChains: Array.isArray(init.stalledChains) ? init.stalledChains.map((s) => ({ ...s })) : [],
        closedForDebt: Array.isArray(init.closedForDebt) ? [...init.closedForDebt] : [],
        priorityOrder: Array.isArray(init.priorityOrder) ? [...init.priorityOrder] : [],
        lastExportIncome: Number.isFinite(Number(init.lastExportIncome)) ? Number(init.lastExportIncome) : 0,
        lastLocalTaxIncome: Number.isFinite(Number(init.lastLocalTaxIncome)) ? Number(init.lastLocalTaxIncome) : 0,
        lastRunningCosts: Number.isFinite(Number(init.lastRunningCosts)) ? Number(init.lastRunningCosts) : 0,
        lastNetPerMin: Number.isFinite(Number(init.lastNetPerMin)) ? Number(init.lastNetPerMin) : 0,
        exportJobs: Number.isFinite(Number(init.exportJobs)) ? Number(init.exportJobs) : 0,
        localJobs: Number.isFinite(Number(init.localJobs)) ? Number(init.localJobs) : 0,
        armyTradeSpentBySide: init.armyTradeSpentBySide && typeof init.armyTradeSpentBySide === "object"
            ? { ...init.armyTradeSpentBySide }
            : {}
    };
}

export function initTownIndustry(town, init = {}) {
    if (!town) return null;
    if (!town.industryState) {
        town.industryState = createTownIndustryState(init);
    }
    return town.industryState;
}

function countCustomersInReach(shop, town, context) {
    if (Number.isFinite(context.customersInReach?.[shop.id])) {
        return context.customersInReach[shop.id];
    }
    if (Array.isArray(context.nearbyTowns)) {
        const tx = Number(town.x || 0);
        const ty = Number(town.y || 0);
        let total = 0;
        for (const nt of context.nearbyTowns) {
            if (!nt) continue;
            const dist = Math.hypot((nt.x || 0) - tx, (nt.y || 0) - ty);
            if (dist <= shop.reachTiles) {
                total += Number(nt.population || nt.populationState?.total || 0);
            }
        }
        return total;
    }
    return Number(town.population || town.populationState?.total || 0);
}

export function stepTownIndustry(town, dtSeconds, context = {}) {
    if (!town || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return null;
    const st = initTownIndustry(town);
    const dtMin = dtSeconds / 60;
    const buildings = Array.isArray(town.buildings) ? town.buildings : [];

    // Respect optional priorityOrder supplied by player or context
    if (Array.isArray(context.priorityOrder)) {
        st.priorityOrder = [...context.priorityOrder];
    }

    const closedSet = new Set(st.closedForDebt);
    const stalledChains = [];
    let exportIncome = 0;
    let localTaxIncome = 0;
    let exportJobs = 0;
    let localJobs = 0;

    // 1. Run production chains (<= 2 steps each)
    for (const b of buildings) {
        if (!b || b.destroyed || b.kind === "ruin") continue;
        const bId = b.id || b.type || "";
        const chain = CHAIN_MAP.get(bId);
        if (!chain) continue;
        const key = b.instanceId || bId;
        if (closedSet.has(key) || b.closed) continue;
        if (b.staffed === false) continue;

        const cycles = chain.ratePerMin * dtMin;
        let missingInput = null;
        for (const [inp, qty] of Object.entries(chain.inputs)) {
            const need = qty * cycles;
            if ((st.stock[inp] || 0) + 1e-9 < need) {
                missingInput = inp;
                break;
            }
        }
        if (missingInput) {
            stalledChains.push({ id: bId, missing: missingInput });
            continue;
        }

        for (const [inp, qty] of Object.entries(chain.inputs)) {
            st.stock[inp] = Math.max(0, (st.stock[inp] || 0) - qty * cycles);
        }
        for (const [out, qty] of Object.entries(chain.outputs)) {
            const produced = qty * cycles;
            if (chain.kind === "export") {
                const price = chain.exportPrice || TOWN_INDUSTRY_DATA.goods[out]?.exportPrice || 0;
                if (context.autoExport !== false) {
                    exportIncome += produced * price;
                } else {
                    st.stock[out] = (st.stock[out] || 0) + produced;
                }
            } else {
                st.stock[out] = (st.stock[out] || 0) + produced;
                localTaxIncome += produced * (chain.taxPerUnit || 0);
            }
        }
        if (chain.kind === "export") exportJobs += chain.jobs;
        else localJobs += chain.jobs;
    }

    // 2. Open/close shops by customer count within reach
    const openShops = [];
    const closedShops = [];
    for (const b of buildings) {
        if (!b || b.destroyed || b.kind === "ruin") continue;
        const bId = b.id || b.type || "";
        const shop = SHOP_MAP.get(bId);
        if (!shop) continue;
        const key = b.instanceId || bId;
        const customers = countCustomersInReach(shop, town, context);
        if (closedSet.has(key) || b.closed || customers < shop.customerThreshold) {
            closedShops.push(bId);
        } else {
            openShops.push(bId);
            localJobs += shop.jobs;
            localTaxIncome += Math.min(customers, shop.customerThreshold * 3) * shop.taxPerCustomerPerMin * dtMin;
        }
    }

    // 3. Running costs continue even when people leave
    const u = TOWN_INDUSTRY_DATA.upkeep;
    const serviceStaff = Number.isFinite(context.serviceStaff)
        ? context.serviceStaff
        : (Number.isFinite(town.serviceStaff) ? town.serviceStaff : 0);
    const serviceBuildings = Number.isFinite(context.serviceBuildings)
        ? context.serviceBuildings
        : buildings.filter((b) => b && !b.destroyed && !closedSet.has(b.instanceId || b.id || b.type) && b.isService).length;
    const streetTiles = Number.isFinite(context.streetTiles)
        ? context.streetTiles
        : Number(town.streetTiles || 0);
    const pipeTiles = Number.isFinite(context.pipeTiles)
        ? context.pipeTiles
        : Number(town.pipeTiles || 0);

    const runningCosts = (
        serviceStaff * u.serviceWagePerStaffPerMin
        + serviceBuildings * u.fuelPerServiceBuildingPerMin
        + streetTiles * u.streetRepairPerTilePerMin
        + pipeTiles * u.pipeRepairPerTilePerMin
    ) * dtMin;

    // 4. Update balance & debt rules
    st.coins += exportIncome + localTaxIncome - runningCosts;
    st.openShops = openShops;
    st.closedShops = closedShops;
    st.stalledChains = stalledChains;
    st.exportJobs = exportJobs;
    st.localJobs = localJobs;
    st.lastExportIncome = exportIncome;
    st.lastLocalTaxIncome = localTaxIncome;
    st.lastRunningCosts = runningCosts;
    st.lastNetPerMin = (exportIncome + localTaxIncome - runningCosts) / dtMin;

    if (st.coins < 0) {
        st.inDebt = true;
        st.canBuild = false;
        // Close the last-marked building in priorityOrder that isn't already closed
        for (let i = st.priorityOrder.length - 1; i >= 0; i -= 1) {
            const key = st.priorityOrder[i];
            if (!st.closedForDebt.includes(key)) {
                st.closedForDebt.push(key);
                break;
            }
        }
    } else {
        st.inDebt = false;
        st.canBuild = true;
        if (st.closedForDebt.length > 0) {
            st.closedForDebt = [];
        }
    }

    return getTownLedgerSummary(town);
}

export function tradeTownWithSide(town, side, goodId, qty, options = {}) {
    const st = initTownIndustry(town);
    const meta = TOWN_INDUSTRY_DATA.goods[goodId];
    if (!meta || meta.exportPrice <= 0) {
        return { ok: false, reason: "good_not_exportable", tradedQty: 0, coinsPaid: 0, cappedBySideLimit: false };
    }
    const available = st.stock[goodId] || 0;
    const requested = Math.max(0, Number(qty || 0));
    if (requested <= 0 || available <= 0) {
        return { ok: false, reason: "insufficient_stock", tradedQty: 0, coinsPaid: 0, cappedBySideLimit: false };
    }
    const sideIncome = Number.isFinite(Number(options.sideOwnIncomePerMin)) ? Number(options.sideOwnIncomePerMin) : 100;
    const maxCoins = sideIncome * TOWN_INDUSTRY_DATA.armyTradeIncomeCapRatio;
    const already = Number(st.armyTradeSpentBySide[side] || 0);
    const remainingBudget = Math.max(0, maxCoins - already);

    const maxQtyByStock = Math.min(requested, available);
    const maxQtyByCap = remainingBudget / meta.exportPrice;
    const tradedQty = Math.min(maxQtyByStock, maxQtyByCap);
    const cappedBySideLimit = maxQtyByCap < maxQtyByStock;
    if (tradedQty <= 0) {
        return { ok: false, reason: "side_income_cap", tradedQty: 0, coinsPaid: 0, cappedBySideLimit: true };
    }
    const coinsPaid = tradedQty * meta.exportPrice;
    st.stock[goodId] = Math.max(0, available - tradedQty);
    st.coins += coinsPaid;
    st.armyTradeSpentBySide[side] = already + coinsPaid;
    return { ok: true, tradedQty, coinsPaid, cappedBySideLimit };
}

export function getTownLedgerSummary(town) {
    const st = initTownIndustry(town);
    return {
        coins: Number(st.coins.toFixed(2)),
        inDebt: st.inDebt,
        canBuild: st.canBuild,
        exportIncome: Number(st.lastExportIncome.toFixed(2)),
        localTaxIncome: Number(st.lastLocalTaxIncome.toFixed(2)),
        runningCosts: Number(st.lastRunningCosts.toFixed(2)),
        netPerMin: Number(st.lastNetPerMin.toFixed(2)),
        exportJobs: st.exportJobs,
        localJobs: st.localJobs,
        openShops: [...st.openShops],
        closedShops: [...st.closedShops],
        stalledChains: st.stalledChains.map((s) => ({ ...s })),
        closedForDebt: [...st.closedForDebt]
    };
}

export function stepAllTownIndustry(match, dtSeconds) {
    const towns = match?.neutralTowns;
    if (!Array.isArray(towns)) return;
    for (const town of towns) {
        if (!town) continue;
        stepTownIndustry(town, dtSeconds, {});
    }
}
