import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-supply-truck", spriteJsonForUnit("supply-truck", { faction: "factionC", applyNewSizes: true }));
