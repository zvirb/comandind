# Four views of snow and ocean

Markus passed on a fourth review on 2 January 2027, of four pictures: a snow island and a straight winter coast, each before and after the work on open shores (M92, [PR 1100](https://github.com/zvirb/comandind/pull/1100), not merged on that day). He added one line himself: "the grey lines are not great". Every point was checked in the code and in new pictures of the game as it is on master.

![Left: grey lines on the snow with no cliff beside them. Right: grey squares round a mining pit](snow-grey-lines-2027-01-02.jpg)

"Most likely" means read from the code and not made to happen again.

## The grey lines

They are cliff shadows without a cliff. Since M70 the steps of the plateaus exist only as heights, while rock is drawn only on tiles of the kind `CLIFF`. Counted on maps of 256 tiles for two players, in winter, as tiles with such a shadow:

| Map | Seed 1 | Seed 2 | Seed 3 | With rock beside it |
|---|---|---|---|---|
| Land | 1,340 | 1,224 | 1,361 | 0 |
| Coast | 803 | 1,413 | 1,215 | 0 |
| Islands | 115 | 73 | 0 | 0 |
| Two shores | 1,560 | 1,627 | 2,014 | 0 |

Vehicles can't cross these steps, so taking only the shadow away would leave walls that nobody sees. M100 put rock there on the same day, and M108 mended the pits:

![The same places before (left) and after (right) M100 and M108](snow-rock-and-pit-after-2027-01-02.jpg)

M52 (larger cliff pieces) and M83 (true slopes) come later.

## Ground and coast

| Point | What is behind it | Row |
|---|---|---|
| Grey squares round the rim of pits, floor nearly black | The darkness of a pit is a black square over each tile, the rim is round | M108 |
| Flat, hard-edged grey areas | Ground that was not painted yet: one colour for each piece of 16 tiles. After a jump on the radar the roads, soft edges and pits were missing too, for 1 to 3 seconds, since finished pieces waited behind a brake meant for tyre tracks, and a piece with a pit took up to 2.6 s to work out. Mended with M109, see below | M109 |
| Ring of rock round the islands, pits in the sea | Gone with the open shores | M92, M75 |
| Straight coast, square islands, blocks on the radar | The map builder fills rectangles; the radar only draws the map | M82 |
| Broken bank with pieces missing, grey squares behind it | Small cliff pieces that don't close; open shores replace most of them | M92, M52, M97 |
| Snow like one flat grey sheet, sharp trees on a blur | The ground has hardly any fine detail | M107 |

## Water

| Point | What is behind it | Row |
|---|---|---|
| Sea like dark cloth, no crests, no foam | Soft long waves, weak foam | M96 |
| No ice in an arctic sea | Not built yet | M63, GV99 |
| White specks on the water | Gulls, too small and without a shadow (most likely) | M65 |
| Glowing spot on the sea | An oil seep, laid on the waves as a flat picture | M110 |

## Buildings, animals and the screen

| Point | What is behind it | Row |
|---|---|---|
| Windmill on a tan square with a black border | The pad is the same in every climate | GV135 |
| White building lost on the snow | Drawn from the front, no shaded side | CV42, GV135 |
| Herds and vehicles as black dots | Nearly black pictures | GV153 |
| Hint covers the oil seep it speaks of | It has one fixed place | UI91 |
| `none` beside the power signs | Known | UI92 |
| Radar crowded with grey blocks and rings | Known | UI93 |

## Only in these pictures

"Enemy spotted" in the first second and the red rings on the radar come from the test command `reveal`, which shows the whole map at once. No player meets that. QA45 makes the command silent.

## Unpainted ground after M109

![Ground before it is painted: before (left) and after (right) M109](unpainted-ground-before-after-2027-01-02.jpg)

Measured with `game-check.mjs --check-ground` on one winter map, computer without a graphics card, drawing calls left out. Times until the last piece on the screen was there.

| | Before, CPU 4 times slower | After, CPU 4 times slower | After, full speed |
|---|---|---|---|
| Plain ground after a jump | none, but one picture of 91 to 116 ms | 0 to 0.15 s | none |
| Roads and edges missing after a jump | more than 3 s | not seen | 0.13 to 0.45 s |
| Plain ground when zooming out | 1.4 s | none | none |
| Pictures with plain ground in 5 s of scrolling | 29 of 129 | none | none |
