# A close-up at the start of a match

Markus passed on a third review on 2 January 2027, of one picture at `00:01` with the three vehicles that each match starts with: the builder, the mobile mine and the metal truck of the UN. The picture itself wasn't with it. The same vehicles, road and top bar stand in the gameplay pictures of that day, and every point was checked against those and the code.

![The three vehicles and the gap in the road](start-vehicles-2027-01-02.jpg)

"Most likely" means read from the code and not made to happen again.

## Road and ground

| Point | What is behind it | Row |
|---|---|---|
| Ruts turn back in loops at the end of the road | The ruts follow the rim of the end | M104 |
| Road stops, bare gap under the builder, road goes on | The road runs through the start, and every tile within 3.5 tiles of it is turned into plain ground for the headquarters | M106 |
| Ruts break at tile borders | The road climbs in steps of a tile, and the ruts jump with it (most likely) | M104 |
| Dark olive rim round every road | Painted on purpose as verge and ditch | M104 |
| Soft ground under sharp tufts | The ground has hardly any fine detail | M107 |
| Rings in the edge of the fog | Dark gradient in few steps | M96 |

## Vehicles

| Point | What is behind it | Row |
|---|---|---|
| Black tracks, tyres and undersides | Nearly black: 48% of the truck, 38% of the mine, 46% of the builder | GV153 |
| Builder: fine crane beside plain blocks | UR01 redrew the crane, the concrete forms stayed plain | GV154 |
| Tracked vehicle can't be read | It is the mobile mine, not a builder. Blue roof and box hide front and back | UR100 |
| Truck like a toy, grey blocks as cargo | Flat blue stripes, three stones in a black bed | UR101 |
| No dark patch below, no marks on the ground | Only the cast shadow; vehicles that stand at the start never drove there | UR97, M105 |
| Mine too small beside the truck | Both are set to twice the harvester, but the mine is drawn about a fifth shorter | UR100 |

## Top bar and BUILD panel

| Point | What is behind it | Row |
|---|---|---|
| `none` beside the power bars | The text for "no power plant yet" | UI92 |
| Icons of different kinds, unclear cloud | One set of line icons, but each in its own colour and weight; the cloud is smog | UI92 |
| Three kinds of type | Two: IBM Plex Mono for figures and, wrongly, for the weather; IBM Plex Sans for buttons. Figures are 11 px where the type page says 18 | UI92 |
| `Pause`, `Report`, `Menu` louder than the values | The edge of the buttons is as light as the figures | UI92 |
| Letter `P` in place of a pin | The button's text is a typed P | UI96 |
| BUILD panel doesn't say why it is empty | The reason shows only on pointing | UI94 |
| No shadow below the floating panel | Panels have one (`--shadow-float`); nothing to do unless it is missing in a real match | none |
