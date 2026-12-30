import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-1950-rangefinder-spotter", spriteJsonForUnit("engineer", { faction: "factionC", applyNewSizes: true }));
