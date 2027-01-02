import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-train-engine", spriteJsonForUnit("train", { faction: "factionC", id: "c-train-engine" }));
