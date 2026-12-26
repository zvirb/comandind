import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-apc", spriteJsonForUnit("apc", { faction: "factionC", applyNewSizes: true }));
