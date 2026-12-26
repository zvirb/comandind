import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-harvester", spriteJsonForUnit("harvester", { faction: "factionA", applyNewSizes: true }));
