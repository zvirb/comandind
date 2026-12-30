import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForTrainPart, spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-1950-train-engine", spriteJsonForTrainPart("engine", { faction: "factionC" }));
