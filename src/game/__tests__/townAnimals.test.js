import fs from "node:fs";
import path from "node:path";
import {
    ANIMAL_SPECIES,
    HUMAN_NIGHT_DETECT_RANGE_TILES,
    STRAY_MOOD_BONUS_EM05,
    TOWN_ANIMAL_RULES_MIRROR,
    calmTownAnimals,
    computeTownAnimalTargets,
    deserializeTownAnimals,
    feedStrayDog,
    filterAutoFireTargets,
    initTownAnimals,
    selectDrawableTownAnimals,
    serializeTownAnimals,
    stepTownAnimals,
    triggerTownAnimalFlee
} from "../townAnimals.js";

const townRulesJson = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "public/assets/data/town-rules.json"), "utf8")
);

describe("TW12 town animals", () => {
    test("mirror matches town-rules.json animal caps, climates, weather and conditions exactly", () => {
        expect(TOWN_ANIMAL_RULES_MIRROR.frameBudget.maxDrawnAnimalsGlobal).toBe(
            townRulesJson.frameBudget.maxDrawnAnimalsGlobal
        );
        expect(TOWN_ANIMAL_RULES_MIRROR.frameBudget.qualityScalePercent).toEqual(
            townRulesJson.frameBudget.qualityScalePercent
        );
        for (const [size, spec] of Object.entries(TOWN_ANIMAL_RULES_MIRROR.sizes)) {
            expect(spec.animals1950).toEqual(townRulesJson.sizes[size].animals1950);
        }
        for (const [climate, spec] of Object.entries(TOWN_ANIMAL_RULES_MIRROR.climates)) {
            expect(spec.cartsAndPackAnimalsMultiplierPercent).toBe(
                townRulesJson.climates[climate].cartsAndPackAnimalsMultiplierPercent
            );
        }
        expect(TOWN_ANIMAL_RULES_MIRROR.weatherOutdoorPercent).toEqual(
            townRulesJson.weatherOutdoorPercent
        );
        for (const [cond, spec] of Object.entries(TOWN_ANIMAL_RULES_MIRROR.conditions)) {
            expect(spec.animalsOutdoorPercent).toBe(
                townRulesJson.conditions[cond].animalsOutdoorPercent
            );
        }
    });

    test("animals belong to the town, ignore farms, resist auto-fire and respect daily rhythms", () => {
        const village = initTownAnimals({
            townId: "v-1",
            size: "village",
            seed: 42,
            center: { x: 20, y: 20 },
            hour: 13
        });

        expect(village.affectsFarms).toBe(false);
        expect(village.animals.length).toBeGreaterThanOrEqual(8);
        for (const a of village.animals) {
            expect(a.townOwned).toBe(true);
            expect(a.autoFireTargetable).toBe(false);
            expect(a.huntableByAccident).toBe(false);
            expect(a.affectsFarms).toBe(false);
            expect(a.breedRatePerHour).toBeLessThanOrEqual(0.05);
        }

        // Auto-fire filter skips every town animal and keeps enemy infantry
        const mixed = [...village.animals, { id: "enemy-1", townOwned: false }];
        expect(filterAutoFireTargets(mixed).map((u) => u.id)).toEqual(["enemy-1"]);

        // Noon rhythm: stray sleeps in shade, cat naps on wall, chicken forages
        stepTownAnimals(village, { dtSec: 0.5, hour: 13 });
        const stray = village.animals.find((a) => a.species === "stray-dog");
        const cat = village.animals.find((a) => a.species === "cat");
        const chicken = village.animals.find((a) => a.species === "chicken");
        expect(stray.behavior).toBe("sleep-shade");
        expect(cat.behavior).toBe("nap-wall");
        expect(chicken.behavior).toBe("forage");

        // Night rhythm: chickens roost, dogs patrol-watch
        stepTownAnimals(village, { dtSec: 0.5, hour: 23 });
        expect(chicken.behavior).toBe("roost");
        expect(stray.behavior).toBe("patrol-watch");

        // Quality cap stays strictly bounded for frame rate
        const cityLow = computeTownAnimalTargets({ size: "major-city", quality: "low" });
        const cityHigh = computeTownAnimalTargets({ size: "major-city", quality: "high" });
        expect(cityLow.maxDrawn).toBe(11);
        expect(cityHigh.maxDrawn).toBe(22);
        expect(selectDrawableTownAnimals(village, 4).length).toBeLessThanOrEqual(4);
    });

    test("chickens always scatter safely with clucking; dogs wake sleeping guards at night; pigeons flush", () => {
        const state = initTownAnimals({
            townId: "v-2",
            size: "small-town",
            seed: 7,
            center: { x: 20, y: 20 },
            square: { x: 20, y: 20 },
            edge: { x: 20, y: 20 },
            hour: 10
        });

        const chicken = state.animals.find((a) => a.species === "chicken");
        const pigeon = state.animals.find((a) => a.species === "pigeon");
        const stray = state.animals.find((a) => a.species === "stray-dog");
        expect(chicken).toBeDefined();
        expect(pigeon).toBeDefined();
        expect(stray).toBeDefined();

        // Truck drives right at the chicken -> scatters perpendicular and survives
        const beforeX = chicken.x;
        const beforeY = chicken.y;
        const truckRes = stepTownAnimals(state, {
            dtSec: 0.5,
            hour: 10,
            vehicles: [{ id: "truck-1", x: chicken.x, y: chicken.y - 0.5, vx: 0, vy: 4, isTank: false }]
        });
        expect(chicken.alive).toBe(true);
        expect(chicken.clucking).toBe(true);
        expect(chicken.lastSoundCue).toBe("chicken-cluck");
        expect(Math.hypot(chicken.x - beforeX, chicken.y - beforeY)).toBeGreaterThan(1.5);
        expect(truckRes.events.some((e) => e.type === "chicken-scatter" && e.survived)).toBe(true);

        // Tank approaches square -> pigeons flush as early warning
        const tankRes = stepTownAnimals(state, {
            dtSec: 0.5,
            hour: 11,
            vehicles: [{ id: "tank-1", x: pigeon.x + 6, y: pigeon.y, vx: -3, vy: 0, isTank: true }]
        });
        expect(pigeon.flying).toBe(true);
        expect(pigeon.behavior).toBe("fly-up");
        expect(tankRes.events.some((e) => e.type === "pigeons-flushed" && e.earlyWarning)).toBe(true);

        // Stranger approaches at night beyond human detection range -> dog barks and wakes sleeping guard (U20)
        const guard = { id: "guard-1", x: stray.x + 3, y: stray.y, sleeping: true };
        const nightRes = stepTownAnimals(state, {
            dtSec: 0.5,
            hour: 23,
            strangers: [{ id: "scout-1", x: stray.x + HUMAN_NIGHT_DETECT_RANGE_TILES + 2, y: stray.y, hostile: true }],
            guards: [guard]
        });
        expect(stray.barking).toBe(true);
        expect(guard.sleeping).toBe(false);
        expect(guard.wokenBy).toBe(stray.id);
        expect(nightRes.events.some((e) => e.type === "dog-bark-night" && e.guardRef === "U20" && e.earlyWarning)).toBe(true);
        expect(ANIMAL_SPECIES["stray-dog"].detectRangeTiles).toBeGreaterThan(HUMAN_NIGHT_DETECT_RANGE_TILES);
    });

    test("fleeing makes dogs run along and cats hide; feeding a stray joins a squad (EM05); save/load round-trips", () => {
        const state = initTownAnimals({
            townId: "v-3",
            size: "small-town",
            seed: 99,
            center: { x: 10, y: 10 },
            hour: 15
        });

        const stray = state.animals.find((a) => a.species === "stray-dog");
        const cat = state.animals.find((a) => a.species === "cat");
        const dogLead = state.animals.find((a) => a.species === "dog-lead");

        // Feed stray -> joins squad with +3 EM05 mood bonus
        const joined = feedStrayDog(state, stray.id, "squad-alpha");
        expect(joined.ok).toBe(true);
        expect(joined.moodDelta).toBe(STRAY_MOOD_BONUS_EM05);
        expect(joined.moodRef).toBe("EM05");
        expect(state.squadMoodBoosts["squad-alpha"]).toBe(3);

        stepTownAnimals(state, { dtSec: 1, hour: 15, squads: [{ id: "squad-alpha", x: 30, y: 10 }] });
        expect(stray.x).toBeGreaterThan(10);
        expect(stray.behavior).toBe("follow-squad");

        // Town flees -> dog on lead runs along, cat hides
        triggerTownAnimalFlee(state, { x: 50, y: 50 });
        expect(dogLead.behavior).toBe("flee-with-people");
        expect(dogLead.hidden).toBe(false);
        expect(cat.behavior).toBe("hide");
        expect(cat.hidden).toBe(true);

        // Save/load preserves exact state
        const restored = deserializeTownAnimals(serializeTownAnimals(state));
        expect(restored).toEqual(state);

        // Calm restores hidden cat
        calmTownAnimals(restored);
        const restoredCat = restored.animals.find((a) => a.id === cat.id);
        expect(restoredCat.hidden).toBe(false);
        expect(restoredCat.behavior).toBe("idle");
    });
});
