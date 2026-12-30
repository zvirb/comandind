/**
 * Work in a town: jobs, skills, and what comes first (TW34).
 *
 * Pure deterministic module: no PIXI, DOM, or JSON imports (Node v20 worker safe).
 * Mirrors `public/assets/data/town-jobs.json` verbatim (checked equal in Jest).
 * Shares a single worker roster with building staff (TW24) so no person is ever
 * counted twice.
 */

export const GAME_DAY_SEC = 1440;

export const WORK_CATEGORIES = Object.freeze([
    "food",
    "building",
    "gathering",
    "works",
    "care"
]);

export const SKILL_TIERS = Object.freeze([
    "hands",
    "trained",
    "learned"
]);

export const SKILL_RANK = Object.freeze({
    hands: 0,
    trained: 1,
    learned: 2
});

export const BUILDING_JOB_DEFS = Object.freeze({
    "family-tent": { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    home: { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    "desert-house": { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    "terrace-house": { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    "courtyard-house": { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    "row-house": { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    "suburban-house": { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    farmhouse: { category: "food", jobs: { hands: 0, trained: 0, learned: 0 } },
    flats: { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    "high-block": { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    "town-farm": { category: "food", jobs: { hands: 4, trained: 0, learned: 0 } },
    bakery: { category: "food", jobs: { hands: 2, trained: 1, learned: 0 } },
    dairy: { category: "food", jobs: { hands: 2, trained: 1, learned: 0 } },
    orchard: { category: "food", jobs: { hands: 3, trained: 0, learned: 0 } },
    greenhouse: { category: "food", jobs: { hands: 2, trained: 0, learned: 0 } },
    "fishing-boats": { category: "food", jobs: { hands: 3, trained: 0, learned: 0 } },
    cannery: { category: "food", jobs: { hands: 6, trained: 2, learned: 0 } },
    "builders-yard": { category: "building", jobs: { hands: 4, trained: 0, learned: 0 } },
    "building-site": { category: "building", jobs: { hands: 4, trained: 0, learned: 0 } },
    "road-yard": { category: "building", jobs: { hands: 3, trained: 0, learned: 0 } },
    "woodcutters-hut": { category: "gathering", jobs: { hands: 3, trained: 0, learned: 0 } },
    sawmill: { category: "gathering", jobs: { hands: 4, trained: 0, learned: 0 } },
    "town-pit": { category: "gathering", jobs: { hands: 4, trained: 0, learned: 0 } },
    "town-mine": { category: "gathering", jobs: { hands: 10, trained: 2, learned: 0 } },
    "coal-gallery": { category: "gathering", jobs: { hands: 8, trained: 0, learned: 0 } },
    "winding-tower": { category: "gathering", jobs: { hands: 18, trained: 4, learned: 2 } },
    scrapyard: { category: "gathering", jobs: { hands: 3, trained: 0, learned: 0 } },
    shop: { category: "works", jobs: { hands: 1, trained: 2, learned: 0 } },
    grocer: { category: "works", jobs: { hands: 1, trained: 2, learned: 0 } },
    market: { category: "works", jobs: { hands: 1, trained: 2, learned: 0 } },
    "factory-hall": { category: "works", jobs: { hands: 8, trained: 2, learned: 0 } },
    steelworks: { category: "works", jobs: { hands: 12, trained: 5, learned: 3 } },
    foundry: { category: "works", jobs: { hands: 12, trained: 5, learned: 3 } },
    "railway-station": { category: "works", jobs: { hands: 2, trained: 2, learned: 0 } },
    "town-power-plant": { category: "works", jobs: { hands: 0, trained: 2, learned: 1 } },
    bank: { category: "works", jobs: { hands: 0, trained: 2, learned: 1 } },
    school: { category: "care", jobs: { hands: 0, trained: 2, learned: 0 } },
    clinic: { category: "care", jobs: { hands: 0, trained: 2, learned: 0 } },
    hospital: { category: "care", jobs: { hands: 0, trained: 2, learned: 4 } },
    college: { category: "care", jobs: { hands: 0, trained: 0, learned: 4 } },
    university: { category: "care", jobs: { hands: 0, trained: 0, learned: 4 } },
    "fire-station": { category: "care", jobs: { hands: 2, trained: 2, learned: 0 } },
    "police-station": { category: "care", jobs: { hands: 0, trained: 2, learned: 0 } },
    "town-hall": { category: "care", jobs: { hands: 0, trained: 2, learned: 1 } },
    library: { category: "care", jobs: { hands: 0, trained: 2, learned: 0 } }
});

const CATEGORY_FALLBACK = Object.freeze({
    homes: { category: "building", jobs: { hands: 0, trained: 0, learned: 0 } },
    shops: { category: "works", jobs: { hands: 1, trained: 2, learned: 0 } },
    work: { category: "works", jobs: { hands: 4, trained: 0, learned: 0 } },
    civic: { category: "care", jobs: { hands: 0, trained: 2, learned: 0 } },
    faith: { category: "care", jobs: { hands: 0, trained: 1, learned: 0 } },
    leisure: { category: "care", jobs: { hands: 1, trained: 1, learned: 0 } }
});

function getBuildingKey(b, idx) {
    return String(b?.id ?? b?.buildingId ?? `${b?.buildingType || b?.type || b?.role || "b"}-${idx}`);
}

export function getBuildingJobSpec(b) {
    const type = b?.buildingType || b?.type || b?.role;
    if (type && BUILDING_JOB_DEFS[type]) return BUILDING_JOB_DEFS[type];
    if (b?.category && CATEGORY_FALLBACK[b.category]) return CATEGORY_FALLBACK[b.category];
    return { category: "works", jobs: { hands: 0, trained: 0, learned: 0 } };
}

function getTownBuildings(town) {
    const raw = Array.isArray(town?.layout?.buildings) ? town.layout.buildings : [];
    return raw.map((b, idx) => ({
        raw: b,
        id: getBuildingKey(b, idx),
        type: b?.buildingType || b?.type || b?.role || "home",
        x: Number(b?.x ?? town?.x ?? 0),
        y: Number(b?.y ?? town?.y ?? 0),
        alive: !(typeof b?.health === "number" && b.health <= 0),
        spec: getBuildingJobSpec(b)
    }));
}

function makeWorker(ws, idx, { homeX = 0, homeY = 0, skill = "hands" } = {}) {
    const safeSkill = SKILL_RANK[skill] !== undefined ? skill : "hands";
    const id = `w-${ws._nextWorkerSeq++}`;
    return {
        id,
        homeX: Number(homeX) || 0,
        homeY: Number(homeY) || 0,
        skill: safeSkill,
        jobBuildingId: null,
        slotSkill: null,
        order: idx
    };
}

export function initTownWork(town, {
    priorityOrder = WORK_CATEGORIES,
    workers = null,
    trainedCount = 2,
    learnedCount = 0
} = {}) {
    const validOrder = [];
    for (const c of priorityOrder) {
        if (WORK_CATEGORIES.includes(c) && !validOrder.includes(c)) validOrder.push(c);
    }
    for (const c of WORK_CATEGORIES) {
        if (!validOrder.includes(c)) validOrder.push(c);
    }

    const ws = {
        priorityOrder: validOrder,
        overrides: {},
        workers: [],
        assignments: {},
        trainingAccum: { trained: 0, learned: 0 },
        simClockSec: 0,
        _nextWorkerSeq: 1
    };

    const tx = Number(town?.x) || 0;
    const ty = Number(town?.y) || 0;
    if (Array.isArray(workers)) {
        for (let i = 0; i < workers.length; i++) {
            const w = workers[i];
            ws.workers.push(makeWorker(ws, i, {
                homeX: w.homeX ?? tx,
                homeY: w.homeY ?? ty,
                skill: w.skill || "hands"
            }));
        }
    } else {
        const popCount = Math.max(0, Math.floor(Number(town?.populationState?.workers) || 0));
        for (let i = 0; i < popCount; i++) {
            const skill = i < learnedCount
                ? "learned"
                : (i < learnedCount + trainedCount ? "trained" : "hands");
            ws.workers.push(makeWorker(ws, i, {
                homeX: tx + ((i % 5) - 2),
                homeY: ty + ((Math.floor(i / 5) % 5) - 2),
                skill
            }));
        }
    }

    if (town) {
        town.workState = ws;
        assignTownWork(town);
    }
    return ws;
}

export function setWorkPriorityOrder(town, order, { rebalance = true } = {}) {
    if (!town?.workState) initTownWork(town);
    const ws = town.workState;
    const clean = [];
    for (const c of Array.isArray(order) ? order : []) {
        if (WORK_CATEGORIES.includes(c) && !clean.includes(c)) clean.push(c);
    }
    for (const c of WORK_CATEGORIES) {
        if (!clean.includes(c)) clean.push(c);
    }
    ws.priorityOrder = clean;
    if (rebalance) {
        for (const w of ws.workers) {
            w.jobBuildingId = null;
            w.slotSkill = null;
        }
    }
    return assignTownWork(town);
}

export function setBuildingWorkOverride(town, buildingId, mode = "normal", { rebalance = true } = {}) {
    if (!town?.workState) initTownWork(town);
    const ws = town.workState;
    const key = String(buildingId);
    if (mode === "priority" || mode === "closed") {
        ws.overrides[key] = mode;
    } else {
        delete ws.overrides[key];
    }
    if (rebalance) {
        for (const w of ws.workers) {
            w.jobBuildingId = null;
            w.slotSkill = null;
        }
    }
    return assignTownWork(town);
}

export function addSkilledSettlers(town, settlers = []) {
    if (!town?.workState) initTownWork(town);
    const ws = town.workState;
    const tx = Number(town?.x) || 0;
    const ty = Number(town?.y) || 0;
    const added = [];
    for (const s of settlers) {
        if (!s) continue;
        const w = makeWorker(ws, ws.workers.length, {
            homeX: s.homeX ?? tx,
            homeY: s.homeY ?? ty,
            skill: s.skill || "hands"
        });
        ws.workers.push(w);
        added.push(w);
    }
    if (town.populationState) {
        town.populationState.workers = ws.workers.length;
    }
    assignTownWork(town);
    return added;
}

function syncWorkerCountWithPopulation(town, ws) {
    if (!town?.populationState || typeof town.populationState.workers !== "number") return;
    const target = Math.max(0, Math.floor(town.populationState.workers));
    if (target === ws.workers.length) return;
    if (target > ws.workers.length) {
        const tx = Number(town?.x) || 0;
        const ty = Number(town?.y) || 0;
        while (ws.workers.length < target) {
            const idx = ws.workers.length;
            ws.workers.push(makeWorker(ws, idx, {
                homeX: tx + ((idx % 5) - 2),
                homeY: ty + ((Math.floor(idx / 5) % 5) - 2),
                skill: "hands"
            }));
        }
    } else {
        // Release excess workers starting from idle, then hands, then highest index
        ws.workers.sort((a, b) => {
            const idleA = a.jobBuildingId ? 1 : 0;
            const idleB = b.jobBuildingId ? 1 : 0;
            if (idleA !== idleB) return idleA - idleB;
            return b.order - a.order;
        });
        ws.workers.length = target;
        ws.workers.sort((a, b) => a.order - b.order);
    }
}

/**
 * Assign workers to buildings by override/category priority, nearest distance,
 * and skill eligibility. Existing jobs are retained when still valid.
 */
export function assignTownWork(town) {
    if (!town) return null;
    if (!town.workState) initTownWork(town);
    const ws = town.workState;
    syncWorkerCountWithPopulation(town, ws);

    const buildings = getTownBuildings(town);
    const buildingById = new Map();
    for (const b of buildings) buildingById.set(b.id, b);

    // Build priority rank lookup
    const catRank = {};
    ws.priorityOrder.forEach((c, i) => { catRank[c] = i; });

    const openBuildings = buildings.filter((b) => b.alive && ws.overrides[b.id] !== "closed");
    openBuildings.sort((a, b) => {
        const pa = ws.overrides[a.id] === "priority" ? 0 : 1;
        const pb = ws.overrides[b.id] === "priority" ? 0 : 1;
        if (pa !== pb) return pa - pb;
        const ca = catRank[a.spec.category] ?? 99;
        const cb = catRank[b.spec.category] ?? 99;
        if (ca !== cb) return ca - cb;
        return a.id.localeCompare(b.id);
    });

    // Reset assignment containers
    const assignments = {};
    const remainingSlots = new Map();
    let totalOpenJobs = 0;

    for (const b of buildings) {
        const jobs = b.spec.jobs;
        const needed = b.alive && ws.overrides[b.id] !== "closed"
            ? (jobs.hands + jobs.trained + jobs.learned)
            : 0;
        totalOpenJobs += needed;
        assignments[b.id] = {
            buildingId: b.id,
            type: b.type,
            category: b.spec.category,
            closed: !b.alive || ws.overrides[b.id] === "closed",
            priority: ws.overrides[b.id] === "priority",
            needed,
            filled: 0,
            efficiency: needed === 0 ? (b.alive && ws.overrides[b.id] !== "closed" ? 1 : 0) : 0,
            workerIds: [],
            bySkill: { hands: 0, trained: 0, learned: 0 }
        };
        if (needed > 0) {
            remainingSlots.set(b.id, {
                hands: jobs.hands,
                trained: jobs.trained,
                learned: jobs.learned
            });
        }
    }

    // Validate existing assignments; workers whose building closed/fell become idle
    const idleBuckets = { hands: [], trained: [], learned: [] };
    for (const w of ws.workers) {
        const bid = w.jobBuildingId;
        const slots = bid ? remainingSlots.get(bid) : null;
        const slotSkill = w.slotSkill;
        if (
            bid
            && slots
            && buildingById.has(bid)
            && slotSkill
            && slots[slotSkill] > 0
            && SKILL_RANK[w.skill] >= SKILL_RANK[slotSkill]
        ) {
            slots[slotSkill] -= 1;
            const asgn = assignments[bid];
            asgn.filled += 1;
            asgn.workerIds.push(w.id);
            asgn.bySkill[slotSkill] += 1;
        } else {
            w.jobBuildingId = null;
            w.slotSkill = null;
            idleBuckets[w.skill].push(w);
        }
    }

    // Fill highest-skill slots first across priority-override buildings, then
    // category by category in priorityOrder. Within the same priority tier, each
    // idle worker takes the nearest open building that fits their skill.
    const skillPass = [
        { slotSkill: "learned", eligible: ["learned"] },
        { slotSkill: "trained", eligible: ["trained", "learned"] },
        { slotSkill: "hands", eligible: ["hands", "trained", "learned"] }
    ];

    const priorityGroups = [
        openBuildings.filter((b) => ws.overrides[b.id] === "priority"),
        ...ws.priorityOrder.map((cat) => openBuildings.filter((b) => ws.overrides[b.id] !== "priority" && b.spec.category === cat))
    ];

    const assignGroup = (group, slotSkill, eligibleSkills) => {
        if (group.length === 0) return;
        for (const workerSkill of eligibleSkills) {
            const list = idleBuckets[workerSkill];
            if (!list || list.length === 0) continue;
            const remaining = [];
            for (const w of list) {
                let bestB = null;
                let bestDistSq = Infinity;
                for (const b of group) {
                    const slots = remainingSlots.get(b.id);
                    if (!slots || slots[slotSkill] <= 0) continue;
                    const dx = b.x - w.homeX;
                    const dy = b.y - w.homeY;
                    const d2 = dx * dx + dy * dy;
                    if (d2 < bestDistSq || (d2 === bestDistSq && b.id < bestB.id)) {
                        bestDistSq = d2;
                        bestB = b;
                    }
                }
                if (bestB) {
                    const slots = remainingSlots.get(bestB.id);
                    slots[slotSkill] -= 1;
                    w.jobBuildingId = bestB.id;
                    w.slotSkill = slotSkill;
                    const asgn = assignments[bestB.id];
                    asgn.filled += 1;
                    asgn.workerIds.push(w.id);
                    asgn.bySkill[slotSkill] += 1;
                } else {
                    remaining.push(w);
                }
            }
            idleBuckets[workerSkill] = remaining;
        }
    };

    for (const pass of skillPass) {
        for (const group of priorityGroups) {
            assignGroup(group, pass.slotSkill, pass.eligible);
        }
    }

    // Finalize building efficiencies
    for (const b of buildings) {
        const asgn = assignments[b.id];
        if (asgn.closed) {
            asgn.efficiency = 0;
        } else if (asgn.needed === 0) {
            asgn.efficiency = 1;
        } else {
            asgn.efficiency = Math.round((asgn.filled / asgn.needed) * 1000) / 1000;
        }
    }

    ws.assignments = assignments;
    if (town.populationState) {
        town.populationState.jobs = totalOpenJobs;
    }
    return assignments;
}

/**
 * Canonical staff list for a building — shared by TW24 and TW34 so a worker
 * is never counted twice.
 */
export function getBuildingStaffList(town, buildingId) {
    const ws = town?.workState;
    if (!ws) return { buildingId: String(buildingId), needed: 0, filled: 0, efficiency: 0, workerIds: [], workers: [] };
    const asgn = ws.assignments?.[String(buildingId)];
    if (!asgn) return { buildingId: String(buildingId), needed: 0, filled: 0, efficiency: 0, workerIds: [], workers: [] };
    const idSet = new Set(asgn.workerIds);
    return {
        buildingId: asgn.buildingId,
        needed: asgn.needed,
        filled: asgn.filled,
        efficiency: asgn.efficiency,
        workerIds: [...asgn.workerIds],
        workers: ws.workers.filter((w) => idSet.has(w.id))
    };
}

/**
 * Reports whether the town has too few jobs or too few workers (and missing
 * trained/learned skills), each with actionable advice.
 */
export function getWorkAdvice(town) {
    const ws = town?.workState;
    if (!ws) {
        return {
            totalWorkers: 0,
            employedWorkers: 0,
            unemployedWorkers: 0,
            totalJobs: 0,
            filledJobs: 0,
            unfilledJobs: 0,
            missingTrained: 0,
            missingLearned: 0,
            warnings: []
        };
    }

    const totalWorkers = ws.workers.length;
    let employedWorkers = 0;
    for (const w of ws.workers) {
        if (w.jobBuildingId) employedWorkers += 1;
    }
    const unemployedWorkers = totalWorkers - employedWorkers;

    let totalJobs = 0;
    let filledJobs = 0;
    let missingTrained = 0;
    let missingLearned = 0;
    const buildings = getTownBuildings(town);
    for (const b of buildings) {
        const asgn = ws.assignments[b.id];
        if (!asgn || asgn.closed) continue;
        totalJobs += asgn.needed;
        filledJobs += asgn.filled;
        missingTrained += Math.max(0, b.spec.jobs.trained - asgn.bySkill.trained);
        missingLearned += Math.max(0, b.spec.jobs.learned - asgn.bySkill.learned);
    }

    const unfilledJobs = Math.max(0, totalJobs - filledJobs);
    const warnings = [];
    if (unemployedWorkers > 0) {
        warnings.push({
            code: "too-few-jobs",
            count: unemployedWorkers,
            message: `${unemployedWorkers} idle worker(s): build farms, shops, or works to create jobs.`
        });
    }
    if (unfilledJobs > 0) {
        warnings.push({
            code: "too-few-workers",
            count: unfilledJobs,
            message: `${unfilledJobs} unfilled job(s): build homes and improve roads to attract workers.`
        });
    }
    if (missingTrained > 0) {
        warnings.push({
            code: "need-trained",
            count: missingTrained,
            message: `${missingTrained} trained post(s) open: build or staff a school.`
        });
    }
    if (missingLearned > 0) {
        warnings.push({
            code: "need-learned",
            count: missingLearned,
            message: `${missingLearned} learned post(s) open: build or staff a college or university.`
        });
    }

    return {
        totalWorkers,
        employedWorkers,
        unemployedWorkers,
        totalJobs,
        filledJobs,
        unfilledJobs,
        missingTrained,
        missingLearned,
        warnings
    };
}

/**
 * Step schooling (hands -> trained) and college/university (trained -> learned),
 * then keep job assignments synchronized.
 */
export function stepTownWork(town, dtSec) {
    if (!town) return null;
    if (!town.workState) initTownWork(town);
    const ws = town.workState;
    const dt = Math.max(0, Number(dtSec) || 0);
    ws.simClockSec = Math.round((ws.simClockSec + dt) * 100) / 100;

    if (dt > 0) {
        let schoolRate = 0;
        let collegeRate = 0;
        for (const asgn of Object.values(ws.assignments)) {
            if (!asgn || asgn.closed || asgn.efficiency <= 0) continue;
            if (asgn.type === "school") {
                schoolRate += asgn.efficiency * 2;
            } else if (asgn.type === "college" || asgn.type === "university") {
                collegeRate += asgn.efficiency * 2;
            }
        }

        if (schoolRate > 0) {
            ws.trainingAccum.trained += (dt / GAME_DAY_SEC) * schoolRate;
            while (ws.trainingAccum.trained >= 1) {
                const candidate = ws.workers.find((w) => w.skill === "hands");
                if (!candidate) {
                    ws.trainingAccum.trained = 0;
                    break;
                }
                candidate.skill = "trained";
                ws.trainingAccum.trained -= 1;
            }
        }

        if (collegeRate > 0) {
            ws.trainingAccum.learned += (dt / GAME_DAY_SEC) * collegeRate;
            while (ws.trainingAccum.learned >= 1) {
                const candidate = ws.workers.find((w) => w.skill === "trained");
                if (!candidate) {
                    ws.trainingAccum.learned = 0;
                    break;
                }
                candidate.skill = "learned";
                ws.trainingAccum.learned -= 1;
            }
        }
    }

    assignTownWork(town);
    return ws;
}

export function stepAllTownWork(match, dtSec) {
    if (!match || !Array.isArray(match.neutralTowns)) return;
    for (const town of match.neutralTowns) {
        if (town) stepTownWork(town, dtSec);
    }
}

export function serializeTownWork(town) {
    if (!town?.workState) return null;
    return JSON.parse(JSON.stringify(town.workState));
}

export function restoreTownWork(town, saved) {
    if (!town) return null;
    town.workState = saved ? JSON.parse(JSON.stringify(saved)) : null;
    return town.workState;
}
