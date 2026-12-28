import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-oil-rig", spriteJsonForUnit("oil-rig", { faction: "factionC", applyNewSizes: true }));
