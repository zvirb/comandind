import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-train-engine", spriteJsonForUnit("train", { faction: "factionA", id: "a-train-engine" }));
