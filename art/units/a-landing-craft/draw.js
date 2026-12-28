import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-landing-craft", spriteJsonForUnit("landing-craft", { faction: "factionA", applyNewSizes: true }));
