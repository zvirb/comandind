import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForTurret } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-1950-quad-gun-truck-turret", spriteJsonForTurret("aa", { applyNewSizes: true }));
