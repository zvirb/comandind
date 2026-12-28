import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-landing-craft", spriteJsonForUnit("landing-craft", { faction: "factionC", applyNewSizes: true }));
