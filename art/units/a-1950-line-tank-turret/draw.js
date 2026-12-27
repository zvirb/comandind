import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForTurret } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-1950-line-tank-turret", spriteJsonForTurret("main-tank", { applyNewSizes: true }));
