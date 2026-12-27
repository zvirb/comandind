/** What the radar map shows of the enemy, and when it says that one was spotted. */

import { BuildingComponent, CombatComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { FORGET_SECONDS, PING_SECONDS, RadarContacts, sightOf } from "../RadarContacts.js";

const T = 48;
let world;
let map;
let isOn;
let onSpotted;
let contacts;

beforeEach(() => {
    world = new World();
    map = { width: 64, height: 64, tileSize: T };
    isOn = true;
    onSpotted = jest.fn();
    contacts = new RadarContacts({ world, faction: "factionA", getMap: () => map, isOn: () => isOn, onSpotted });
});

function add(owner, tx, ty) {
    const entity = world.createEntity();
    entity.addComponent(new TransformComponent((tx + 0.5) * T, (ty + 0.5) * T));
    entity.addComponent(owner);
    return entity;
}
const unit = (faction, tx, ty) => add(new UnitComponent("scout", faction), tx, ty);
const move = (entity, tx, ty) => Object.assign(entity.getComponent(TransformComponent), { x: (tx + 0.5) * T, y: (ty + 0.5) * T });
const wait = (seconds) => { for (let t = 0; t < seconds; t += 0.25) contacts.update(0.25); };

test("our own always show, enemies only while one of ours sees them", () => {
    const ours = unit("factionA", 10, 10);
    const near = unit("factionB", 13, 10);
    const far = unit("factionB", 30, 10);
    wait(1);
    expect([ours, near, far].map((entity) => contacts.shows(entity))).toEqual([true, true, false]);
    move(near, 40, 10);
    wait(1);
    expect(contacts.shows(near)).toBe(false);
});

test("a large enemy building shows when its edge is in sight, a buried one never", () => {
    unit("factionA", 10, 10);
    const yard = new BuildingComponent("hq", "factionB");
    yard.footprintWidth = yard.footprintHeight = 5 * T;
    const hq = add(yard, 16, 10); // from tile 14 on
    const cable = new BuildingComponent("pylon", "factionB");
    cable.buried = true;
    const buried = add(cable, 11, 10);
    wait(1);
    expect(contacts.shows(hq)).toBe(true);
    expect(contacts.shows(buried)).toBe(false);
});

test("a unit sees as far as it shoots", () => {
    const gun = unit("factionA", 10, 10);
    expect(sightOf(gun, T)).toBe(4);
    const combat = new CombatComponent();
    combat.range = 8.5 * T;
    gun.addComponent(combat);
    expect(sightOf(gun, T)).toBe(9);
});

test("an enemy that comes into view is reported once, its companions with it, and again after it was gone for a while", () => {
    unit("factionA", 10, 10);
    const enemies = [unit("factionB", 30, 10), unit("factionB", 31, 10)];
    wait(1);
    expect(onSpotted).not.toHaveBeenCalled();
    move(enemies[0], 13, 10);
    wait(0.5);
    move(enemies[1], 13, 11);
    wait(0.5);
    expect(onSpotted).toHaveBeenCalledTimes(1);
    expect(contacts.pings).toEqual([expect.objectContaining({ x: 13.5 * T, y: 10.5 * T })]);
    wait(PING_SECONDS);
    expect(contacts.pings).toEqual([]);

    // Stepping out for a moment is no news
    move(enemies[0], 30, 10);
    wait(2);
    move(enemies[0], 13, 10);
    wait(1);
    expect(onSpotted).toHaveBeenCalledTimes(1);
    enemies.forEach((enemy) => move(enemy, 30, 10));
    wait(FORGET_SECONDS + 1);
    move(enemies[0], 13, 10);
    wait(1);
    expect(onSpotted).toHaveBeenCalledTimes(2);
});

test("two places at once are two pings", () => {
    unit("factionA", 10, 10);
    unit("factionA", 40, 40);
    wait(1);
    unit("factionB", 12, 10);
    unit("factionB", 42, 40);
    wait(1);
    expect(contacts.pings).toHaveLength(2);
});

test("nothing is reported without a radar, at the start of a match, or for neutral things", () => {
    unit("factionA", 10, 10);
    unit("factionB", 12, 10); // in view from the start
    wait(1);
    unit("neutral", 9, 10);
    wait(1);
    isOn = false;
    unit("factionB", 11, 10);
    wait(1);
    isOn = true;
    wait(1);
    expect(onSpotted).not.toHaveBeenCalled();
});

test("sight and pings move along when the map grows", () => {
    const ours = unit("factionA", 10, 10);
    wait(1);
    const enemy = unit("factionB", 12, 10);
    wait(0.5);
    map = { width: 128, height: 128, tileSize: T };
    move(ours, 74, 10);
    move(enemy, 76, 10);
    contacts.shiftPosition({ x: 64 * T, y: 0 });
    wait(0.5);
    expect(contacts.shows(enemy)).toBe(true);
    expect(contacts.pings).toEqual([expect.objectContaining({ x: 76.5 * T })]);
    expect(onSpotted).toHaveBeenCalledTimes(1);
});
