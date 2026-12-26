import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-scout", spriteJsonForUnit("scout", { faction: "factionB", applyNewSizes: true }));
