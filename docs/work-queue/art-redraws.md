# Which drawings hold up, and which are drawn again

Checked on 27 December 2026 by looking at every drawing large: 3D models at 960 x 640 and flat drawings at 3 to 7 times their size.

| Art | Verdict | Job |
|---|---|---|
| 1950s vehicles and buildings | Good 3D models | none, apart from the wire |
| Barbed Wire (`a-1950-wire-fence`) | Becomes a chain-link fence, as Markus asked | RA08 |
| Wire on the 2050 walls (`a-wall`, `b-wall`) | Becomes the same mesh | RA09 |
| 2050 buildings of the Mandate and the Front that stay in use | Good enough | none |
| Player colour on all of them, seen in a match | Poor: flat patches that hide the model | RA07 |
| All soldiers, 1950s and 2050 | Poor: square blocks, toy proportions | RA01 |
| Trees, rocks, ruins | Poor: flat shapes with a thick outline. Living trees are redrawn (M12) | RA02 |
| Crystals, oil seep | Poor: flat icons | RA03 |
| Spore trees (Blossom Trees) | Poor: a blue lollipop. Become diseased, leafless trees, as Markus asked | RA10 |
| Strip mines, seams, cliffs | Poor: no depth | RA04 |
| Wrecks, rubble, crates, supply plane | Poor: flat shapes | RA05 |
| Farm wheat fields, pastures, fences, troughs, day/night farm & animal shading | Poor: flat boxes, unshaded at night | RA13 |
| Wild, farm and village animals (`deer`, `gazelle`, `reindeer`, `kangaroo`, `sheep`, `pig`, `hen`, `goat`, `cow`, `horse`, `camel`, `dog`) | Poor: flat 1-facing ovals mirrored horizontally | RA12 |
| Seven plain 2050 vehicles (`b-apc`, `b-main-tank`, `b-heavy-tank`, `b-builder`, `b-artillery`, `b-bomber`, `a-special-1`) | Poor: very few parts | RA06 |
| Houses, church, hospital (still with a red cross), laboratory, derrick | Poor: flat pictures | CV02 to CV08 |
| Explosions, fire, smoke | Poor: flat shapes | the effects work |

The soldiers' movement is already done and stays when RA01 replaces the figure: the run, breath, aim and fall in `infantry-rig.mjs` and `render-hd-units.mjs`, and how a match plays them (`src/rendering/infantryMotion.js`). Move `applyWalkPose`, `applyBreath` and `STRIDE` over to the new figure, fit `LEG` to its legs, and put the new stride into `STRIDE_PX`. A test compares the two.

No file is deleted when something is drawn again.
