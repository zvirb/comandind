import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-engineer", spriteJsonForUnit("engineer", { faction: "factionC", applyNewSizes: true }));
