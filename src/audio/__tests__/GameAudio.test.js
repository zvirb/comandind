import fs from "fs";
import path from "path";
import { COMMAND_TYPES } from "../../core/CommandSystem.js";
import { loadSettings } from "../../ui/settingsStore.js";
import { GameAudio } from "../GameAudio.js";
import { MatchSounds } from "../MatchSounds.js";
import { BattleHeat, HEARING_RANGE, hearFrom, impactSound, weaponSound } from "../soundRules.js";
import { SOUND_EFFECTS } from "../synth/effects.js";
import { BuildingComponent, TransformComponent, UnitComponent } from "../../ecs/Component.js";
import { World } from "../../ecs/World.js";
import { fakeContext, quickMaker, settle } from "../../../tests/helpers/fakeAudio.js";

jest.mock("../synth/startAudioWorker.js", () => ({ startAudioWorker: jest.fn() }));

const VIEW = { x: 1000, y: 1000, width: 800, height: 600 };

function storage() {
    const data = new Map();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) };
}

describe("sound rules (DS18)", () => {
    test("every weapon of the game has a gun sound and a hit sound that exist", () => {
        const file = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../public/assets/data/weapons.json"), "utf8"));
        const weapons = Object.entries(file.weapons ?? file).filter(([, w]) => w?.projectile).map(([id, w]) => ({ id, ...w }));
        expect(weapons.length).toBeGreaterThan(10);
        for (const weapon of weapons) {
            expect(SOUND_EFFECTS).toHaveProperty([weaponSound(weapon)]);
            expect(SOUND_EFFECTS).toHaveProperty([impactSound(weapon)]);
        }
    });

    test("sounds come from their side of the screen and fade outside it", () => {
        expect(hearFrom(VIEW, { x: 1400, y: 1300 })).toEqual({ pan: 0, gain: 1 });
        expect(hearFrom(VIEW, { x: 1000, y: 1300 }).pan).toBeLessThan(-0.5);
        expect(hearFrom(VIEW, { x: 1800, y: 1300 })).toMatchObject({ gain: 1 });
        const outside = hearFrom(VIEW, { x: 1900, y: 1300 }).gain;
        expect(outside).toBeLessThan(1);
        const far = { x: 1400 + 400 * HEARING_RANGE + 1, y: 1300 };
        expect(hearFrom(VIEW, far)).toBeNull();
        expect(hearFrom(VIEW, far, { carries: true }).gain).toBeCloseTo(0.126, 3); // -18 dB
    });

    test("the mood rises at once and falls only after a while of quiet", () => {
        const battle = new BattleHeat();
        const shots = (n) => { for (let i = 0; i < n; i++) battle.add(0.022); };
        expect(battle.update(150)).toBe("calm");
        shots(20);
        expect(battle.update(150)).toBe("skirmish");
        shots(400);
        expect(battle.heat).toBeLessThan(1);
        expect(battle.update(150)).toBe("climax");
        let seconds = 0;
        while (battle.update(1000) === "climax") seconds++;
        expect(seconds).toBeGreaterThanOrEqual(8);
        while (battle.update(1000) === "skirmish") seconds++;
        expect(seconds).toBeGreaterThan(25);
        expect(seconds).toBeLessThan(90);
    });
});

describe("GameAudio", () => {
    let audio, context, now, store;
    beforeEach(async () => {
        jest.useFakeTimers();
        context = fakeContext();
        now = 0;
        store = storage();
        const howler = { ctx: context, masterGain: context.createGain(), mute: jest.fn(), volume: jest.fn() };
        audio = new GameAudio({ howler, maker: quickMaker(), storage: store, now: () => now, seed: 1 });
        await audio.start(document);
        audio.enterMatch({ faction: "factionB", view: () => VIEW });
        jest.spyOn(audio.engine, "play");
    });
    afterEach(() => {
        audio.destroy();
        jest.useRealTimers();
    });
    const played = () => audio.engine.play.mock.calls.map(([id]) => id);

    test("without Web Audio every call is silent", async () => {
        const silent = new GameAudio({ howler: { mute() {}, volume() {} }, storage: store });
        await silent.start(document);
        silent.setMood("calm", { next: ["skirmish"] });
        expect(silent.play("ui-ready")).toBe(false);
        expect(silent.alarm("ui-alarm")).toBe(false);
        silent.silence();
        silent.destroy();
    });

    test("all effects are there after the start", () => {
        for (const id of Object.keys(SOUND_EFFECTS)) expect(audio.engine.sounds.has(id)).toBe(true);
        expect(() => audio.play("nothing")).toThrow("Unknown sound");
    });

    test("a volley of ten guns rolls instead of being one loud shot", () => {
        const at = { x: 1400, y: 1300 };
        const heard = Array.from({ length: 10 }, () => audio.play("weapon-main-cannon", { at }));
        expect(heard.filter(Boolean)).toHaveLength(5);
        expect(played()).toHaveLength(1);
        jest.advanceTimersByTime(300);
        expect(played()).toHaveLength(5);
        now = 1000;
        expect(audio.play("weapon-main-cannon", { at })).toBe(true);
    });

    test("nothing piles up while the browser still blocks sound", () => {
        context.state = "suspended";
        expect(audio.play("ui-ready")).toBe(false);
    });

    test("tabs and drawers have distinct feedback", () => {
        const button = document.body.appendChild(document.createElement("button"));
        button.setAttribute("role", "tab");
        button.click();
        now = 1000;
        button.removeAttribute("role");
        button.setAttribute("aria-expanded", "false");
        button.click();
        expect(played()).toEqual(["ui-select", "ui-queued"]);
        button.remove();
    });

    test("buttons click in the way of the player's side", () => {
        const button = document.body.appendChild(document.createElement("button"));
        button.click();
        expect(played()).toEqual(["ui-click-b"]);
        now = 1000;
        button.disabled = true;
        button.click();
        document.body.click();
        expect(played()).toHaveLength(1);
        button.remove();
    });

    test("the mute key switches all sound off and on, but not while typing", () => {
        const press = (target) => target.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", key: "M", shiftKey: true, bubbles: true }));
        press(document.body);
        expect(audio.engine.isMuted()).toBe(true);
        expect(loadSettings(store).sound.muted).toBe(true);
        const input = document.body.appendChild(document.createElement("input"));
        press(input);
        expect(audio.engine.isMuted()).toBe(true);
        input.remove();
        press(document.body);
        expect(audio.engine.isMuted()).toBe(false);
    });

    test("music and battle step back for an alarm", () => {
        expect(audio.alarm("ui-alarm")).toBe(true);
        expect(audio.engine.ducking.alertActive).toBe(true);
        jest.advanceTimersByTime(2000);
        expect(audio.engine.ducking.alertActive).toBe(false);
        now = 5000;
        expect(audio.alarm("ui-alarm")).toBe(false); // not again so soon
        now = 16000;
        expect(audio.alarm("ui-alarm")).toBe(true);
    });

    describe("in a match", () => {
        let world, sounds, power;
        const put = (Kind, type, faction, x, y) => {
            const entity = world.createEntity();
            entity.addComponent(new TransformComponent(x, y));
            entity.addComponent(new Kind(type, faction));
            return entity;
        };
        const tank = (faction, x = 1400, y = 1300) => put(UnitComponent, "main-tank", faction, x, y);
        beforeEach(() => {
            world = new World();
            power = { entities: new Set(), powerOf: () => ({ total: { totalProduced: 100, totalConsumed: 50 } }) };
            sounds = new MatchSounds({ audio, world, faction: "factionB", power, random: () => 0, isOnFoot: (type) => type === "rifle-infantry" });
        });
        const shot = (attacker, target, killed = false) => {
            const { x, y } = attacker.getComponent(TransformComponent);
            sounds.shotFired({ weapon: { id: "main-cannon" }, attacker, x, y });
            const at = target.getComponent(TransformComponent);
            sounds.shotLanded({ type: "ballistic", weapon: { id: "main-cannon" }, x: at.x, y: at.y, attackerSide: attacker.getComponent(UnitComponent).faction, hits: [{ target, killed }] });
        };

        test("a fight is heard and heats up the music", () => {
            shot(tank("factionA"), tank("factionB"), true);
            expect(played()).toEqual(["weapon-main-cannon", "explosion-small", "vehicle-wrecked"]);
            expect(audio.music.mood).toBe("calm");
            for (let i = 0; i < 30; i++) shot(tank("factionA"), tank("factionB"));
            now += 200;
            sounds.update();
            expect(audio.music.mood).toBe("skirmish");
        });

        test("a fight of others far away is not heard and changes nothing", () => {
            shot(tank("factionA", 9000, 9000), tank("factionC", 9000, 9000), true);
            expect(played()).toEqual([]);
            expect(sounds.battle.heat).toBe(0);
        });

        test("shots at the player's base raise the alarm, also off screen", () => {
            shot(tank("factionA", 9000, 9000), put(BuildingComponent, "hq", "factionB", 9000, 9000));
            expect(played()).toEqual(["ui-alarm"]);
        });

        test("low power warns at most every 20 seconds, and not while paused", () => {
            power.powerOf = () => ({ total: { totalProduced: 50, totalConsumed: 100 } });
            now = 200;
            sounds.update(true);
            expect(played()).toEqual([]);
            for (now = 400; now < 20000; now += 200) sounds.update();
            expect(played()).toEqual(["ui-low-power"]);
            now = 20500;
            sounds.update();
            expect(played()).toHaveLength(2);
        });

        test("orders answer, but only the player's own", () => {
            sounds.ordered({ type: COMMAND_TYPES.MOVE, playerId: "factionA", payload: {} });
            sounds.ordered({ type: COMMAND_TYPES.MOVE, playerId: "factionB", payload: {} });
            sounds.ordered({ type: COMMAND_TYPES.PLACE_BUILDING, playerId: "factionB", payload: { x: 1400, y: 1300 } });
            expect(played()).toEqual(["ui-order", "building-placed"]);
        });

        test("building work on the screen is heard", () => {
            const site = put(BuildingComponent, "power", "factionB", 1400, 1300);
            site.getComponent(BuildingComponent).constructing = true;
            now = 200;
            sounds.update();
            expect(played()).toEqual(["building-hammer"]);
        });
    });

    test("leaving the match before the sounds are made is no problem", async () => {
        audio.leaveMatch();
        await settle();
        expect(audio.view).toBeNull();
    });
});
