/**
 * Canon 1950s First Cherenkovite War campaign catalog, growing-map sector
 * layout, and starter mission file builder (CM04).
 *
 * Pure deterministic module: no DOM, PIXI, wall-clock timers, or Math.random().
 */

import { GROW_DIRECTIONS } from "../map/TileMap.js";
import { CAMPAIGN_MISSION_SIZES, FIRST_CAMPAIGN_MAP_SIZE } from "../map/growMap.js";

export const CAMPAIGN_ORDER = Object.freeze(["un", "front", "geneva"]);

export const CAMPAIGNS_1950 = Object.freeze([
    Object.freeze({
        id: "un",
        order: 1,
        title: "The Red Ring",
        faction: "factionA",
        sideLabel: "UN Containment Command",
        shortSide: "UN Command",
        years: "1950–1956",
        theme: "Protection slowly turns into panic.",
        unlockRequirement: null,
        missions: Object.freeze([
            Object.freeze({
                id: "un-1",
                missionNumber: 1,
                title: "Marsa Zarqa Perimeter",
                date: "11 May 1950",
                location: "Cyrenaica Sector Four",
                biome: "desert",
                seed: 195001,
                mapSize: CAMPAIGN_MISSION_SIZES[0],
                growDirection: null,
                speaker: "Col. Arthur Hollis",
                introduces: Object.freeze(["builder", "pillbox"]),
                summary: "Seal the limestone crater road with concrete blast walls, escort Marsa Zarqa's families to the relief camp, and hold the perimeter."
            }),
            Object.freeze({
                id: "un-2",
                missionNumber: 2,
                title: "The Concrete Belt",
                date: "4 Sep 1950 – 17 Apr 1951",
                location: "Sector Four Haul Road",
                biome: "desert",
                seed: 195002,
                mapSize: CAMPAIGN_MISSION_SIZES[1],
                growDirection: "southwest",
                speaker: "Col. Arthur Hollis",
                introduces: Object.freeze(["harvester", "radar"]),
                summary: "Patch rain-cracked southern walls, guard harvester convoys along the southwest wadis, and escort Geneva's sealed clean-up furnaces."
            }),
            Object.freeze({
                id: "un-3",
                missionNumber: 3,
                title: "Broken Flag",
                date: "17 March 1952",
                location: "Cyrenaica Crater Rim",
                biome: "desert",
                seed: 195003,
                mapSize: CAMPAIGN_MISSION_SIZES[2],
                growDirection: "east",
                speaker: "Col. Arthur Hollis",
                introduces: Object.freeze(["main-tank", "repair"]),
                summary: "The Cairo photographs are out. Push east toward the fortified crater shelves and bring your battered column safely back behind Sector Four."
            }),
            Object.freeze({
                id: "un-4",
                missionNumber: 4,
                title: "Hour Four",
                date: "6–7 May 1956 · 04:01",
                location: "Coastal Strait & Station One",
                biome: "desert",
                seed: 195004,
                mapSize: CAMPAIGN_MISSION_SIZES[3],
                growDirection: "north",
                speaker: "Col. Arthur Hollis",
                introduces: Object.freeze(["power-adv", "artillery"]),
                summary: "Advance north toward Station One, bring the stratospheric railway guns into firing position, and hold until the dome opens at 04:01."
            })
        ])
    }),
    Object.freeze({
        id: "front",
        order: 2,
        title: "Our Ground",
        faction: "factionB",
        sideLabel: "Non-Aligned Liberation Front",
        shortSide: "Liberation Front",
        years: "1950–1956",
        theme: "Improvisation turns into defiance, and then tragedy.",
        unlockRequirement: "un",
        missions: Object.freeze([
            Object.freeze({
                id: "front-1",
                missionNumber: 1,
                title: "Outside the Gate",
                date: "11 May 1950",
                location: "South Wall of Marsa Zarqa",
                biome: "desert",
                seed: 195101,
                mapSize: CAMPAIGN_MISSION_SIZES[0],
                growDirection: null,
                speaker: "Khalid Darwish",
                introduces: Object.freeze(["rifle", "scout"]),
                summary: "Start outside the closed harbour gate, gather displaced families at the oasis camp, and raise the Council Tent."
            }),
            Object.freeze({
                id: "front-2",
                missionNumber: 2,
                title: "Dust and Smoke",
                date: "4 Sep 1950 – 23 Sep 1951",
                location: "Western Desert Haul Road",
                biome: "desert",
                seed: 195102,
                mapSize: CAMPAIGN_MISSION_SIZES[1],
                growDirection: "northeast",
                speaker: "Khalid Darwish",
                introduces: Object.freeze(["light-tank", "radar"]),
                summary: "Raid escorted Cherenkovite convoys under oil-smoke cover across the northeast wadis before ivory-turreted tanks close the road."
            }),
            Object.freeze({
                id: "front-3",
                missionNumber: 3,
                title: "Long Lens",
                date: "14 Jan – 3 Mar 1952",
                location: "Clean-Up Quay & Cairo Road",
                biome: "desert",
                seed: 195103,
                mapSize: CAMPAIGN_MISSION_SIZES[2],
                growDirection: "northwest",
                speaker: "Tariq el-Masri",
                introduces: Object.freeze(["scout", "engineer"]),
                summary: "Track night haulage trucks by compass swing, photograph cold furnaces and full crates at the quay, and carry the film roll out toward Cairo."
            }),
            Object.freeze({
                id: "front-4",
                missionNumber: 4,
                title: "The Alpine Switch",
                date: "6–7 May 1956 · 04:01",
                location: "Valais Alpine Cooling Stations",
                biome: "winter",
                seed: 195104,
                mapSize: CAMPAIGN_MISSION_SIZES[3],
                growDirection: "north",
                speaker: "Council Dispatch",
                introduces: Object.freeze(["rocket", "apc"]),
                summary: "Cross north into the snowbound Valais valley, seize the ring's Alpine cooling stations, and hold the plungers until 04:01."
            })
        ])
    }),
    Object.freeze({
        id: "geneva",
        order: 3,
        title: "The Clean-Up",
        faction: "factionC",
        sideLabel: "Geneva Energetics Commission",
        shortSide: "Geneva Commission",
        years: "1949–1956",
        theme: "Careful science turns into an empire.",
        unlockRequirement: "front",
        missions: Object.freeze([
            Object.freeze({
                id: "geneva-1",
                missionNumber: 1,
                title: "Four Months Left",
                date: "21 December 1949",
                location: "Alpine Test Valley",
                biome: "winter",
                seed: 195201,
                mapSize: CAMPAIGN_MISSION_SIZES[0],
                growDirection: null,
                speaker: "Dr. Viktor Senn",
                introduces: Object.freeze(["power", "factory"]),
                summary: "Test the first crystal batteries and precision ordnance in a closed Alpine valley while stretching four months of laboratory mineral stock."
            }),
            Object.freeze({
                id: "geneva-2",
                missionNumber: 2,
                title: "Blue Bands",
                date: "17 Apr 1951 – 14 Jan 1952",
                location: "Cyrenaica Clean-Up Gate & Quay",
                biome: "desert",
                seed: 195202,
                mapSize: CAMPAIGN_MISSION_SIZES[1],
                growDirection: "south",
                speaker: "Dr. Viktor Senn",
                introduces: Object.freeze(["power-adv", "harvester"]),
                summary: "Operate sealed clean-up furnaces under pale-blue UN turret bands by day and route full crystal haulage south to the loading quay by night."
            }),
            Object.freeze({
                id: "geneva-3",
                missionNumber: 3,
                title: "Zurich and the Crater",
                date: "17 Mar 1952 – 8 Jun 1954",
                location: "Crater Rim & Levant Corridor",
                biome: "desert",
                seed: 195203,
                mapSize: CAMPAIGN_MISSION_SIZES[2],
                growDirection: "southeast",
                speaker: "Chairman Viktor Senn",
                introduces: Object.freeze(["radar", "main-tank"]),
                summary: "Hold the Cyrenaica crater against both armies after expulsion, deploy the Splinter Missile, and clear fast-growing crystal off your own roads."
            }),
            Object.freeze({
                id: "geneva-4",
                missionNumber: 4,
                title: "Twelve Towers",
                date: "12 Jan – 7 May 1956 · 04:01",
                location: "Valais Power Ring & Station One",
                biome: "temperate",
                seed: 195204,
                mapSize: CAMPAIGN_MISSION_SIZES[3],
                growDirection: "north",
                speaker: "Chairman Viktor Senn",
                introduces: Object.freeze(["power-adv", "repair"]),
                summary: "Link Europe's twelve crystal power towers to Station One, defend the grid on two fronts, and bring the ring to full load at 04:01."
            })
        ])
    })
]);

const CAMPAIGN_BY_ID = new Map(CAMPAIGNS_1950.map((c) => [c.id, c]));

export function getCampaignById(campaignId) {
    return CAMPAIGN_BY_ID.get(campaignId) || null;
}

export function getCampaignMission(campaignId, missionNumber) {
    const campaign = getCampaignById(campaignId);
    if (!campaign) return null;
    const num = Math.trunc(Number(missionNumber));
    return campaign.missions.find((m) => m.missionNumber === num) || null;
}

export function getNextCampaignId(campaignId) {
    const idx = CAMPAIGN_ORDER.indexOf(campaignId);
    if (idx < 0 || idx + 1 >= CAMPAIGN_ORDER.length) return null;
    return CAMPAIGN_ORDER[idx + 1];
}

export function getOpponentFactionForCampaign(campaignId) {
    const campaign = getCampaignById(campaignId);
    if (!campaign) return "factionB";
    return campaign.faction === "factionA" ? "factionB" : "factionA";
}

/**
 * Compute nested sector coordinates matching `TileMap.grow` shifts from Mission 1
 * (`128 x 128`) up to `upToMission` (`1..4`, max `1024 x 1024`).
 */
export function computeGrowingMapLayout(campaignId, upToMission = 4) {
    const campaign = getCampaignById(campaignId);
    if (!campaign) {
        throw new Error(`Unknown campaign: "${campaignId}"`);
    }
    const maxMission = Math.max(1, Math.min(campaign.missions.length, Math.trunc(Number(upToMission) || 4)));
    let totalSize = FIRST_CAMPAIGN_MAP_SIZE;
    let sectors = [];

    for (let i = 0; i < maxMission; i++) {
        const meta = campaign.missions[i];
        if (i === 0) {
            totalSize = FIRST_CAMPAIGN_MAP_SIZE;
            sectors.push({
                missionNumber: meta.missionNumber,
                id: meta.id,
                title: meta.title,
                size: totalSize,
                growDirection: null,
                x: 0,
                y: 0,
                width: totalSize,
                height: totalSize
            });
            continue;
        }
        const dir = meta.growDirection || "east";
        const vec = GROW_DIRECTIONS[dir] || GROW_DIRECTIONS.east;
        const dx = Math.floor((totalSize * (1 - vec[0])) / 2);
        const dy = Math.floor((totalSize * (1 - vec[1])) / 2);
        totalSize *= 2;
        sectors = sectors.map((sec) => ({
            ...sec,
            x: sec.x + dx,
            y: sec.y + dy
        }));
        sectors.push({
            missionNumber: meta.missionNumber,
            id: meta.id,
            title: meta.title,
            size: totalSize,
            growDirection: dir,
            x: 0,
            y: 0,
            width: totalSize,
            height: totalSize
        });
    }

    return {
        campaignId: campaign.id,
        totalSize,
        sectors: sectors.map((sec) => ({
            ...sec,
            rx: sec.x / totalSize,
            ry: sec.y / totalSize,
            rw: sec.width / totalSize,
            rh: sec.height / totalSize
        }))
    };
}

function pickNewSectorAnchor(missionNumber, mapSize, growDirection) {
    if (missionNumber <= 1 || !growDirection) {
        return {
            tx: Math.min(mapSize - 10, Math.round(mapSize * 0.72)),
            ty: Math.min(mapSize - 10, Math.round(mapSize * 0.28))
        };
    }
    const prevSize = Math.floor(mapSize / 2);
    const vec = GROW_DIRECTIONS[growDirection] || GROW_DIRECTIONS.east;
    const tx = vec[0] > 0
        ? Math.floor(prevSize * 1.5)
        : (vec[0] < 0 ? Math.floor(prevSize * 0.5) : prevSize);
    const ty = vec[1] > 0
        ? Math.floor(prevSize * 1.5)
        : (vec[1] < 0 ? Math.floor(prevSize * 0.5) : prevSize);
    return {
        tx: Math.max(8, Math.min(mapSize - 8, tx)),
        ty: Math.max(8, Math.min(mapSize - 8, ty))
    };
}

/**
 * Build a schema-valid starter mission object (`mission.schema.json`, CM03)
 * for any of the 12 1950s campaign missions. Later jobs (CM05-CM07) replace
 * these with full scripted set-pieces.
 */
export function buildStarterMissionFile(campaignId, missionNumber) {
    const campaign = getCampaignById(campaignId);
    const meta = getCampaignMission(campaignId, missionNumber);
    if (!campaign || !meta) {
        throw new Error(`Unknown campaign mission: "${campaignId}" #${missionNumber}`);
    }
    const anchor = pickNewSectorAnchor(meta.missionNumber, meta.mapSize, meta.growDirection);
    const targetTag = `${meta.id}-objective`;
    const mission = {
        id: meta.id,
        campaignId: campaign.id,
        era: "1950",
        faction: campaign.faction,
        missionNumber: meta.missionNumber,
        title: meta.title,
        autosaveOnGoal: true,
        confirmBeforeFinish: true,
        allowSaveAnytime: true,
        introduces: [...meta.introduces],
        briefing: {
            title: meta.title,
            location: meta.location,
            date: meta.date,
            speaker: meta.speaker,
            summary: meta.summary
        },
        map: {
            size: meta.mapSize,
            seed: meta.seed,
            biome: meta.biome
        },
        spawns: [
            {
                kind: "building",
                type: "hq",
                owner: "player2",
                tx: anchor.tx,
                ty: anchor.ty,
                tag: targetTag
            },
            {
                kind: "unit",
                type: "scout",
                owner: "player2",
                tx: Math.max(4, anchor.tx - 4),
                ty: Math.min(meta.mapSize - 4, anchor.ty + 4),
                count: 2,
                tag: `${meta.id}-guard`
            }
        ],
        goals: [
            {
                id: `${meta.id}-primary`,
                type: "destroy",
                title: `Secure ${meta.location}`,
                what: "Destroy the rival forward command post",
                where: `Marked sector in ${meta.location} (${anchor.tx}, ${anchor.ty})`,
                why: meta.summary,
                approaches: [
                    "Direct armoured push along the main approach road",
                    "Flanking raid after clearing the outer scout screen"
                ],
                hint: `Try ${meta.introduces.join(" and ")} around your starting sector first, then scout ${meta.location} before choosing the main road or a flanking raid.`,
                targetTag,
                targetSide: "player2"
            }
        ],
        events: [
            {
                id: `${meta.id}-patrol-wave`,
                trigger: { type: "timer", atSeconds: 180 },
                warningSeconds: 60,
                warningMessage: `Recon reports an enemy patrol moving out from ${meta.location} — sixty seconds until contact.`,
                actions: [
                    {
                        type: "spawn",
                        side: "player2",
                        spawns: [
                            { kind: "unit", type: "rifle", owner: "player2", tx: anchor.tx, ty: anchor.ty, count: 2, tag: `${meta.id}-patrol` }
                        ]
                    },
                    {
                        type: "attack-move",
                        side: "player2",
                        tag: `${meta.id}-patrol`,
                        target: { tx: Math.max(8, Math.floor(meta.mapSize * 0.2)), ty: Math.max(8, Math.floor(meta.mapSize * 0.2)) }
                    }
                ]
            }
        ]
    };
    if (meta.missionNumber >= 2 && meta.growDirection) {
        mission.grow = {
            direction: meta.growDirection,
            seed: meta.seed,
            biome: meta.biome
        };
    }
    return mission;
}
