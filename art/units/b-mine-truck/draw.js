import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-mine-truck", spriteJsonForUnit("mine-truck", { faction: "factionB", applyNewSizes: true }));
