import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForTrainPart, spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-1950-train-engine", spriteJsonForTrainPart("engine", { faction: "factionB" }));
