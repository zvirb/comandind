import { createSheetDrawer } from "../../../scripts/art/sliceSheet.js";

export const drawFrame = createSheetDrawer("n-acid-lime-truck", {
  "size": [
    112,
    88
  ],
  "anchor": [
    0.5,
    0.72
  ],
  "facings": 8,
  "team": false,
  "animations": {
    "idle": {
      "frames": 2,
      "fps": 2,
      "loop": true
    },
    "spread": {
      "frames": 6,
      "fps": 6,
      "loop": true
    }
  }
}, "shared");
