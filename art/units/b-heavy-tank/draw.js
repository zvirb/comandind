import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-heavy-tank", spriteJsonForUnit("heavy-tank", { faction: "factionB", applyNewSizes: true }));
