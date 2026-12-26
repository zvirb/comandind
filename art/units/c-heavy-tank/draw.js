import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-heavy-tank", spriteJsonForUnit("heavy-tank", { faction: "factionC", applyNewSizes: true }));
