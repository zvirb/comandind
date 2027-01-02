import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";
import { spriteJsonForUnit } from "../../../scripts/art/unitCatalog.js";

export const drawFrame = createSheetDrawer("c-train-wagon", spriteJsonForUnit("train", { faction: "factionC", id: "c-train-wagon" }));
