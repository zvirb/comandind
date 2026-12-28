import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-supply-truck", spriteJsonForUnit("supply-truck", { faction: "factionB", applyNewSizes: true }));
