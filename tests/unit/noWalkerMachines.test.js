import fs from "fs";
import path from "path";

const MODELS_DIR = path.resolve("scripts/art/hd/models");
const VOLTAIC_PARTS_PATH = path.resolve("scripts/art/hd/voltaic-parts.mjs");

const INFANTRY_MODEL_RE = /-(rifle|rocket|engineer)\.mjs$/;
const WALKER_TERM_RE = /\b(addWalkerLegs|animateWalkerLegs|walker|strider)\b/gi;

/** Return a list of walker-machine violations found in a single unit model source file. */
export function findWalkerViolations(fileName, source) {
    if (INFANTRY_MODEL_RE.test(fileName)) return [];
    const matches = source.match(WALKER_TERM_RE);
    if (!matches) return [];
    return [...new Set(matches.map((m) => m.toLowerCase()))];
}

describe("NW14: no walking machines", () => {
    test("voltaic-parts.mjs removes addWalkerLegs and animateWalkerLegs", () => {
        const src = fs.readFileSync(VOLTAIC_PARTS_PATH, "utf8");
        expect(src).not.toMatch(/\baddWalkerLegs\b/);
        expect(src).not.toMatch(/\banimateWalkerLegs\b/);
    });

    test("checker fails on non-infantry walker models and allows infantry", () => {
        expect(findWalkerViolations("c-main-tank.mjs", "addWalkerLegs(THREE, root, vm, [])")).toContain("addwalkerlegs");
        expect(findWalkerViolations("c-scout.mjs", "// four-legged strider chassis")).toContain("strider");
        expect(findWalkerViolations("c-special-2.mjs", "animateWalkerLegs(legs, anim, 0)")).toContain("animatewalkerlegs");
        expect(findWalkerViolations("c-heavy-tank.mjs", "// heavy walker")).toContain("walker");
        expect(findWalkerViolations("a-rifle.mjs", "import { createInfantryRig } from '/hd/infantry-rig.mjs'; // walker")).toEqual([]);
        expect(findWalkerViolations("c-engineer.mjs", "// strider test")).toEqual([]);
    });

    test("all 48 unit models in scripts/art/hd/models/*.mjs have zero walker violations", () => {
        const files = fs.readdirSync(MODELS_DIR).filter((f) => f.endsWith(".mjs")).sort();
        expect(files.length).toBeGreaterThanOrEqual(48);

        const offenders = [];
        for (const file of files) {
            const src = fs.readFileSync(path.join(MODELS_DIR, file), "utf8");
            const violations = findWalkerViolations(file, src);
            if (violations.length > 0) {
                offenders.push(`${file}: ${violations.join(", ")}`);
            }
        }
        expect(offenders).toEqual([]);
    });
});
