# Claude's own look at eight real matches

On 2 January 2027 Markus asked for an analysis of Claude's own pictures, beyond the reviews he had passed on ([base at the coast](base-at-the-coast.md), [nine pictures](nine-match-pictures.md), [start of a match](start-of-a-match-close-up.md), and four views of snow and ocean). Only what those don't have stands here.

The pictures come from real matches, started through the menus and played by computer players on both sides, without cheats: temperate, desert, winter and wetland; land, coast, great river and two shores; two and four players; all three sides; at 2 to 18 minutes; on a computer and on a phone (863 by 360). Each fault was then looked up in the code. "Most likely" means read from the code and not made to happen again.

## Seen through the fog

![Green rings of hidden enemies, and empty bars over black ground](own-fog-leaks-2027-01-02.jpg)

| Point | What is behind it | Row |
|---|---|---|
| Green rings on dark ground, with nobody there | The ring of crystal sickness asks only whether a soldier is on the screen. All four sick soldiers in one match were hidden enemies. The code for silent batteries, computing trucks, doctors and field hospitals is the same | FW06 |
| Empty bars with the player's blue mark over black ground | Wild animals count as always seen, and the dead keep their bar: 12 of 19 bars had no visible body | FW06 |
| Rings look like picked soldiers | Same size and nearly the same colour as the selection | UI97 |

Both are mended since (FW06, UI97). Left before, right after: the drop beside the bar fills as the sickness grows.

![Rings in the fog before, a small drop beside the health bar after](own-sickness-before-after-2027-01-02.jpg)

## Computer players

![Refineries without power in three matches](own-dark-refineries-2027-01-02.jpg)

| Point | What is behind it | Row |
|---|---|---|
| Refinery dark with a no-power sign, in six of eight matches | It is placed by its crystals, out of reach of the power plants, and nothing brings power there later, with a third to half to spare | AI61 |
| Walls in loose pairs against refinery and guns | They are placed beside guns without regard to the enemy's side or to each other | AI62 |
| Whole squads are sick | The meeting place keeps away from crystals, but the way there leads through them | U87 |

The marching is mended since (U87). In four matches of ten minutes (seeds 101, 202, 303, 404) the crystals did 14 points of damage to soldiers instead of 326, and nobody stood in them at the end. The share of sick soldiers went from 51, 78, 17 and 11% to 7, 3, 0 and 16%.

## The screen

![A sick squad in crystals, and a phone at nine minutes](own-sick-soldiers-and-phone-2027-01-02.jpg)

| Point | What is behind it | Row |
|---|---|---|
| `Low on power` with 110 of 200 in use | A building out of reach counts as a lack of power | UI98 |
| `2 farms empty` beside golden fields | It means that no animals are there | UI98 |
| `traffic jam at (196, 320)` | The tile's numbers stand in the text | UI98 |
| Up to four `Low on` boxes nearly all match; on a phone they fill the height | A shortage stays open as long as it lasts | UI95 (added) |
| `Middle islands` on maps without them | One set of hints for all three kinds of water map | UI100 |
| The hint covers BUILD on a phone | It has a fixed place | UI91 |
| `Report` and `Menu` cut off on a phone | The top bar is wider than the screen | UI62 |
| A ship's health bar floats about 125 px above it | The bar goes by the length in the data, the picture is about a third of it | UI90 (added), GV129 |

## The map

![A deck along a pond, and a bridge that ends in crystals](own-roads-and-bridges-2027-01-02.jpg)

![Golden wheat on snow, and the made-up map before a match](own-winter-farm-and-setup-2027-01-02.jpg)

| Point | What is behind it | Row |
|---|---|---|
| A wooden deck lengthwise in a pond, beside the road | Most likely the pond was put on an older road, and the road moved | M111 |
| A bridge that ends in a crystal field, with crystals on its deck | No check that there is water below and a road at both ends | M111 |
| Ripe wheat on snow, in sharp squares | Soil and fences have winter colours, the crop has none | GV161 |
| Small map before the match is the same for every seed | For random maps starts and crystals are drawn on a ring, without asking the generator | UI99 |

## More sights of known faults

| Point | Row |
|---|---|
| Roads, soft borders and pits missing for about a second after a jump, and longer under load: the plain ground comes first and the rest later (`deferStaticOverlays`). Three of six pieces were unfinished after 0.47 s | M109 |
| Wetland pits are flat boxes with orange dashes | M87 |
| Crystals lie across the road out of a base | M76 |
| A power plant stands in the middle of the road into a base | B51, M106 |
| Ships are drawn at 13 to 35% of their length, trains at about 30% | GV129, SZ rows |
| The red of the Front's command trailer lies under its net | RA07 (added) |
| Names cut off (`UNCC Liaiso…`) | UI71 |
| On a phone the setup shows one player at a time | UI63 |
| 1.3 to 1.6 GB of memory after 12 to 14 minutes | P13 |

## Looked at and fine

The side colour stays on its own parts on 60 drawings of the Front. The pause menu, the setup on a screen of 1920 by 1080 and the shading of pits up close were fine, and no match threw an error.
