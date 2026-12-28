import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-mine-truck", spriteJsonForUnit("mine-truck", { faction: "factionC", applyNewSizes: true }));
