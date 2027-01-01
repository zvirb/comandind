import { World } from "../../ecs/World.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { RubbleComponent } from "../../ecs/combat/BuildingDamageSystem.js";
import { marksFor } from "../../ui/minimapMarks.js";
import { RadarContacts } from "../RadarContacts.js";

const TILE = 48;
const at = (tile) => tile * TILE + TILE / 2;

describe("Other sides' buildings stay as they were last seen (FW03)", () => {
    let world, contacts, scout;

    const building = (type, side, tx, ty) => {
        const entity = world.createEntity();
        entity.addComponent(new TransformComponent(at(tx), at(ty)));
        const component = new BuildingComponent(type, side, 100, side, null, 1);
        Object.assign(component, { footprintWidth: TILE, footprintHeight: TILE, constructing: false, constructionProgress: 1, damageState: "healthy", powered: true });
        entity.addComponent(component);
        return world.refreshEntity(entity);
    };
    const scoutTo = (tx, ty) => {
        Object.assign(scout.getComponent(TransformComponent), { x: at(tx), y: at(ty) });
        contacts.look();
    };
    const marks = () => marksFor(world.entities, (entity) => contacts.shows(entity), null, contacts.memory.outOfSight())
        .filter(({ side }) => side === "player2");

    beforeEach(() => {
        world = new World();
        scout = world.createEntity();
        scout.addComponent(new TransformComponent(at(5), at(5)));
        scout.addComponent(new UnitComponent("scout", "uncc", 1, "player1"));
        world.refreshEntity(scout);
        contacts = new RadarContacts({ world, faction: "player1", getMap: () => ({ width: 60, height: 60, tileSize: TILE }) });
    });

    test("one that nobody has seen shows nowhere, one in sight shows as it is", () => {
        const far = building("barracks", "player2", 50, 50);
        const near = building("refinery", "player2", 6, 5);
        contacts.look();
        expect(contacts.lookOf(far)).toBeNull();
        expect(contacts.lookOf(near)).toBe(near.getComponent(BuildingComponent));
        expect(marks()).toHaveLength(1);
    });

    test("out of sight it keeps its look, whatever happens to it", () => {
        const refinery = building("refinery", "player2", 6, 5);
        contacts.look();
        scoutTo(50, 50);
        Object.assign(refinery.getComponent(BuildingComponent), { damageState: "critical", powered: false });
        contacts.look();
        expect(contacts.lookOf(refinery)).toMatchObject({ damageState: "healthy", powered: true });
        expect(marks()).toHaveLength(1);
        scoutTo(5, 5);
        expect(contacts.lookOf(refinery).damageState).toBe("critical");
    });

    test("one that fell unseen stays until somebody looks, and its rubble doesn't show before", () => {
        const refinery = building("refinery", "player2", 6, 5);
        contacts.look();
        scoutTo(50, 50);
        world.removeEntity(refinery);
        world.cleanupEntities();
        const heap = world.createEntity();
        heap.addComponent(new TransformComponent(at(6), at(5)));
        const rubble = new RubbleComponent({ footprintWidth: TILE, footprintHeight: TILE });
        heap.addComponent(Object.assign(rubble, { footprintWidth: TILE, footprintHeight: TILE }));
        world.refreshEntity(heap);
        contacts.look();
        expect(contacts.memory.gone(world).map(({ type }) => type)).toEqual(["refinery"]);
        expect(contacts.memory.showsRubble(heap, rubble)).toBe(false);
        expect(marks()).toHaveLength(1);
        scoutTo(5, 5);
        expect(contacts.memory.gone(world)).toEqual([]);
        expect(contacts.memory.showsRubble(heap, rubble)).toBe(true);
        expect(marks()).toHaveLength(0);
        scoutTo(50, 50);
        expect(contacts.memory.showsRubble(heap, rubble)).toBe(true);
    });

    test("one that falls before the player's eyes leaves nothing behind", () => {
        const refinery = building("refinery", "player2", 6, 5);
        contacts.look();
        world.removeEntity(refinery);
        world.cleanupEntities();
        expect(contacts.memory.gone(world)).toEqual([]);
        contacts.look();
        expect(contacts.memory.buildings.size).toBe(0);
    });

    test("one that another side took over unseen still shows its old owner", () => {
        const refinery = building("refinery", "player2", 6, 5);
        contacts.look();
        scoutTo(50, 50);
        refinery.getComponent(BuildingComponent).playerId = "player3";
        contacts.look();
        expect(contacts.lookOf(refinery)).toBeNull();
        expect(contacts.memory.gone(world).map(({ side }) => side)).toEqual(["player2"]);
    });

    test("the player's own buildings are never kept as memories after they fall", () => {
        const own = building("barracks", "player1", 30, 30);
        contacts.look();
        world.removeEntity(own);
        world.cleanupEntities();
        contacts.look();
        expect(contacts.memory.outOfSight()).toEqual([]);
    });

    test("the memory comes back from a save, and moves with a map that grows", () => {
        building("refinery", "player2", 6, 5);
        contacts.look();
        scoutTo(50, 50);
        const saved = JSON.parse(JSON.stringify(contacts.memory));
        contacts.memory.restore();
        expect(marks()).toHaveLength(0);
        contacts.memory.restore(saved);
        contacts.memory.shiftPosition({ x: 480, y: 0 });
        expect(marks()).toEqual([expect.objectContaining({ kind: "building", x: at(6) + 480, y: at(5), side: "player2" })]);
    });
});
