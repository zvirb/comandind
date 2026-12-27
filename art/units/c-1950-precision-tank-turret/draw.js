import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForTurret } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-1950-precision-tank-turret", spriteJsonForTurret("main-tank", { applyNewSizes: true }));
