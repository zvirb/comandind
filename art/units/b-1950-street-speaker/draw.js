import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-1950-street-speaker", spriteJsonForUnit("engineer", { faction: "factionB", applyNewSizes: true }));
