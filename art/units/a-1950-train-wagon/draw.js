import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForTrainPart, spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-1950-train-wagon", spriteJsonForTrainPart("wagon", { faction: "factionA" }));
