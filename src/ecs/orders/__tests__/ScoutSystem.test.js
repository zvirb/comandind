/** @jest-environment node */
import { CombatComponent, HealthComponent, MovementComponent } from "../../Component.js";
import { hashSimState } from "../../../core/fixedPoint.js";
import { serializeMatch } from "../../../core/SaveLoad.js";
import { SQUARE, pairUp } from "../ScoutSystem.js";
import { T, at, game, orderOf, spot, tiles } from "../../../dev/groupOrderGame.js";

const partyIn = ({ match }) => match.scouting?.list[0] ?? null;
const scoutAt = (play, x, y, speed = 160, more = {}) => play.unit("scout-car", x, y, { speed, range: 4, ...more });
const scouts = (play, count, x = 5, y = 5) => Array.from({ length: count }, (_, i) => scoutAt(play, x + (i % 4) * 1.5, y + Math.floor(i / 4) * 1.5));
const box = (x0, y0, x1, y1) => ({ x: (x0 + 0.1) * T, y: (y0 + 0.1) * T, endX: (x1 + 0.9) * T, endY: (y1 + 0.9) * T });
const dead = (entity) => !entity.active || entity.getComponent(HealthComponent).isDead;

test("pairs are of about the same speed, and the odd one goes with the last pair", () => {
    const play = game();
    const units = [60, 160, 100, 155, 95].map((speed, i) => scoutAt(play, 5 + i * 2, 5, speed));
    expect(pairUp(units)).toEqual([[2, 4], [3, 5, 1]]);
    expect(pairUp(units.slice(0, 1))).toEqual([[1]]);
});

test("an area with rock and water is scouted in full, and they meet again where they began", () => {
    const play = game({ width: 90, height: 60, withSight: true, walls: [[40, 10, 48, 20], [60, 30, 62, 50]], water: [[30, 35, 50, 42]] });
    const units = scouts(play, 4);
    const home = units.map((entity) => ({ ...spot(at(entity).x / T, at(entity).y / T) }));
    play.order("scout", units, box(25, 5, 75, 55));
    play.run(1);
    expect(partyIn(play).pairs).toHaveLength(2);
    const last = {};
    play.run(240, () => { if (partyIn(play)) last.party = partyIn(play); });
    expect(partyIn(play)).toBeNull();
    const unseen = [];
    for (let y = 5; y <= 55; y++) for (let x = 25; x <= 75; x++) if (!play.world.hasExploredTile("a", x, y)) unseen.push([x, y]);
    // Only the middle of big rocks stays dark
    expect(unseen.filter(([x, y]) => play.map.isPassable(x, y, "tracked"))).toEqual([]);
    expect(last.party.squares.every(({ state }) => state === 1)).toBe(true);
    for (const entity of units) expect(Math.hypot(at(entity).x - home[0].x, at(entity).y - home[0].y) / T).toBeLessThan(6);
});

test("while there is ground that nobody saw, nobody goes where the side has been", () => {
    const play = game({ width: 90, height: 40, withSight: true });
    const units = scouts(play, 2, 45, 20);
    play.run(1);
    play.order("scout", units, box(5, 2, 85, 37));
    const goals = [];
    play.run(200, () => {
        const pair = partyIn(play)?.pairs[0];
        if (!pair || pair.square === null || goals.at(-1)?.square === pair.square) return;
        const { cx, cy } = partyIn(play).squares[pair.square];
        goals.push({ square: pair.square, isNew: !play.world.hasExploredTile("a", cx * SQUARE + 2, cy * SQUARE + 2) });
    });
    expect(goals.length).toBeGreaterThan(5);
    const firstOld = goals.findIndex(({ isNew }) => !isNew);
    if (firstOld >= 0) expect(goals.slice(firstOld).some(({ isNew }) => isNew)).toBe(false);
    expect(new Set(goals.map(({ square }) => square)).size).toBe(goals.length);
    expect(partyIn(play)).toBeNull();
});

test("they get away from a gun without a shot of their own, mark it, and look at the rest", () => {
    const play = game({ width: 90, height: 50, withSight: true });
    const units = scouts(play, 4);
    const gun = play.unit("main-tank", 50, 25, { side: "b", speed: 0, range: 6, damage: 10 });
    play.order("scout", units, box(20, 3, 80, 46));
    let shots = false;
    let known = null;
    play.run(200, () => {
        shots ||= units.some((entity) => entity.getComponent(CombatComponent).target && !entity.getComponent(CombatComponent).provokedBy?.length);
        known ??= play.match.scouting?.finds.a?.find(({ id }) => id === gun.id) ?? null;
    });
    expect(shots).toBe(false);
    expect(known).toMatchObject({ type: "main-tank" });
    expect(units.filter((entity) => !dead(entity))).toHaveLength(4);
    expect(partyIn(play)).toBeNull();
    for (const entity of units) expect(tiles(entity, units[0])).toBeLessThan(6);
    for (const [x, y] of [[22, 5], [78, 5], [78, 44], [22, 44], [66, 25]]) expect(play.world.hasExploredTile("a", x, y)).toBe(true);
});

test("who is shot at shoots back", () => {
    const play = game({ width: 60, height: 20, withSight: true });
    const [scout] = scouts(play, 1, 20, 10);
    play.unit("main-tank", 24, 10, { side: "b", speed: 200, range: 6, damage: 2 });
    play.order("scout", [scout], box(30, 2, 55, 18));
    let shot = false;
    play.run(15, () => { shot ||= Boolean(scout.getComponent(CombatComponent).target); });
    expect(shot).toBe(true);
});

test("nothing is known that nobody saw: an enemy outside their sight is in no list", () => {
    const play = game({ width: 90, height: 40, withSight: true });
    const units = scouts(play, 2, 5, 5);
    const hidden = play.unit("main-tank", 80, 35, { side: "b", speed: 0, damage: 50 });
    play.order("scout", units, box(5, 3, 30, 25));
    play.run(80, () => {
        expect(partyIn(play)?.danger ?? []).toEqual([]);
        expect(play.match.scouting?.finds ?? {}).toEqual({});
    });
    expect(partyIn(play)).toBeNull();
    expect(play.world.hasExploredTile("a", Math.floor(at(hidden).x / T), Math.floor(at(hidden).y / T))).toBe(false);
});

test("a click scouts the land around it; a new order ends it for that one only", () => {
    const play = game({ width: 80, height: 50, withSight: true });
    const units = scouts(play, 4);
    play.order("scout", units, spot(40, 25));
    play.run(5);
    expect(partyIn(play).round).toMatchObject({ r: 16 });
    play.order("move", [units[0]], spot(6, 40));
    play.run(1);
    expect(partyIn(play).pairs.flatMap(({ ids }) => ids).sort()).toEqual([2, 3, 4]);
    expect(orderOf(units[0])).toBe("move");
    play.run(150);
    expect(partyIn(play)).toBeNull();
    expect(tiles(units[1], units[2])).toBeLessThan(5);
    expect(units.every((entity) => entity.getComponent(MovementComponent).escortCap === null)).toBe(true);
});

test("ground that can't be reached doesn't hold them up", () => {
    const play = game({ width: 70, height: 40, withSight: true, walls: [[40, 0, 41, 39]] });
    const units = scouts(play, 2);
    play.order("scout", units, box(30, 5, 65, 30));
    play.run(120);
    expect(partyIn(play)).toBeNull();
    // Nothing to do at all: they stay as they are
    play.order("scout", units, box(50, 5, 65, 30));
    play.order("scout", units, box(5, 4, 7, 6));
    play.run(1);
    expect(partyIn(play)).toBeNull();
    expect(units.map(orderOf)).toEqual(["move", "move"]);
});

test("the same match gives the same state, and so does one that goes on from a save", () => {
    const drive = (isSaved) => {
        let play = game({ width: 90, height: 50, withSight: true });
        play.unit("main-tank", 50, 25, { side: "b", speed: 0, range: 6, damage: 10 });
        play.order("scout", scouts(play, 4), box(20, 3, 80, 46));
        play.run(20);
        if (isSaved) {
            const saved = serializeMatch({ world: play.world, match: play.match, seed: 1 });
            play = game({ width: 90, height: 50, withSight: true, saved });
            expect(partyIn(play).pairs).toHaveLength(2);
        }
        play.run(150);
        expect(partyIn(play)).toBeNull();
        return hashSimState(play.world, play.match);
    };
    expect(drive(false)).toBe(drive(false));
    drive(true);
});
