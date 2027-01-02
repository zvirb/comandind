# Local radio stations

> "can we also add weather report radios about wether upcoming?"
>
> "The radio should be less of an announcement and more like local radio stations. And I want to see a whole bunch of versions, not just 3 or 4"
>
> Markus, 2 January 2027

Weather reaches the player the way it reached people in the 1950s: a radio is on somewhere, a host is in the middle of something else, and the weather comes up. No army voice, no "attention". Queue rows: `AU44` (the radio in a match), `AU45` (words and voices), `WL10` (the rest of the programme, over towns).

## Sixteen stations

Four for each climate, each with one host who stays the same for the whole match. All names and people are made up.

| Climate | Station | Host | Sounds like |
|---|---|---|---|
| Temperate | Radio Mill Street | Dot, breakfast show | A kettle, letters from listeners, gossip |
| Temperate | The Farm Hour | Old Walter | Slow, cows in the yard, trusts his knee more than the barometer |
| Temperate | Station Nine Dance Band | Ray | Smooth, talks over the last bars of the song |
| Temperate | Railwaymen's Radio | Bess | A goods yard, reads the weather like a timetable |
| Desert | Radio Three Wells | Yusuf | Coffee house, backgammon, people answer him from their tables |
| Desert | The Caravan Service | Mariam | Long distance, faint, greets drivers by the name of their truck |
| Desert | Copper Town Calling | Len | Shift change, a hooter, dry jokes |
| Desert | Night Wind | No name given | Whispers, a lute, moves along the dial |
| Winter | Radio North Shore | Ingrid | Reads to fishermen, place by place, very calm |
| Winter | The Stove Hour | Grandfather Pavel | A fire, a story that the weather interrupts |
| Winter | Ski Hut Radio | Toni and Max | Two friends who disagree about everything |
| Winter | Power House Radio | Engineer Lund | Exact to the minute, proud of his instruments |
| Wetland | Radio Ferry Landing | Mama Rose | A river, frogs, sells fish between reports |
| Wetland | The Rice Growers' Programme | Mr Tan | Thanks the rain, worries about the dyke |
| Wetland | Quiz at Six | Professor Bell | Turns the forecast into a question |
| Wetland | Canal Street Jazz | Lou | Late, slow, a trumpet in the next room |

## What a report is like

The first one comes about three minutes ahead and lasts 8 to 20 seconds. Half a minute before, the host breaks in for a few words. When it clears, the host says so in passing. What is coming and when must be in the first half, and the caption always says it in plain words.

- **Radio Mill Street, rain coming:** "...and Mrs Pell writes that her cat is back, so we can all sleep. Now, washing in, ladies and gentlemen. Rain in three minutes, and the lane by the mill will be soup again. If you drive a lorry, take the top road."
- **The Farm Hour, rain coming:** "My knee says rain. The barometer says rain. Three minutes, I'd give it. Good for the beans, bad for anything on wheels."
- **Station Nine Dance Band, rain about to start:** "Sorry to step on the clarinet, folks. Umbrellas up. Here it comes."
- **Radio Three Wells, sandstorm coming:** "Hassan, leave the dice and close the shutters. Sand from the west in three minutes, a big one. Nobody will fly in that, and nobody will see his own feet."
- **The Caravan Service, sandstorm coming:** "To the blue truck, to Lucky Star, and to whoever is out past the third well: sand in three minutes. Stop, turn your back to it, and keep the water where you can reach it."
- **Night Wind, sandstorm over:** "It has passed. Count your people. Then count them again."
- **Ski Hut Radio, snow coming:** "It won't snow." "It will, in three minutes." "That's what you said on Tuesday." "And on Tuesday I dug out your car."
- **Power House Radio, snow coming:** "Snow begins in three minutes. Wheels lose a fifth of their speed and use a quarter more fuel. Trains are on time. They are always on time."
- **Quiz at Six, rain coming:** "For two points: what is wet, falls down, and arrives in three minutes? No, madam, not my brother."
- **Canal Street Jazz, clearing:** "Hear that? No? That's the rain stopping. Let's leave it quiet a moment."

## How many

Each station covers the two kinds of weather of its climate (overcast, and rain, snow or sand). For each kind it has **8** reports for "coming", **4** for "any moment now" and **4** for "clearing": 32 a station, **512 in all**. A match of two hours has at most 15 spells of weather, so 45 reports, drawn from the four stations of its climate (128). Nobody hears the same one twice in a match.

Only the four stations of the map's climate are loaded, a little at a time, inside the 15 MB that `VO06` allows for all voices of a match.

## Which station you hear

- The station of the town nearest to the middle of the view. Towns keep their station for the whole match; the seed hands them out.
- No town near: the last station stays on, fainter.
- A town that is dark, in a fight or destroyed is off the air, and the next nearest takes over. When all are gone, only the caption is left.
- What a town thinks of a side colours the small talk (`WL10`), never the weather. All sides hear the same facts.
