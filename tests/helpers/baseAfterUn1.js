/**
 * The base that somebody brings along from UN 1, without playing it: the wall across
 * the gap, two pillboxes, a command post, a power station and a hut camp.
 */

import { serializeCampaignCarryOver } from "../../src/campaign/carryOver.js";
import { spawnMissionEntities } from "../../src/campaign/missionRuntime.js";
import { MissionPlayer } from "./missionPlayer.js";

export async function baseAfterUn1() {
    const player = await MissionPlayer.start({ campaignId: "un", missionNumber: 1, difficulty: "easy" });
    try {
        const { scene } = player;
        for (const unit of player.units()) scene.world.removeEntity(unit);
        const building = (type, tx, ty) => ({ kind: "building", type, tx, ty });
        spawnMissionEntities([
            building("command-post", 41, 56),
            building("coal-power-station", 47, 57),
            building("hut-camp", 47, 60),
            ...[60, 61, 62, 63, 64, 65, 66].map((ty) => building("blast-wall", 62, ty)),
            building("pillbox", 60, 61),
            building("pillbox", 60, 64),
            { kind: "unit", type: "containment-rifleman", tx: 57, ty: 62, count: 4, rank: 1 }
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
