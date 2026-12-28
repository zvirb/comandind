/** @jest-environment node */
import fs from "fs";
import path from "path";
import { getUnitRenderSpec } from "../../scripts/art/unitCatalog.js";
import { ROSTER_1950 } from "../../src/data/roster1950.js";

const UNITS_DIR = path.resolve(__dirname, "../../art/units");

const drawn = Object.entries(ROSTER_1950).flatMap(([prefix, { units }]) =>
    Object.entries(units).map(([id, { like }]) => [`${prefix}-1950-${id}`, like])
).filter(([id]) => fs.existsSync(path.join(UNITS_DIR, id, "sprite.json")));

// Builders are 3x, harvesters 1.5x and so on (SZ01), in both drawing sets.
test.each(drawn)("%s is drawn in the size of its role %s", (id, role) => {
    const { size, density, displayScale, sizeFactor } = JSON.parse(fs.readFileSync(path.join(UNITS_DIR, id, "sprite.json"), "utf8"));
    const spec = getUnitRenderSpec(role, id);
    expect({ size, density, displayScale, sizeFactor }).toEqual({
        size: [...spec.atlasSize], density: spec.density, displayScale: spec.displayScale, sizeFactor: spec.sizeFactor
    });
});
