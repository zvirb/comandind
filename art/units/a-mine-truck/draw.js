import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-mine-truck", spriteJsonForUnit("mine-truck", { faction: "factionA", applyNewSizes: true }));
