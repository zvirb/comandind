/** @jest-environment node */
/**
 * Unit tests for CM04: campaign catalog, growing-map layout math, starter
 * mission validation, isolated per-campaign saves, unlock sequence, continue,
 * defeat restart from saved start, and replay without locking later missions.
 */

import {
    CAMPAIGNS_1950,
    CAMPAIGN_ORDER,
    buildCampaignLaunchParams,
    buildStarterMissionFile,
    computeGrowingMapLayout,
    getCampaignById,
    getNextCampaignId,
    loadCampaignContinue,
    loadCampaignMissionStart,
    loadCampaignProgress,
    recordCampaignDefeat,
    recordCampaignVictory,
    resetCampaignStore,
    saveCampaignActiveMatch,
    saveCampaignMissionStart,
    validateMissionFile
} from "../index.js";
import { TileMap } from "../../map/TileMap.js";

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); }
    };
}

describe("Campaign catalog and growing-map layout (CM04)", () => {
    test("defines three 4-mission campaigns in canon order UN -> Front -> Geneva", () => {
        expect(CAMPAIGN_ORDER).toEqual(["un", "front", "geneva"]);
        expect(CAMPAIGNS_1950.map((c) => c.title)).toEqual([
            "The Red Ring",
            "Our Ground",
            "The Clean-Up"
        ]);
        expect(CAMPAIGNS_1950.map((c) => c.faction)).toEqual([
            "factionA",
            "factionB",
            "factionC"
        ]);
        for (const c of CAMPAIGNS_1950) {
            expect(c.missions).toHaveLength(4);
            expect(c.missions.map((m) => m.mapSize)).toEqual([128, 256, 512, 1024]);
        }
        expect(getNextCampaignId("un")).toBe("front");
        expect(getNextCampaignId("front")).toBe("geneva");
        expect(getNextCampaignId("geneva")).toBeNull();
    });

    test("computeGrowingMapLayout matches TileMap.grow shift coordinates for all 3 campaigns", () => {
        for (const campaign of CAMPAIGNS_1950) {
            const layout = computeGrowingMapLayout(campaign.id, 4);
            expect(layout.totalSize).toBe(1024);
            expect(layout.sectors).toHaveLength(4);

            // Simulate actual TileMap.grow shifts from 128 -> 256 -> 512 -> 1024.
            const map = new TileMap({ width: 128, height: 128 });
            let originX = 0;
            let originY = 0;
            for (const m of campaign.missions.slice(1)) {
                const shift = map.grow(m.growDirection);
                originX += shift.dx;
                originY += shift.dy;
            }
            const m1 = layout.sectors.find((s) => s.missionNumber === 1);
            expect(m1.x).toBe(originX);
            expect(m1.y).toBe(originY);
            expect(m1.width).toBe(128);
            expect(m1.height).toBe(128);
            expect(m1.rx).toBeCloseTo(originX / 1024, 6);
            expect(m1.ry).toBeCloseTo(originY / 1024, 6);
        }
    });

    test("all 12 starter mission files validate against mission.schema.json", () => {
        for (const campaign of CAMPAIGNS_1950) {
            for (let m = 1; m <= 4; m++) {
                const mission = buildStarterMissionFile(campaign.id, m);
                const result = validateMissionFile(mission);
                expect(result.valid).toBe(true);
                expect(mission.faction).toBe(campaign.faction);
                expect(mission.map.size).toBe(128 * (2 ** (m - 1)));
                if (m >= 2) {
                    expect(mission.grow?.direction).toBe(getCampaignById(campaign.id).missions[m - 1].growDirection);
                } else {
                    expect(mission.grow).toBeUndefined();
                }
            }
        }
    });

    test("a match accepts the mission that the campaign screen hands it, at every difficulty", () => {
        for (const campaignId of CAMPAIGN_ORDER) {
            for (const missionNumber of [1, 2, 3, 4]) {
                for (const difficulty of ["easy", "normal", "hard", "brutal"]) {
                    const { mission, campaign } = buildCampaignLaunchParams({ campaignId, missionNumber, difficulty });
                    expect(campaign.difficulty).toBe(difficulty);
                    expect(validateMissionFile(mission).errors).toEqual([]);
                }
            }
        }
    });
});

describe("Campaign store isolation, saving, continuing, and unlocks (CM04)", () => {
    test("starts with only UN Mission 1 unlocked and handles corrupted storage safely", async () => {
        const storage = createMemoryStorage();
        const fallbackMap = new Map();
        storage.setItem("cit.campaign.progress.v1", "{bad json");

        const progress = loadCampaignProgress({ storage });
        expect(progress.campaigns.un.unlocked).toBe(true);
        expect(progress.campaigns.un.unlockedMission).toBe(1);
        expect(progress.campaigns.front.unlocked).toBe(false);
        expect(progress.campaigns.geneva.unlocked).toBe(false);

        await expect(loadCampaignMissionStart({ campaignId: "front", missionNumber: 1 }, { storage, idb: null, fallbackMap }))
            .rejects.toThrow(/locked/i);
        await expect(loadCampaignMissionStart({ campaignId: "un", missionNumber: 2 }, { storage, idb: null, fallbackMap }))
            .rejects.toThrow(/locked/i);
    });

    test("victory progresses missions with carry-over and unlocks UN -> Front -> Geneva", async () => {
        const storage = createMemoryStorage();
        const fallbackMap = new Map();
        const opts = { storage, idb: null, fallbackMap };

        await saveCampaignMissionStart({
            campaignId: "un",
            missionNumber: 1,
            savedMatch: JSON.stringify({ id: "un-m1-start" }),
            mapSize: 128
        }, opts);

        await recordCampaignVictory({
            campaignId: "un",
            missionNumber: 1,
            carryOver: "{\"version\":1,\"marker\":\"un-m1-base\"}"
        }, opts);

        let progress = loadCampaignProgress(opts);
        expect(progress.campaigns.un.completedMissions).toEqual([1]);
        expect(progress.campaigns.un.unlockedMission).toBe(2);
        expect(progress.campaigns.un.currentMission).toBe(2);
        expect(progress.campaigns.front.unlocked).toBe(false);

        // Next mission launches with carry-over from Mission 1.
        const m2Launch = await loadCampaignContinue({ campaignId: "un" }, opts);
        expect(m2Launch.campaign.missionNumber).toBe(2);
        expect(m2Launch.campaign.mode).toBe("carry-start");
        expect(m2Launch.carryOver).toContain("un-m1-base");

        // Winning Missions 2..4 completes UN and unlocks Front.
        await recordCampaignVictory({ campaignId: "un", missionNumber: 2 }, opts);
        await recordCampaignVictory({ campaignId: "un", missionNumber: 3 }, opts);
        await recordCampaignVictory({ campaignId: "un", missionNumber: 4 }, opts);
        progress = loadCampaignProgress(opts);
        expect(progress.campaigns.un.completed).toBe(true);
        expect(progress.campaigns.front.unlocked).toBe(true);
        expect(progress.campaigns.front.unlockedMission).toBe(1);
        expect(progress.campaigns.geneva.unlocked).toBe(false);

        // Completing Front unlocks Geneva.
        for (let m = 1; m <= 4; m++) {
            await recordCampaignVictory({ campaignId: "front", missionNumber: m }, opts);
        }
        progress = loadCampaignProgress(opts);
        expect(progress.campaigns.front.completed).toBe(true);
        expect(progress.campaigns.geneva.unlocked).toBe(true);
        expect(progress.campaigns.geneva.unlockedMission).toBe(1);
    });

    test("isolates saves per campaign, continues mid-mission, restarts from saved start on defeat, and replays without relocking", async () => {
        const storage = createMemoryStorage();
        const fallbackMap = new Map();
        const opts = { storage, idb: null, fallbackMap };

        // Unlock Front and advance UN to Mission 3 with its own active save.
        await saveCampaignMissionStart({
            campaignId: "un",
            missionNumber: 1,
            savedMatch: "{\"slot\":\"un-m1-start\"}",
            mapSize: 128
        }, opts);
        for (let m = 1; m <= 4; m++) {
            await recordCampaignVictory({ campaignId: "un", missionNumber: m }, opts);
        }
        await saveCampaignActiveMatch({
            campaignId: "un",
            missionNumber: 3,
            payload: "{\"slot\":\"un-m3-mid\"}",
            playTimeMs: 90000
        }, opts);

        // Save Front Mission 1 start and mid-mission save independently.
        await saveCampaignMissionStart({
            campaignId: "front",
            missionNumber: 1,
            savedMatch: "{\"slot\":\"front-m1-start\"}",
            mapSize: 128
        }, opts);
        await saveCampaignActiveMatch({
            campaignId: "front",
            missionNumber: 1,
            payload: "{\"slot\":\"front-m1-mid\"}",
            playTimeMs: 45000
        }, opts);

        // Both active saves coexist independently.
        const unCont = await loadCampaignContinue({ campaignId: "un" }, opts);
        const frontCont = await loadCampaignContinue({ campaignId: "front" }, opts);
        expect(unCont.savedMatch).toBe("{\"slot\":\"un-m3-mid\"}");
        expect(unCont.campaign.mode).toBe("continue");
        expect(frontCont.savedMatch).toBe("{\"slot\":\"front-m1-mid\"}");
        expect(frontCont.campaign.mode).toBe("continue");

        // Losing Front Mission 1 drops only Front's active save and leaves saved start + UN intact.
        await recordCampaignDefeat({ campaignId: "front", missionNumber: 1 }, opts);
        const frontRestart = await loadCampaignContinue({ campaignId: "front" }, opts);
        expect(frontRestart.savedMatch).toBe("{\"slot\":\"front-m1-start\"}");
        expect(frontRestart.campaign.mode).toBe("saved-start");
        expect((await loadCampaignContinue({ campaignId: "un" }, opts)).savedMatch).toBe("{\"slot\":\"un-m3-mid\"}");

        // Replaying UN Mission 1 returns its saved start without locking Missions 2..4.
        const replay = await loadCampaignMissionStart({ campaignId: "un", missionNumber: 1 }, opts);
        expect(replay.savedMatch).toBe("{\"slot\":\"un-m1-start\"}");
        expect(replay.campaign.mode).toBe("saved-start");
        const progress = loadCampaignProgress(opts);
        expect(progress.campaigns.un.unlockedMission).toBe(4);
        expect(progress.campaigns.un.completed).toBe(true);

        await resetCampaignStore(opts);
        expect(loadCampaignProgress(opts).campaigns.front.unlocked).toBe(false);
    });
});
