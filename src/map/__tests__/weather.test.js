/** The weather's plan and its forecast (M15), with the numbers of rules.json. */

import fs from "fs";
import { DEFAULT_WEATHER_RULES, TOWN_WEATHER, WEATHER_KINDS, WEATHER_LABELS, getWeather, spellOfSlot } from "../weather.js";

const rules = JSON.parse(fs.readFileSync("public/assets/data/rules.json", "utf8")).weather;
const HZ = 15;
const MINUTE = 60 * HZ;
const BIOMES = ["temperate", "desert", "winter", "wetland"];
const at = (seed, step, biome) => getWeather(seed, step, { biome, rules });

test("the defaults are the numbers in rules.json", () => {
    const { _note, ...numbers } = rules;
    expect(DEFAULT_WEATHER_RULES).toEqual(numbers);
});

test("the same seed brings the same weather, and other seeds bring other weather", () => {
    const plan = (seed) => Array.from({ length: 120 }, (_, minute) => at(seed, minute * MINUTE, "temperate").kind).join();
    expect(plan(7)).toBe(plan(7));
    expect(new Set([1, 2, 3, 4, 5, 6].map(plan)).size).toBe(6);
});

test.each([
    ["temperate", ["clear", "overcast", "rain"]],
    ["desert", ["clear", "overcast", "sandstorm"]],
    ["winter", ["clear", "overcast", "snow"]],
    ["wetland", ["clear", "overcast", "rain"]]
])("%s maps see %j and nothing else", (biome, kinds) => {
    const seen = new Set();
    for (let seed = 1; seed <= 30; seed++) {
        for (let minute = 0; minute < 60; minute++) seen.add(at(seed, minute * MINUTE, biome).kind);
    }
    expect([...seen].sort()).toEqual([...kinds].sort());
});

test("a match starts under a clear sky, and a spell lasts two to four minutes", () => {
    for (const biome of BIOMES) {
        for (let seed = 1; seed <= 40; seed++) {
            expect(at(seed, 3 * MINUTE - 1, biome).kind).toBe("clear");
            for (let slot = 0; slot < 10; slot++) {
                const spell = spellOfSlot(seed, slot, biome, rules, HZ);
                if (!spell) continue;
                expect(spell.to - spell.from).toBeGreaterThanOrEqual(2 * MINUTE - 1);
                expect(spell.to - spell.from).toBeLessThanOrEqual(4 * MINUTE + 1);
            }
        }
    }
});

test("what the forecast says comes true, at the second it names", () => {
    let told = 0;
    for (const biome of BIOMES) {
        for (let seed = 1; seed <= 8; seed++) {
            for (let step = 0; step < 60 * MINUTE; step += 7 * HZ) {
                const { kind, next } = at(seed, step, biome);
                if (!next) continue;
                told++;
                const change = step + next.secondsLeft * HZ;
                expect(at(seed, change, biome).kind).toBe(next.kind);
                expect(at(seed, change - HZ, biome).kind).toBe(kind);
            }
        }
    }
    expect(told).toBeGreaterThan(1000);
});

test("a spell is told of three minutes ahead, or as soon as the one before it is over", () => {
    for (let seed = 1; seed <= 20; seed++) {
        for (let slot = 0; slot < 6; slot++) {
            const spell = spellOfSlot(seed, slot, "winter", rules, HZ);
            if (!spell) continue;
            const told = Math.max(spell.from - 3 * MINUTE, spellOfSlot(seed, slot - 1, "winter", rules, HZ)?.to ?? 0);
            expect(spell.from - told).toBeGreaterThanOrEqual(2 * MINUTE - 1);
            expect(at(seed, told, "winter").next).toEqual({
                kind: spell.kind, label: WEATHER_LABELS[spell.kind], secondsLeft: Math.ceil((spell.from - told) / HZ)
            });
            expect(at(seed, spell.from - 1, "winter").next.secondsLeft).toBe(1);
            expect(at(seed, spell.from, "winter").kind).toBe(spell.kind);
            expect(at(seed, spell.to, "winter").kind).toBe("clear");
        }
    }
});

test("an override replaces the plan, and every kind has a name on screen and in town", () => {
    for (const kind of WEATHER_KINDS) {
        expect(getWeather(1, 0, { rules, override: kind })).toMatchObject({ kind, next: null, hudText: WEATHER_LABELS[kind] });
        expect(TOWN_WEATHER[kind]).toBeTruthy();
    }
});
