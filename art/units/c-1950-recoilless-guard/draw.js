import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-1950-recoilless-guard", spriteJsonForUnit("rocket", { faction: "factionC", applyNewSizes: true }));
