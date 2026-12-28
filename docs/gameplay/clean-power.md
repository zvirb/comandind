# Clean power plants

Markus, 28 Dec 2026: "how do we get clean energy power plants? has that been designed and then added to the queue?"

**Today** there is one, for all sides: the **Advanced power plant** (`power-adv`). It needs tier 2 and a power plant, and costs 4 concrete, 3 steel, 4 copper and 3 crystal. It gives 200 clean power.

**Planned:** plants of their own for each side, true to their time. Until they are built (`EC60`), the shared one stays.

## How power becomes clean energy

Markus, 28 Dec 2026: "you can't get it unless you have a source of clean energy -> though this should perhaps just click up over time and slowly when you have clean energy (but slow down while you still have sources of dirty energy)."

```mermaid
flowchart LR
  A[Clean plant<br>runs] --> B[Clean power<br>for the base]
  A --> C[Clean energy<br>counts up slowly]
  D[Coal and crystal<br>plants run] --> E[Slows it down,<br>to a quarter at worst]
  E --> C
```

- 200 clean power store 1 clean energy in 45 seconds. 100 take twice as long.
- A plant that is dark, off or broken stores nothing. Before tier 2 a plant gives power only.
- Every side always has one clean plant that can stand anywhere. The strongest ones need a place.

## 1947 to 1956

First numbers, to be balanced in play. Output is the average.

| Side | Plant | Tier | Where | Clean power | Concrete, steel, copper |
|---|---|---|---|---|---|
| UN Command | River Power Station, 5x3 | 2 | river bank | 220 | 10, 6, 4 |
| UN Command | Ridge Wind Turbine, 2x2 | 2 | anywhere, better on high ground | 70 | 2, 5, 2 |
| Liberation Front | Wind Charger, 1x1 | 1 | anywhere | 15 | 0, 2, 0 |
| Liberation Front | Stream Turbine, 2x2 | 2 | any stream | 60 | 2, 3, 2 |
| Geneva | Mountain Water Power Station, 3x3 | 2 | foot of a high slope | 180 | 8, 5, 4 |
| Geneva | Steam Well Station, 3x3 | 3 | hot spring | 240 | 5, 8, 4 |
| Geneva | Crystal Ring station, Crystal Power Tower | 2, 4 | anywhere | as listed in [buildings of the 1950s](buildings-1950.md) | |

The crystal stations of the UN and the Front stir crystal into coal. They are strong and **dirty**.

Not in the 1950s: solar fields, nuclear plants and battery houses. The first good solar cell was shown in April 1954 and turned about 6% of the light into power, at a very high price ([source](https://aps.org/apsnews/2009/04/bell-labs-silicon-solar-cell)). The first nuclear plant on a public grid gave about 5 megawatts from June 1954 ([source](https://en.wikipedia.org/wiki/Obninsk_Nuclear_Power_Plant)).

## 2050

| Side | Plant | Tier | Where | Clean power |
|---|---|---|---|---|
| UN's successor | Storm Wind Turbine, 2x2 | 2 | open ground or shallow water | 120, also in storms |
| UN's successor | Small Reactor, 3x3 | 3 | anywhere | 420, poisons the ground if destroyed |
| Front's successor | Solar Field, 4x3 | 1 | anywhere | 90 (130 in the sun, 0 at night) |
| Front's successor | Battery Barn, 2x2 | 2 | anywhere | keeps 100 for four minutes |
| Syndicate | Deep Heat Station, 3x3 | 3 | anywhere, half as much again on a hot spring | 380 |
| Syndicate | Battery Hall, 2x2 | 2 | anywhere | keeps 200 for four minutes |

## What each is good and bad at

| Kind | Good | Bad |
|---|---|---|
| Wind | cheap, anywhere | calm days; two close together share the wind; an old one can throw a blade |
| River and stream | steady | needs water, weak in a drought; a broken weir sends a wave downstream |
| Mountain water | steady and strong | its pipes up the slope are easy to hit |
| Steam and deep heat | day and night | hot springs are rare |
| Sun | cheap | night, smog and cloud |
| Batteries | cover the night | burn or burst by how full they are |

## Who works there

| Plant | Staff |
|---|---|
| River and mountain | Turbine man, crane driver, gate keeper with a long pole to clear branches |
| Wind | One mechanic who climbs up and oils it |
| Steam | Two fitters in heavy gloves, a gauge reader |
| Solar and batteries | A cleaner with a hose, an electrician |
| Reactor | Operators in white, two guards at the double fence |

## Real models

| In the game | Real model |
|---|---|
| Ridge Wind Turbine | [Smith-Putnam turbine](https://en.wikipedia.org/wiki/Smith%E2%80%93Putnam_wind_turbine), Vermont: 1.25 megawatts, 53 m across, on the grid from October 1941; a blade broke off in March 1945 |
| 1950s wind power in general | [Gedser](https://en.wikipedia.org/wiki/Gedser_wind_turbine), Denmark, 1957: 200 kilowatts |
| Steam Well Station | [Larderello](https://en.wikipedia.org/wiki/Larderello), Italy: first tried in 1904, a power station from 1911; [Wairakei](https://en.wikipedia.org/wiki/Wairakei_Power_Station), New Zealand, 1958 |
| Mountain Water Power Station | [Mauvoisin](https://en.wikipedia.org/wiki/Mauvoisin_Dam), Switzerland, built 1951 to 1957 |
| River Power Station, Wind Charger, Stream Turbine | Stations of the Tennessee Valley, farm chargers and village mills, from general knowledge and not looked up |

## Rows

| Row | What |
|---|---|
| `EC60` | Table of place, output and clean energy; wind |
| `EC61` | Rivers, streams, mountain water, steam |
| `EC62` | Battery houses |
| `M57` | Streams, slope feet and hot springs on the map |
| `AI43` | Computer players build clean plants |
| `AU31`, `GV88` | Sounds, springs and moving parts |
| last `W` and `Y` rows of each side | Drawing and data of each plant |
