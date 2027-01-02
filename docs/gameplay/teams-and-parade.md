# Teams, orders for groups, and the parade

Markus, 28 Dec 2026, on ten ways in which units help each other: "Queue all ten, but this should only work if the units are grouped as a team or are working in a formation (given a patrol, escort, convoy or scout command).  So we need team grouping commands as well.  Can we also add automated parade that happens when units are idle for a while but also part of a team.  The longer they are on parade the more likely they are to act as a team normally/automatically."

```mermaid
flowchart TD
  A[Selected units] --> B{Team, or patrol, escort,<br>convoy or scout together?}
  B -->|no| C[Each unit for itself, as today]
  B -->|yes| D[Something happens:<br>gun, tank, aircraft, mine, wounded]
  D --> E{Roll, by how well<br>they are drilled}
  E -->|works| F[They act as a team]
  E -->|misses| C
  G[Team stands idle for a minute] --> H[Parade]
  H -->|teamwork grows| E
```

## 1. Teams (`U49`, `UI57`)

A numbered group (`Ctrl` + `1` to `9`) is a quick way to select, and may hold anything. A team is more: its units belong together until the player says otherwise.

| Command | How |
|---|---|
| Make a team | Select at least two armed units, then `Ctrl` + `G` or the button. It takes the lowest free number, so `1` to `9` selects it |
| Pick the whole team | Double-click a member, or its number. One click still picks one unit |
| Join | `Shift` + the number, or the button `Join`, then a click on a member |
| Leave | `Leave team` on the card, for the selected units |
| Split up | `Ctrl` + `Shift` + `G`, or the button |
| Name | Click on the name on the card. The game suggests one, such as "2nd Rifles" |
| Choose the shape | Box, line, wedge, column or echelon (`U04`) |
| Fill up | A switch: new units of the kinds that were lost go to the team by themselves |

A unit is in one team at a time. A tenth team and later ones have no number, and are found on the map and in the list.

In the game since `U49`: all of the table. Trucks, harvesters and builders are left out of a team, while units without guns that go along with fighters, such as medics, may join. A unit that fills up goes only when nobody gave it an order yet and when its side knows of no enemy gun that covers its way; otherwise it waits and tries again. `Ctrl` + a number takes that number from the team and gives it to a group. The list of all teams and the marks on the map come with `UI57`.

## 2. Orders that work without a team (`U50`)

At least two units that got the same order together act as a team for as long as it lasts.

| Order | What it does | Row |
|---|---|---|
| Patrol | There and back along its places, or round and round when the last one lies on the first | `U24` |
| Escort | Guard something that moves, some of them in front | `U24`, `U47` |
| Convoy | Trucks and guards drive in a column to a place, at the pace of the slowest | `U50` |
| Scout | Spread out in pairs, look at unknown ground, report, avoid a fight | `U50` |

In the game since `U50`, for everything that drives, walks or swims by itself, also a single unit:

- **Convoy** (`Shift` + `L`, then click). Clicks with `Shift` held add places, and so does `Shift` with a right-click later on. A place at the start makes a loop, which runs until somebody stops it. Guns drive in front, at the end and between the trucks. The first vehicle finds the way and the others follow its track, 2 tiles apart, or 4 by day for a minute after an enemy aircraft was seen. One that breaks down is passed; a guard stays with a truck that broke down if another guard is left. Under fire the column drives on while the guards behind the first one cover it, 15 seconds at most. Harvesters and supply trucks leave their work for it and take it up again at the end.
- **Scout** (`Shift` + `J`, then click or drag an area). A click means 16 tiles round it. They go in pairs of about the same speed, to ground that nobody of their side has seen first and then to what was seen longest ago. They shoot only at who shot at them, keep two tiles out of reach of guns that they see, and leave out what such a gun covers. What they find stays on the map for two minutes. At the end they meet where they began. Aircraft, builders, trucks and harvesters can't scout.

Both end with any new order, and only for the units that get it. Distances and times are in `rules.json` under `convoy` and `scouting`.

A plain move or attack by units that aren't a team changes nothing: each acts for itself, as today.

## 3. Teamwork (`U51`)

Each unit has teamwork from 0 to 1000. The team counts with the average, so one new recruit lowers it a little and ten lower it a lot.

| Teamwork | Shown as | Acts as a team | Time to react |
|---|---|---|---|
| 0 | Fresh | 4 times in 10 | 2.5 seconds |
| 300 | Drilled | 6 in 10 | 1.8 seconds |
| 600 | Practised | 8 in 10 | 1.1 seconds |
| 1000 | As one | 19 in 20 | 0.5 seconds |

Where it comes from: ten minutes of parade take a team from Fresh to As one, the first half faster than the second. A fight or a long order done together adds a little. It never fades with time. A unit that leaves keeps half.

These are first guesses in `rules.json`, to be tuned in `QA21`.

In the game since `U51` (`src/ecs/teams/teamwork.js`, `TeamworkSystem.js`): who acts as a team, how well, and the common rules of section 4. Between two levels the chance and the time change in a straight line. About every 10 seconds a fight together adds 3 and an order together adds 1, so ten minutes of driving add 60. Whoever is in panic, in a carrier or in a building doesn't count while that lasts. A team comes before an order: its members act with their team, also when others drive in the same convoy. Each of the ten behaviours registers itself with `world.teamworkSystem.register()` and gets its turn from there.

## 4. The ten behaviours

| Row | Behaviour | When | What they do |
|---|---|---|---|
| `U53` | Shield each other | Enemies that are strong against some of them | Those who stand it best go in front: tanks against machine guns, soldiers against anti-tank teams |
| `U54` | Thick side to the enemy | A gun that can hurt a tank | Front armour towards it, and back away instead of turning round |
| `U55` | Take turns at the front | A tank in front is badly damaged | It drops back, a healthy one takes its place |
| `U56` | Umbrella | Enemy aircraft come | Anti-aircraft guns spread out so that all are covered |
| `U57` | Leapfrog | Moving where enemies may be | Half moves, half stands ready to fire, then they swap |
| `U58` | Check first | Town, wood or bridge on the way | Soldiers look before the tanks drive in |
| `U59` | Mines | One of them hits a mine | All stop, back out in their own tracks, engineers clear a lane |
| `U60` | Share targets | More guns than targets need | Each shoots what it is best against, without wasting shots |
| `U61` | Move after firing | Artillery has fired | It shifts before the answer comes |
| `U62` | Cover a retreat | Ordered back while in a fight | Slow and wounded first, the rest hold and lay smoke |

In the game since `U53` (`src/ecs/teams/ShieldEachOther.js`, numbers under `shield` in `rules.json`): members look at the enemy in sight that costs them most. Against soldiers' weapons whoever loses least goes in front; against tanks everybody fights who can, and only engineers, trucks, anti-aircraft and long-range guns go behind. Against mortars and other shells in an arc they stand two tiles apart instead. Nobody goes further than three tiles from where they stood, places change once in ten seconds at most, and on the way somewhere those behind only slow down. While a team does this, a flat shot does half its damage to whoever has a vehicle of the team in front of them. An order to attack somebody, a convoy and scouting come first.

In the game since `U54` (`src/ecs/teams/ThickSide.js`, numbers under `thickSide` in `rules.json`): a standing tank with a turret turns its hull so that the guns in reach do it the least harm, with two guns to the angle that saves most. A gun counts when a hit costs at least 2% of the tank's health, so rifles don't make tanks fidget. Sent away from such a gun, a tank compares the shots it will take on each way, where it will be then and how its hull will point, and drives backwards at 0.7 of its speed if that costs less. It turns round after 8 tiles, or once nobody in the team sees the gun or has just been hit by it. A tank close to cover, or facing away already, just drives off. Crews in panic don't take part. In 20 staged retreats, each with 40 rolls of the dice, tanks lost about a fifth less to rockets and an eighth less to tanks; against a heavy gun with a long reload it makes no difference.

In the game since `U55` (`src/ecs/teams/TakeTurns.js`, numbers under `takeTurns` in `rules.json`): whoever has less than 40% of its health and is in reach of the enemy changes places with the healthiest one of the same job behind it, if that one has at least 25 points of a hundred more and fewer guns reach its place. The healthy one drives up beside it first, or waits behind the gap in a close row. Below 20% a unit goes out of reach of every enemy in sight, or to a repair vehicle or bay within 15 tiles, and comes back at 80%. Soldiers do both only with a doctor within 10 tiles. At most a third of a team is leaving at any time, so a pair never does it, and nobody leaves while the enemy they were sent against has a quarter of its health or less. `repair` in the team's list of switches stops them from driving off to be mended. This one may run beside shielding each other, since only the few who are on a turn take part. Repair vehicles now mend one standing vehicle near them at a time, for the same materials as a repair bay. In four kinds of staged fights, 30 times each, a fifth more units survived and as many fights were won.

In the game since `U56` (`src/ecs/teams/Umbrella.js`, numbers under `umbrella` in `rules.json`): once an enemy aircraft is seen within 40 tiles of the team, or only heard within 20, each anti-aircraft gun drives to where it covers the most that no other gun covers, and the most valuable third counts half again with a second gun. A gun covers as far as its range less the range of the aircraft, so guns stand nearer to the others when rockets come than when bombs do. If an aircraft attacks already and no gun reaches it, one goes there. Whoever stays uncovered closes up under a gun, and under bombs all but the guns scatter two and a half tiles apart. Guns take different aircraft unless one gun can't bring its own down as it passes. After 15 quiet seconds everybody goes back. On the march guns keep even distances along the column all the time, beside anything else that the team does; with aircraft near, the others slow down to three quarters for a gun that is behind. Soldiers with rockets count as cover but stay where they are. In four kinds of staged raids, 20 times each, teams with two or more guns lost half as much; a single gun makes no difference to what is lost.

In the game since `U60` (`src/ecs/teams/ShareTargets.js`, numbers under `shareTargets` in `rules.json`): twice a second a team looks at the twelve nearest armed enemies that it reaches. First comes the one whose end costs the enemy most for the damage that it still takes: its danger times its price, over the health that is left once the shells in the air have landed. It gets guns until their next shots are a tenth more than enough, then the next one does. A gun goes only where it does at least half of what it would do to its best target; that alone made most of the difference, since tanks no longer shoot at riflemen while there are tanks. An enemy with more than 60% of all the danger gets everybody. Spare guns go on with whoever lacks most, and everybody stays on a target for two seconds. What the player sent one of them against is the aim of all whom it is in reach of. Nobody moves for any of this. Computer players share their targets out by the same rules in place of their older focus fire (`AI09`). In 40 fights each of three kinds between equal teams, the team that shares won 116 of 120, and 82 without it; shots at somebody whom the shells in the air destroy anyway fell by 40%.

In the game since `U57` (`src/ecs/teams/Leapfrog.js`, numbers under `leapfrog` in `rules.json`): each side remembers for three minutes where its teams saw an armed enemy, or were hit by one that they didn't see. When the next 8 tiles of a team's way come within 4 tiles of such an enemy's reach, one half stands and the other drives 6.5 tiles, from a little behind it to a little ahead, and then they swap. The halves are split left and right, so that they can pass each other, and share out what can shoot at tanks; loaded carriers stand first. It lasts for 40% of the time that the rest of the way takes, so that nobody comes more than a quarter later. In contact whoever has an enemy in range stands and shoots while the others come up, if the team would win against those it sees and two more; otherwise all drive on. With an order to attack nobody waits any more then. In 20 staged ambushes of each of eight kinds, teams lost 23% less over all: mixed teams of tanks and soldiers lost 55 to 85% less, teams of one kind about as much as before.

In the game since `U62` (`src/ecs/teams/Retreat.js`, numbers under `retreat` in `rules.json`): an order that leads away from enemies who reach the team is a retreat. Smoke comes first. A Smoke Truck lays its screen; without one each tank has a small puff, 2 tiles across for 6 seconds and ready again after a minute, which goes to a hurt comrade or a soldier beside it before the tank itself. Trucks, loaded carriers, the hurt and the slow drive at once. The fit go back by halves, one standing for 2.5 seconds while the other drives, but only if they would win that fight, and only while an enemy can still aim at them. Soldiers within 4 tiles of a carrier of their team get in, and it waits up to 5 seconds; whoever doesn't make it walks on. The same order a second time, within 3 tiles of the same place, means run: everybody at once, at their own full speed. Enemies who give chase by themselves stop before a wall of smoke and go on to where they last saw somebody once it is gone. In 20 staged retreats of six tanks from four or eight main tanks that give chase, 85 of 120 came home, and 49 without it.

Computer players use it too since `AI60` (`src/ai/tactics/recovery.js` and `AttackWavePlanner.js`): a wave that is losing becomes one team and goes home together, Easy late and Brutal early (`retreatOddsRatio` and `retreatLossRatio` in `AIDifficulty.js`). For four minutes it remembers how strong the enemy was where it lost, and attacks there, or past there, only when it is clearly stronger; until then it picks another target or waits. A wounded unit gets behind its comrades instead of driving home alone, and between attacks hurt vehicles go to the repair bay. `scripts/ai/level-ladder.mjs` counts the units that fall alone.

In the game since `U59` (`src/ecs/teams/Mines.js` and `src/ecs/combat/MineSystem.js`, numbers under `mines` in `rules.json`): where a vehicle hits a mine, its side puts up a sign. Ways of ground vehicles lead around it, 2.5 tiles and more with other blasts near, as long as that is at most twice as far or 20 tiles. Everybody in the team stops, and the vehicles within 8 tiles back out about 6 tiles in their own tracks; whoever has the place behind it, or is more than half through under fire, goes on. An engineer or a tank with a plow then clears a lane through the sign, marked with small flags, longer while more mines show ahead. Without one the healthiest vehicle leads around the place. Both times the others follow in its tracks, so one more mine hits one and not five. If the only way leads through, a player's team waits and a notice says so; the same order again sends it through. A computer player's team drives on. A sign goes once somebody who finds mines stands there and sees none. They know only of blasts and of mines that somebody sees. In 64 staged drives of five vehicles over four kinds of minefields 30 of 320 were lost, and 89 without it.

In the game since `U58` (`src/ecs/teams/CheckFirst.js`, numbers under `check` in `rules.json`): the front of a team looks 12 tiles along its way for houses, trees or rock on both sides, and for bridges. Where nobody of its side was within three minutes, the vehicles stop 6 tiles before it. Up to four soldiers go in, two near the way in and two 5 tiles further, or over the whole bridge; if nobody is on foot they get out of a carrier and in again afterwards. At a bridge an engineer goes too and clears the mines. When all have looked for a second the others come, over a bridge one vehicle at a time. Whoever they find is put on the map of the side for the scouts' two minutes, and the vehicles shoot from the edge and don't drive in among them. Without soldiers a light car goes, though not over a bridge, and with neither all drive at 85% of their speed with their guns to both sides. Vehicles wait half a minute at most, and at a bridge as long again to get over it. Nobody checks near own buildings, in towns with a trust of 50 or more, or on `Fast`. In 72 staged ambushes of teams with three or four tanks and four soldiers, 32 tanks were lost instead of 60. The soldiers pay for it: 108 fell instead of 37, and all losses together cost 29% less. Teams without soldiers lose about as many as before.

Rules for all ten:

1. **The player's order always wins.** They choose how to carry it out, never where to go or whom to attack. `Hold position` keeps everybody where they stand, and only turning and sharing targets go on.
2. **Never slower than it is worth.** A move takes at most a quarter longer than without teamwork, except to get out of a minefield and to check a place first, which has limits of its own. The team's card has `Careful` (standard) and `Fast`, and `Fast` leaves out leapfrog and checking first.
3. **One at a time.** When two apply, the first in this order wins: mines, retreat, umbrella, shield, turns at the front, check first, leapfrog. Taking turns may run beside shielding. Thick side, sharing targets and moving after firing go along with any of them.
4. **Only what they know.** They react to what their own side sees or was just hit by, never to what is hidden.
5. **A switch for each** in the settings and on the team's card, all on at the start.
6. The roll comes from the match's own random numbers, once for each situation and not once a step, so replays and online matches stay the same.

## 5. The parade (`U52`)

- **When.** All of a team have stood idle for a minute, no enemy has been seen near and nobody has been shot at for a minute. Units on `Hold position`, on guard or in a building aren't idle. Teams of two only practise together, without a parade.
- **Where.** On open ground within about 10 tiles, never on roads, rails, runways, fields, building plots or in front of a factory or refinery. With no room, they line up where they stand. The parade makes way for everybody.
- **What.** They fall in by kind and size in rows, the highest rank in front. Then in turns: attention, inspection, turns, a lap in step, presenting arms, standing at ease. Tanks line up track to track, turn their turrets together and dip the guns. Aircraft crews stand in front of their machines. Ships' crews line the rail. After about five minutes there is a break with the pastimes of `U35`, then it starts again.
- **When it ends.** At any order, shot, alarm or enemy, within a quarter of a second. It never delays an order.
- **What it costs.** No fuel worth counting: vehicles drive only to fall in. At night tired units sleep instead (`U20`). In rain and snow it goes on, in smog or gas it doesn't.
- **What the player sees.** A thin bar on the card fills up, and a small stripe shows the level. `Parade` on the card starts one at once, and a switch turns the automatic one off.
- A row of soldiers in the open is a fine target. A surprise shell or bomb on a parade hurts as much as it would anyone who stands close together.

## 6. Computer players (`AI51`)

They make teams, give the same orders, hold parades and use all ten under the same rules. Their level decides how well: Easy makes few teams and switches some behaviours off, Hard and Brutal drill their reserves before an attack. Nobody gets teamwork for free. By style (`AI45`), the Architect parades most and the Messy one hardly ever.
