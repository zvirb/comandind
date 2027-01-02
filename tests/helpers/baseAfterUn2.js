/** The base that somebody brings along from UN 2, without playing it: the one of UN 1, its wall mended, with a tank works. */

import { serializeCampaignCarryOver } from "../../src/campaign/carryOver.js";
import { spawnMissionEntities } from "../../src/campaign/missionRuntime.js";
import { baseAfterUn1 } from "./baseAfterUn1.js";
import { MissionPlayer } from "./missionPlayer.js";

export async function baseAfterUn2() {
    const player = await MissionPlayer.start({ campaignId: "un", missionNumber: 2, difficulty: "easy", carryOver: await baseAfterUn1() });
    try {
        const { scene } = player;
        for (const unit of player.units()) scene.world.removeEntity(unit);
        const building = (type, tx, ty) => ({ kind: "building", type, tx, ty });
        const holes = [58, 59, 65, 66, 67, 68].filter((ty) => scene.tileMap.getBuildingAt(190, ty) === 0);
        spawnMissionEntities([
            ...holes.map((ty) => building("blast-wall", 190, ty)),
            building("pillbox", 188, 67),
            building("ore-works", 163, 50),
            building("tank-works", 167, 64),
            { kind: "unit", type: "containment-rifleman", tx: 182, ty: 64, count: 4, rank: 1 },
            { kind: "unit", type: "line-tank", tx: 178, ty: 70, count: 1, rank: 1 }
        ], {
            world: scene.world,
            tileMap: scene.tileMap,
            entityFactory: scene.entityFactory,
            defaultOwner: scene.playerId,
            playerSide: scene.playerId,
            rules: scene.services.gameData.rules
        });
        player.run(3);
        return serializeCampaignCarryOver(scene.captureCarryOver());
    } finally {
        player.leave();
    }
}
