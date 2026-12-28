import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-oil-rig", spriteJsonForUnit("oil-rig", { faction: "factionB", applyNewSizes: true }));
