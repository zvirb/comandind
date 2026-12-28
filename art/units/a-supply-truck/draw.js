import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-supply-truck", spriteJsonForUnit("supply-truck", { faction: "factionA", applyNewSizes: true }));
