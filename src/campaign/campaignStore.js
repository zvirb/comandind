/**
 * Isolated per-campaign progress and save store (CM04).
 *
 * Each of the three 1950s campaigns (`un`, `front`, `geneva`) keeps its own
 * unlocked missions, active mid-mission save, per-mission saved starts, and
 * inter-mission CM01 carry-over blobs. Progress metadata lives in localStorage;
 * large match and carry-over blobs live in IndexedDB (`cit.campaigns.v1`) with
 * an automatic in-memory fallback for headless Node/JSDOM runs.
 */

import { CAMPAIGN_MISSION_SIZES } from "../map/growMap.js";
import { serializeCampaignCarryOver } from "./carryOver.js";
import { packSave, unpackSave } from "../core/savePack.js";
import {
    CAMPAIGN_ORDER,
    getCampaignById,
    getCampaignMission,
    getNextCampaignId,
    getOpponentFactionForCampaign
} from "./campaignCatalog.js";
import { buildMissionFile } from "./missions/index.js";

import {
    DEFAULT_CAMPAIGN_DIFFICULTY,
    getLowerCampaignDifficulty,
    normalizeCampaignDifficulty,
    resolveMissionForDifficulty
} from "./campaignDifficulty.js";

export const CAMPAIGN_PROGRESS_KEY = "cit.campaign.progress.v1";
export const CAMPAIGN_PROGRESS_VERSION = 1;
export const CAMPAIGN_DB_NAME = "cit.campaigns.v1";
export const CAMPAIGN_STORE_NAME = "blobs";

const memoryBlobs = new Map();

function defaultStorage(storage) {
    if (storage !== undefined) return storage;
    return typeof localStorage !== "undefined" ? localStorage : null;
}

function defaultIdb(idb) {
    if (idb !== undefined) return idb;
    return typeof globalThis.indexedDB !== "undefined" ? globalThis.indexedDB : null;
}

function emptyCampaignEntry(unlocked = false) {
    return {
        unlocked: Boolean(unlocked),
        unlockedMission: unlocked ? 1 : 0,
        currentMission: 1,
        difficulty: DEFAULT_CAMPAIGN_DIFFICULTY,
        completedMissions: [],
        wonDifficultyByMission: {},
        lossCountsByPlace: {},
        completed: false,
        hasActiveSave: false,
        activeMission: null,
        activeSavedAt: null,
        activePlayTimeMs: 0,
        savedStarts: {}
    };
}

export function createInitialCampaignProgress() {
    return {
        version: CAMPAIGN_PROGRESS_VERSION,
        selectedCampaignId: CAMPAIGN_ORDER[0],
        campaigns: {
            un: emptyCampaignEntry(true),
            front: emptyCampaignEntry(false),
            geneva: emptyCampaignEntry(false)
        }
    };
}

function normalizeSavedStarts(rawStarts) {
    if (!rawStarts || typeof rawStarts !== "object") return {};
    const out = {};
    for (const [k, v] of Object.entries(rawStarts)) {
        const num = Math.trunc(Number(k));
        if (!Number.isInteger(num) || num < 1 || num > 4 || !v || typeof v !== "object") continue;
        out[num] = {
            mapSize: Math.max(128, Math.trunc(Number(v.mapSize) || CAMPAIGN_MISSION_SIZES[num - 1])),
            savedAt: Number.isFinite(Number(v.savedAt)) ? Number(v.savedAt) : null,
            difficulty: v.difficulty ? normalizeCampaignDifficulty(v.difficulty) : DEFAULT_CAMPAIGN_DIFFICULTY,
            hasSavedMatch: Boolean(v.hasSavedMatch),
            hasCarryOver: Boolean(v.hasCarryOver)
        };
    }
    return out;
}

function normalizeWonDifficulties(raw) {
    if (!raw || typeof raw !== "object") return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
        const num = Math.trunc(Number(k));
        if (!Number.isInteger(num) || num < 1 || num > 4) continue;
        out[num] = normalizeCampaignDifficulty(v);
    }
    return out;
}

function normalizeLossCounts(raw) {
    if (!raw || typeof raw !== "object") return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
        if (typeof k !== "string" || !k.trim()) continue;
        const count = Math.trunc(Number(v));
        if (Number.isFinite(count) && count > 0) out[k] = count;
    }
    return out;
}

function normalizeProgress(raw) {
    const base = createInitialCampaignProgress();
    if (!raw || typeof raw !== "object") return base;

    const srcCampaigns = raw.campaigns && typeof raw.campaigns === "object" ? raw.campaigns : {};
    for (const id of CAMPAIGN_ORDER) {
        const src = srcCampaigns[id];
        if (!src || typeof src !== "object") continue;
        const completedMissions = Array.isArray(src.completedMissions)
            ? [...new Set(src.completedMissions.map((n) => Math.trunc(Number(n))).filter((n) => n >= 1 && n <= 4))].sort((a, b) => a - b)
            : [];
        const completed = Boolean(src.completed) || completedMissions.length === 4;
        const unlocked = id === "un" || Boolean(src.unlocked);
        const highestCompleted = completedMissions.length > 0 ? completedMissions[completedMissions.length - 1] : 0;
        const unlockedMission = unlocked
            ? Math.max(1, Math.min(4, Math.max(Math.trunc(Number(src.unlockedMission) || 1), Math.min(4, highestCompleted + 1))))
            : 0;
        const currentMission = unlocked
            ? Math.max(1, Math.min(unlockedMission, Math.trunc(Number(src.currentMission) || 1)))
            : 1;
        const hasActiveSave = Boolean(unlocked && src.hasActiveSave);
        const activeMissionRaw = Math.trunc(Number(src.activeMission) || currentMission);
        const activeMission = hasActiveSave ? Math.max(1, Math.min(unlockedMission, activeMissionRaw)) : null;

        base.campaigns[id] = {
            unlocked,
            unlockedMission,
            currentMission,
            difficulty: normalizeCampaignDifficulty(src.difficulty),
            completedMissions,
            wonDifficultyByMission: normalizeWonDifficulties(src.wonDifficultyByMission),
            lossCountsByPlace: normalizeLossCounts(src.lossCountsByPlace),
            completed,
            hasActiveSave,
            activeMission,
            activeSavedAt: hasActiveSave && Number.isFinite(Number(src.activeSavedAt)) ? Number(src.activeSavedAt) : null,
            activePlayTimeMs: hasActiveSave ? Math.max(0, Math.round(Number(src.activePlayTimeMs) || 0)) : 0,
            savedStarts: normalizeSavedStarts(src.savedStarts)
        };
    }

    // Enforce monotonic unlock invariants across UN -> Front -> Geneva.
    base.campaigns.un.unlocked = true;
    base.campaigns.un.unlockedMission = Math.max(1, base.campaigns.un.unlockedMission);
    if (base.campaigns.un.completed) {
        base.campaigns.front.unlocked = true;
        base.campaigns.front.unlockedMission = Math.max(1, base.campaigns.front.unlockedMission);
    }
    if (base.campaigns.front.completed) {
        base.campaigns.geneva.unlocked = true;
        base.campaigns.geneva.unlockedMission = Math.max(1, base.campaigns.geneva.unlockedMission);
    }

    const selected = CAMPAIGN_ORDER.includes(raw.selectedCampaignId) ? raw.selectedCampaignId : CAMPAIGN_ORDER[0];
    base.selectedCampaignId = base.campaigns[selected]?.unlocked ? selected : CAMPAIGN_ORDER[0];
    return base;
}

export function loadCampaignProgress({ storage } = {}) {
    const store = defaultStorage(storage);
    if (!store || typeof store.getItem !== "function") {
        return createInitialCampaignProgress();
    }
    try {
        const raw = store.getItem(CAMPAIGN_PROGRESS_KEY);
        if (!raw) return createInitialCampaignProgress();
        return normalizeProgress(JSON.parse(raw));
    } catch {
        return createInitialCampaignProgress();
    }
}

export function saveCampaignProgress(progress, { storage } = {}) {
    const normalized = normalizeProgress(progress);
    const store = defaultStorage(storage);
    if (store && typeof store.setItem === "function") {
        try {
            store.setItem(CAMPAIGN_PROGRESS_KEY, JSON.stringify(normalized));
        } catch {
            // Keep normalized object returned even if storage is restricted.
        }
    }
    return normalized;
}

function openCampaignDatabase(idb) {
    return new Promise((resolve, reject) => {
        if (!idb || typeof idb.open !== "function") {
            reject(new Error("IndexedDB unavailable"));
            return;
        }
        let req;
        try {
            req = idb.open(CAMPAIGN_DB_NAME, 1);
        } catch (error) {
            reject(error);
            return;
        }
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains(CAMPAIGN_STORE_NAME)) {
                db.createObjectStore(CAMPAIGN_STORE_NAME, { keyPath: "key" });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error("Could not open campaign database"));
    });
}

/** What a blob holds of a whole match, stored packed (E11). Blobs from before that hold plain text. */
const PACKED_FIELDS = ["savedMatch", "payload"];

async function withMatches(value, change) {
    const out = { ...value };
    for (const field of PACKED_FIELDS) if (out[field]) out[field] = await change(out[field]);
    return out;
}

export async function putCampaignBlob(key, value, { idb, fallbackMap = memoryBlobs } = {}) {
    const dbApi = defaultIdb(idb);
    if (!dbApi || typeof dbApi.open !== "function") {
        fallbackMap.set(key, value);
        return true;
    }
    try {
        const packed = await withMatches(value, packSave);
        const db = await openCampaignDatabase(dbApi);
        try {
            await new Promise((resolve, reject) => {
                const tx = db.transaction(CAMPAIGN_STORE_NAME, "readwrite");
                const store = tx.objectStore(CAMPAIGN_STORE_NAME);
                const req = store.put({ key, value: packed });
                req.onerror = () => reject(req.error || new Error("Campaign blob write failed"));
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error("Campaign transaction failed"));
                tx.onabort = () => reject(tx.error || new Error("Campaign transaction aborted"));
            });
            return true;
        } finally {
            db.close?.();
        }
    } catch {
        fallbackMap.set(key, value);
        return true;
    }
}

export async function getCampaignBlob(key, { idb, fallbackMap = memoryBlobs } = {}) {
    const dbApi = defaultIdb(idb);
    if (!dbApi || typeof dbApi.open !== "function") {
        return fallbackMap.has(key) ? fallbackMap.get(key) : null;
    }
    try {
        const db = await openCampaignDatabase(dbApi);
        try {
            const result = await new Promise((resolve, reject) => {
                const tx = db.transaction(CAMPAIGN_STORE_NAME, "readonly");
                const store = tx.objectStore(CAMPAIGN_STORE_NAME);
                const req = store.get(key);
                req.onsuccess = () => resolve(req.result ? req.result.value : null);
                req.onerror = () => reject(req.error || new Error("Campaign blob read failed"));
            });
            if (result) return await withMatches(result, unpackSave);
            return fallbackMap.has(key) ? fallbackMap.get(key) : null;
        } finally {
            db.close?.();
        }
    } catch {
        return fallbackMap.has(key) ? fallbackMap.get(key) : null;
    }
}

export async function deleteCampaignBlob(key, { idb, fallbackMap = memoryBlobs } = {}) {
    fallbackMap.delete(key);
    const dbApi = defaultIdb(idb);
    if (!dbApi || typeof dbApi.open !== "function") return true;
    try {
        const db = await openCampaignDatabase(dbApi);
        try {
            await new Promise((resolve, reject) => {
                const tx = db.transaction(CAMPAIGN_STORE_NAME, "readwrite");
                const store = tx.objectStore(CAMPAIGN_STORE_NAME);
                const req = store.delete(key);
                req.onerror = () => reject(req.error || new Error("Campaign blob delete failed"));
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error || new Error("Campaign transaction failed"));
            });
        } finally {
            db.close?.();
        }
    } catch {
        // Ignore cleanup errors when database is unavailable.
    }
    return true;
}

function assertValidCampaign(campaignId) {
    const campaign = getCampaignById(campaignId);
    if (!campaign) throw new Error(`Unknown campaign: "${campaignId}"`);
    return campaign;
}

function assertValidMission(campaignId, missionNumber) {
    const num = Math.trunc(Number(missionNumber));
    const meta = getCampaignMission(campaignId, num);
    if (!meta) throw new Error(`Unknown campaign mission: "${campaignId}" #${missionNumber}`);
    return meta;
}

function serializeCarryOverSafe(carryOver) {
    if (!carryOver) return null;
    if (typeof carryOver === "string") return carryOver;
    try {
        return serializeCampaignCarryOver(carryOver);
    } catch {
        return JSON.stringify(carryOver);
    }
}

function startBlobKey(campaignId, missionNumber) {
    return `start:${campaignId}:${missionNumber}`;
}

function carryBlobKey(campaignId, missionNumber) {
    return `carry:${campaignId}:${missionNumber}`;
}

function activeBlobKey(campaignId) {
    return `active:${campaignId}`;
}

export function setCampaignDifficulty({ campaignId, difficulty = DEFAULT_CAMPAIGN_DIFFICULTY } = {}, opts = {}) {
    assertValidCampaign(campaignId);
    const lvl = normalizeCampaignDifficulty(difficulty);
    const progress = loadCampaignProgress(opts);
    progress.campaigns[campaignId].difficulty = lvl;
    return saveCampaignProgress(progress, opts);
}

function patchSavedMatchDifficulty(savedMatch, level) {
    try {
        const parsed = JSON.parse(savedMatch);
        if (!parsed || typeof parsed !== "object") return savedMatch;
        parsed.meta = parsed.meta || {};
        parsed.meta.params = parsed.meta.params || {};
        if (parsed.meta.params.campaign && typeof parsed.meta.params.campaign === "object") {
            parsed.meta.params.campaign.difficulty = level;
        }
        if (Array.isArray(parsed.meta.params.players)) {
            parsed.meta.params.players = parsed.meta.params.players.map((p) => (
                p && p.isHuman === false && p.type !== "script"
                    ? { ...p, type: level, aiDifficulty: level }
                    : p
            ));
        }
        return JSON.stringify(parsed);
    } catch {
        return savedMatch;
    }
}

/** The sides that a mission names itself. Where the script leads the enemy, no computer player does. */
function playersOf(mission, level) {
    if (!Array.isArray(mission.players)) return null;
    return mission.players.map((player, i) => {
        if (player.isHuman || player.type === "human") return { name: "You", type: "human", isHuman: true, ...player };
        if (player.type === "script") return { name: "Opponent", isHuman: false, startIndex: i, ...player };
        return { name: "Opponent", isHuman: false, startIndex: i, ...player, type: level, aiDifficulty: level };
    });
}

export function buildCampaignLaunchParams({
    campaignId,
    missionNumber,
    savedMatch = null,
    carryOver = null,
    mission = null,
    difficulty = DEFAULT_CAMPAIGN_DIFFICULTY,
    rules = null,
    mode = "fresh-start"
} = {}) {
    const campaign = assertValidCampaign(campaignId);
    const meta = assertValidMission(campaignId, missionNumber);
    const lvl = normalizeCampaignDifficulty(difficulty);
    const missionObj = mission || buildMissionFile(campaign.id, meta.missionNumber);
    const resolvedMission = resolveMissionForDifficulty(missionObj, lvl, { rules, playerSide: "player1" });
    const enemyFaction = getOpponentFactionForCampaign(campaign.id);
    return {
        campaign: {
            campaignId: campaign.id,
            campaignTitle: campaign.title,
            missionNumber: meta.missionNumber,
            missionId: meta.id,
            title: meta.title,
            mapSize: meta.mapSize,
            growDirection: meta.growDirection,
            difficulty: lvl,
            mode
        },
        mission: resolvedMission,
        missionId: meta.id,
        savedMatch: savedMatch || null,
        carryOver: carryOver || null,
        playerFaction: campaign.faction,
        biome: meta.biome,
        seed: meta.seed,
        mapName: `${campaign.title} — ${meta.title}`,
        players: playersOf(resolvedMission, lvl) ?? [
            {
                id: "player1",
                name: "You",
                type: "human",
                isHuman: true,
                faction: campaign.faction,
                team: "1",
                colorIndex: 0,
                startIndex: 0
            },
            {
                id: "player2",
                name: "Opponent",
                type: lvl,
                isHuman: false,
                aiDifficulty: lvl,
                faction: enemyFaction,
                team: "2",
                colorIndex: 1,
                startIndex: 1
            }
        ]
    };
}

export async function saveCampaignMissionStart(
    {
        campaignId,
        missionNumber,
        savedMatch = null,
        carryOver = null,
        mapSize = null,
        difficulty = null,
        isAutoSnapshot = false,
        overwrite = false,
        savedAt = Date.now()
    } = {},
    opts = {}
) {
    assertValidCampaign(campaignId);
    const meta = assertValidMission(campaignId, missionNumber);
    const num = meta.missionNumber;
    const progressBefore = loadCampaignProgress(opts);
    const lvl = normalizeCampaignDifficulty(difficulty || progressBefore.campaigns[campaignId].difficulty);

    const existingStart = await getCampaignBlob(startBlobKey(campaignId, num), opts);
    let hasSavedMatch = Boolean(existingStart?.savedMatch);
    if (savedMatch && (overwrite || !hasSavedMatch)) {
        await putCampaignBlob(startBlobKey(campaignId, num), {
            campaignId,
            missionNumber: num,
            savedMatch,
            mapSize: mapSize || meta.mapSize,
            difficulty: lvl,
            isAutoSnapshot: Boolean(isAutoSnapshot),
            savedAt
        }, opts);
        hasSavedMatch = true;
    }

    const existingCarry = await getCampaignBlob(carryBlobKey(campaignId, num), opts);
    let hasCarryOver = Boolean(existingCarry?.carryOver);
    if (carryOver) {
        const serialized = serializeCarryOverSafe(carryOver);
        if (serialized) {
            await putCampaignBlob(carryBlobKey(campaignId, num), {
                campaignId,
                missionNumber: num,
                carryOver: serialized,
                savedAt
            }, opts);
            hasCarryOver = true;
        }
    }

    const progress = loadCampaignProgress(opts);
    const entry = progress.campaigns[campaignId];
    entry.savedStarts[num] = {
        mapSize: mapSize || entry.savedStarts[num]?.mapSize || meta.mapSize,
        savedAt,
        difficulty: savedMatch && (overwrite || !existingStart?.savedMatch)
            ? lvl
            : (entry.savedStarts[num]?.difficulty || lvl),
        hasSavedMatch,
        hasCarryOver
    };
    return saveCampaignProgress(progress, opts);
}

export async function saveCampaignActiveMatch(
    {
        campaignId,
        missionNumber,
        payload,
        playTimeMs = 0,
        tick = 0,
        mapSize = null,
        difficulty = null,
        savedAt = Date.now()
    } = {},
    opts = {}
) {
    assertValidCampaign(campaignId);
    const meta = assertValidMission(campaignId, missionNumber);
    if (!payload?.length) {
        throw new Error("Could not save campaign match: save data is empty.");
    }
    const num = meta.missionNumber;
    const progressBefore = loadCampaignProgress(opts);
    const lvl = normalizeCampaignDifficulty(difficulty || progressBefore.campaigns[campaignId].difficulty);
    await putCampaignBlob(activeBlobKey(campaignId), {
        campaignId,
        missionNumber: num,
        payload,
        difficulty: lvl,
        playTimeMs: Math.max(0, Math.round(Number(playTimeMs) || 0)),
        tick: Math.max(0, Math.trunc(Number(tick) || 0)),
        mapSize: mapSize || meta.mapSize,
        savedAt
    }, opts);

    const progress = loadCampaignProgress(opts);
    const entry = progress.campaigns[campaignId];
    entry.hasActiveSave = true;
    entry.activeMission = num;
    entry.activeSavedAt = savedAt;
    entry.activePlayTimeMs = Math.max(0, Math.round(Number(playTimeMs) || 0));
    entry.currentMission = num;
    entry.difficulty = lvl;
    progress.selectedCampaignId = campaignId;
    return saveCampaignProgress(progress, opts);
}

export async function loadCampaignMissionStart(
    { campaignId, missionNumber, difficulty = null, rules = null } = {},
    opts = {}
) {
    const campaign = assertValidCampaign(campaignId);
    const meta = assertValidMission(campaignId, missionNumber);
    const num = meta.missionNumber;

    const progress = loadCampaignProgress(opts);
    const entry = progress.campaigns[campaignId];
    if (!entry?.unlocked) {
        throw new Error(`Campaign "${campaign.title}" is locked.`);
    }
    if (num < 1 || num > entry.unlockedMission) {
        throw new Error(`Mission ${num} of "${campaign.title}" is locked.`);
    }

    if (difficulty) {
        entry.difficulty = normalizeCampaignDifficulty(difficulty);
    }
    const lvl = normalizeCampaignDifficulty(entry.difficulty);
    progress.selectedCampaignId = campaignId;
    saveCampaignProgress(progress, opts);

    const startBlob = await getCampaignBlob(startBlobKey(campaignId, num), opts);
    const carryBlob = await getCampaignBlob(carryBlobKey(campaignId, num), opts);
    if (startBlob?.savedMatch) {
        if (!startBlob.difficulty || startBlob.difficulty === lvl) {
            return buildCampaignLaunchParams({
                campaignId,
                missionNumber: num,
                savedMatch: startBlob.savedMatch,
                difficulty: lvl,
                rules,
                mode: "saved-start"
            });
        }
        // Difficulty changed since the start snapshot was taken: rebuild from carry-over or fresh start when possible.
        if (carryBlob?.carryOver) {
            await deleteCampaignBlob(startBlobKey(campaignId, num), opts);
            return buildCampaignLaunchParams({
                campaignId,
                missionNumber: num,
                carryOver: carryBlob.carryOver,
                difficulty: lvl,
                rules,
                mode: "carry-start"
            });
        }
        if (num === 1 && startBlob.isAutoSnapshot) {
            await deleteCampaignBlob(startBlobKey(campaignId, num), opts);
            return buildCampaignLaunchParams({
                campaignId,
                missionNumber: num,
                difficulty: lvl,
                rules,
                mode: "fresh-start"
            });
        }
        return buildCampaignLaunchParams({
            campaignId,
            missionNumber: num,
            savedMatch: patchSavedMatchDifficulty(startBlob.savedMatch, lvl),
            difficulty: lvl,
            rules,
            mode: "saved-start"
        });
    }

    if (carryBlob?.carryOver) {
        return buildCampaignLaunchParams({
            campaignId,
            missionNumber: num,
            carryOver: carryBlob.carryOver,
            difficulty: lvl,
            rules,
            mode: "carry-start"
        });
    }

    return buildCampaignLaunchParams({
        campaignId,
        missionNumber: num,
        difficulty: lvl,
        rules,
        mode: "fresh-start"
    });
}

export async function loadCampaignContinue({ campaignId, difficulty = null, rules = null } = {}, opts = {}) {
    const campaign = assertValidCampaign(campaignId);
    const progress = loadCampaignProgress(opts);
    const entry = progress.campaigns[campaignId];
    if (!entry?.unlocked) {
        throw new Error(`Campaign "${campaign.title}" is locked.`);
    }

    if (entry.hasActiveSave) {
        const active = await getCampaignBlob(activeBlobKey(campaignId), opts);
        if (active?.payload) {
            progress.selectedCampaignId = campaignId;
            saveCampaignProgress(progress, opts);
            return buildCampaignLaunchParams({
                campaignId,
                missionNumber: active.missionNumber || entry.activeMission || entry.currentMission || 1,
                savedMatch: active.payload,
                difficulty: normalizeCampaignDifficulty(active.difficulty || entry.difficulty),
                rules,
                mode: "continue"
            });
        }
    }

    return loadCampaignMissionStart({
        campaignId,
        missionNumber: entry.currentMission || 1,
        difficulty: difficulty || entry.difficulty,
        rules
    }, opts);
}

export async function recordCampaignVictory(
    { campaignId, missionNumber, carryOver = null, difficulty = null, savedAt = Date.now() } = {},
    opts = {}
) {
    assertValidCampaign(campaignId);
    const meta = assertValidMission(campaignId, missionNumber);
    const num = meta.missionNumber;

    await deleteCampaignBlob(activeBlobKey(campaignId), opts);

    const progress = loadCampaignProgress(opts);
    const entry = progress.campaigns[campaignId];
    const wonLvl = normalizeCampaignDifficulty(difficulty || entry.difficulty);
    if (!entry.completedMissions.includes(num)) {
        entry.completedMissions = [...entry.completedMissions, num].sort((a, b) => a - b);
    }
    entry.wonDifficultyByMission = {
        ...(entry.wonDifficultyByMission || {}),
        [num]: wonLvl
    };
    const cleanedLosses = {};
    for (const [k, v] of Object.entries(entry.lossCountsByPlace || {})) {
        if (!k.startsWith(`${num}:`)) cleanedLosses[k] = v;
    }
    entry.lossCountsByPlace = cleanedLosses;
    entry.hasActiveSave = false;
    entry.activeMission = null;
    entry.activeSavedAt = null;
    entry.activePlayTimeMs = 0;

    if (num < 4) {
        const nextNum = num + 1;
        entry.unlockedMission = Math.max(entry.unlockedMission, nextNum);
        entry.currentMission = nextNum;
        // Winning refreshes the next mission's starting carry-over from the latest base.
        await deleteCampaignBlob(startBlobKey(campaignId, nextNum), opts);
        const serialized = serializeCarryOverSafe(carryOver);
        if (serialized) {
            await putCampaignBlob(carryBlobKey(campaignId, nextNum), {
                campaignId,
                missionNumber: nextNum,
                carryOver: serialized,
                savedAt
            }, opts);
        }
        entry.savedStarts[nextNum] = {
            mapSize: CAMPAIGN_MISSION_SIZES[nextNum - 1],
            savedAt,
            difficulty: entry.difficulty,
            hasSavedMatch: false,
            hasCarryOver: Boolean(serialized)
        };
    } else {
        entry.completed = true;
        entry.currentMission = 4;
        const nextCampaignId = getNextCampaignId(campaignId);
        if (nextCampaignId && progress.campaigns[nextCampaignId]) {
            const next = progress.campaigns[nextCampaignId];
            next.unlocked = true;
            next.unlockedMission = Math.max(1, next.unlockedMission);
            next.currentMission = next.currentMission || 1;
        }
    }

    return saveCampaignProgress(progress, opts);
}

export async function recordCampaignDefeat({ campaignId, missionNumber, placeKey = null } = {}, opts = {}) {
    assertValidCampaign(campaignId);
    const meta = assertValidMission(campaignId, missionNumber);
    const num = meta.missionNumber;
    const key = `${num}:${placeKey || "mission"}`;

    // Clear the lost mid-mission save, leaving the mission's saved start intact.
    await deleteCampaignBlob(activeBlobKey(campaignId), opts);

    const progress = loadCampaignProgress(opts);
    const entry = progress.campaigns[campaignId];
    entry.hasActiveSave = false;
    entry.activeMission = null;
    entry.activeSavedAt = null;
    entry.activePlayTimeMs = 0;
    entry.currentMission = num;
    entry.lossCountsByPlace = {
        ...(entry.lossCountsByPlace || {}),
        [key]: (Number(entry.lossCountsByPlace?.[key]) || 0) + 1
    };
    return saveCampaignProgress(progress, opts);
}

/**
 * Compute repeat-loss aid (CM14): after 2 losses at the same mission/goal,
 * return the tactical hint and the next lower campaign difficulty level.
 */
export function getCampaignDefeatAid(progress, { campaignId, missionNumber, placeKey = null, mission = null } = {}) {
    const num = Math.trunc(Number(missionNumber));
    const entry = progress?.campaigns?.[campaignId];
    const key = `${num}:${placeKey || "mission"}`;
    const lossesAtPlace = Number(entry?.lossCountsByPlace?.[key]) || 0;
    const goal = mission?.goals?.find((g) => g.id === placeKey)
        || mission?.goals?.find((g) => !g.optional)
        || null;
    const hint = goal?.hint
        || mission?.hint
        || (goal?.approaches?.[0] ? `Try another approach: ${goal.approaches[0]}.` : null);
    const currentDifficulty = normalizeCampaignDifficulty(entry?.difficulty);
    const lowerDifficulty = getLowerCampaignDifficulty(currentDifficulty);
    return {
        placeKey: key,
        lossesAtPlace,
        showAid: lossesAtPlace >= 2 && Boolean(hint || lowerDifficulty),
        hint,
        currentDifficulty,
        lowerDifficulty
    };
}

export async function resetCampaignStore(opts = {}) {
    const store = defaultStorage(opts.storage);
    if (store && typeof store.removeItem === "function") {
        try {
            store.removeItem(CAMPAIGN_PROGRESS_KEY);
        } catch {
            // Ignore restricted storage.
        }
    }
    for (const id of CAMPAIGN_ORDER) {
        await deleteCampaignBlob(activeBlobKey(id), opts);
        for (let m = 1; m <= 4; m++) {
            await deleteCampaignBlob(startBlobKey(id, m), opts);
            await deleteCampaignBlob(carryBlobKey(id, m), opts);
        }
    }
    return createInitialCampaignProgress();
}
