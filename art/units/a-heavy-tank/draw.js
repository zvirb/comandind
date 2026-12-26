import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-heavy-tank", spriteJsonForUnit("heavy-tank", { faction: "factionA", applyNewSizes: true }));
