import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("b-train-engine", spriteJsonForUnit("train", { faction: "factionB", id: "b-train-engine" }));
