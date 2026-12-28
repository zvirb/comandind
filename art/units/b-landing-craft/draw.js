import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-landing-craft", spriteJsonForUnit("landing-craft", { faction: "factionB", applyNewSizes: true }));
