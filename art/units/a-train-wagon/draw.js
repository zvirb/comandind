import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("a-train-wagon", spriteJsonForUnit("train", { faction: "factionA", id: "a-train-wagon" }));
