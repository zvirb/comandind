import { resolveForFaction } from "../../../../src/data/capabilities.js";

// Shared by the GameScene regression and record-gif. Play through the real queues and simulation.
export function playTraining(scene) {
    const { base, playerId: side, services: { camera } } = scene;
    const { x, y } = scene.mapData.startingPositions[0];
    const entities = () => [...scene.world.entities].filter(e => e.active && !e.destroyed);
    const component = (entity, key) => [...entity.components.values()].find(c => key in c);
    const building = e => component(e, "buildingType");
    const find = id => entities().filter(e => building(e)?.buildingType === id && !building(e).constructing);
    function until(condition, label) {
        for (let i = 0; i < 1800; i++) {
            if (condition()) return;
            scene.update(1 / 15);
        }
        throw new Error("Training stalled at " + label + " / " + scene.tutorial.card.textContent);
    }
    function build(roleOrId, dx, dy) {
        const id = resolveForFaction(roleOrId, "buildings", scene.playerFaction, scene.services.gameData.buildings) ?? roleOrId;
        const count = find(id).length;
        if (!base.startBuilding(side, id)) throw new Error("Locked " + id);
        until(() => base.yardOf(side).ready.includes(id), id);
        for (let r = 0; r < 16; r++) {
            for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
                if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
                const tx = x + dx + a, ty = y + dy + b;
                if (!base.evaluate(side, id, tx, ty).valid || !base.placeBuilding(side, id, tx, ty)) continue;
                until(() => find(id).length > count, "place " + id);
                return;
            }
        }
        throw new Error("No site for " + id);
    }
    const train = (roleOrId) => base.startUnit(side, resolveForFaction(roleOrId, "units", scene.playerFaction, scene.services.gameData.units) ?? roleOrId);
    const actions = [
        () => camera.setPosition(camera.x + 80, camera.y),
        () => camera.stepZoom(-1, camera.screenWidth / 2, camera.screenHeight / 2),
        () => {
            const builder = entities().find(e => component(e, "unitType")?.unitType === "builder");
            scene.selectionSystem.selectEntity(builder);
            scene.orderUnpack();
        },
        () => {
            const mine = entities().find(e => component(e, "unitType")?.unitType === "mobile-mine");
            scene.selectionSystem.selectEntity(mine);
            scene.orderMineResource("steel");
        },
        () => build("coal-power-station", 0, -4),
        () => build("ore-works", 5, -4),
        () => {}, // The Works sends its own harvester.
        () => build("factory", 5, 0),
        () => {
            build("substation", -5, 0);
            build("substation", -12, 4);
            const [from, to] = find("substation");
            if (!base.buildLine(side, { kind: "power-line", fromId: from.id, toId: to.id })) throw new Error("Line refused");
        },
        () => build("hut-camp", -5, -4),
        () => train("rifle"),
        () => train("scout"),
        () => scene.openInGameMenu(),
        () => scene.closeInGameMenu()
    ];
    return i => {
        if (actions[i]() === false) throw new Error("Order refused " + i + " " + base.unitOptionsOf(side).map(o => o.id));
        if (i < 12) until(() => scene.tutorial.index > i, i);
        if (i === 13) scene.update(1 / 15);
    };
}
