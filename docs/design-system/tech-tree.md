# The technology tree

**Status: in the game with `UI101`.** Asked for by Markus on 2 January 2027: "please consider adding a technology tree menu, that shows how to get access to different units buildings and abilities, with links to each and to where they can be built."

`F6`, the branching sign at the end of the strip of build buttons, and `Technology tree` in the match menu open it. So does a click on a locked tile of a build card, and then it starts at that thing. The match goes on.

## What it shows

- **Columns** are the four tiers, **rows** the kinds: buildings, defences, infantry, vehicles, aircraft, ships and abilities. Only what this match has: no ships without a sea, no strike without superweapons.
- **Three states**, each with its own sign and edge: there already (tick, green edge), available now (dot, amber edge), and locked (lock, dashed edge, grey picture).
- **Picking a thing** lights the whole way to it and numbers what is still missing, in the order to build and research it.
- **Beside it**: what it does, cost and time, where it is made, what it makes and what it opens. Every name is a link, and `Back` goes back along them.
- **Out of the tree**: `Show in the build menu` opens the card that makes it with the tile marked for four seconds. `Go to ...` selects the building on the map and moves the view there.

## Rules

1. The tree has no list of its own. `src/ui/techTreeModel.js` reads the same building, unit and rules data as the match, and asks `src/ecs/building/techTree.js` what is missing. A new building or unit in the data is in the tree by itself.
2. The tests do the steps the tree shows, in order, for every single thing of all three sides, and check that it is open afterwards.
3. Names stand without the side in front.
4. A phone held upright has the details below the tree, every other screen beside it. Buttons are at least 48 px high on a phone and 44 px on a tablet.
