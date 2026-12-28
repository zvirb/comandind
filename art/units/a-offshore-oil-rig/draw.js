import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-offshore-oil-rig", spriteJsonForUnit("offshore-oil-rig", { faction: "factionA", applyNewSizes: true }));
