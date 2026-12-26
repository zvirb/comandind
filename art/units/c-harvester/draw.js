import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-harvester", spriteJsonForUnit("harvester", { faction: "factionC", applyNewSizes: true }));
