# Unit emotions

How units feel fear, anger, pride and loyalty, and what they do about it. Jobs EM01 to EM08, GU-MOOD and AU08 build it.

**Decisions this page follows**

| Question | Markus's answer | What it means here |
|---|---|---|
| Full emotions (26 Dec 2026) | "Units feel fear, anger, pride and loyalty, and act on them." | Four feelings for each unit, not one morale bar. |
| Q64 May units disobey? | Only when they panic | Panic is the only state that ignores an order, and it ends by itself within 8 seconds. |
| Q65 How do feelings show? | Coloured ring on the ground | One ring at a time, only while a feeling is strong. |
| Q27 Veterancy | Five ranks | Rank makes a unit steadier and prouder. |
| Q32 Netcode | Deterministic lockstep | Whole numbers and simulation time only. |

## 1. How it works

```mermaid
flowchart LR
  A[Something happens<br>a hit, a kill, a friend dies] --> B{Which goal<br>does it help or hurt?}
  B --> C[Fear, anger, pride<br>or loyalty changes]
  C --> D[Steady: small bonus<br>or penalty]
  C --> E[Fear passes the<br>panic line]
  E --> F[Runs for cover<br>8 s at most]
  F --> G[Obeys again and carries<br>out the last order]
  G --> C
  C --> H[Fades back with time]
```

The idea comes from [Gamygdala](https://ii.tudelft.nl/~joostb/gamygdala/): a unit has goals, and an event is felt as strongly as it matters to a goal. A unit has four goals: stay alive, keep its comrades alive, win, and serve its side.

**We write our own code and don't use the package.** Gamygdala fades feelings by the computer's clock (`Date.now()`) and `Math.pow`, so two players' games would drift apart. For each event it also loops over every unit, and again over every unit for each owner of the goal. It isn't on npm either.

## 2. The four feelings

Each is a whole number from 0 to 1000. Fear, anger and pride are strong from 600, loyalty from 900. Strong feelings show on screen.

| Feeling | Rises when | Falls when | Fades | What the unit does |
|---|---|---|---|---|
| **Fear** | It is hit, outnumbered, sees a friend die or a friend panics | It makes a kill, is repaired, or friends are near | In seconds | From 400: fires 15% slower. Past the panic line: runs. |
| **Anger** | A friend dies near it, or its base is hit | Time passes | In about 20 s | Strong: fires 15% faster. With no order, it chases to the edge of what its stance allows. |
| **Pride** | It makes a kill, gains a rank, or sees enemies run | Time passes, slowly | In a minute or so | Strong: 10% more damage, and fear grows 25% slower. |
| **Loyalty** | It is repaired, serves near its headquarters, wins a mission | Its own side hits it, the headquarters is lost, or food runs out | Doesn't fade | Raises the panic line. |

Limits that keep it fair:

- Angry, proud and loyal units always obey. Nobody deserts or changes sides, whatever their loyalty.
- Feelings and rank together never change damage or rate of fire by more than 25% each way.
- Feelings never change speed, range, sight or cost.
- The player's side, AI sides and every faction use the same rules.

Markus chose the ring on the ground (Q65), row B in the picture:

| Feeling | Ring |
|---|---|
| Panic | Violet, dashed |
| Anger | Red, spiked |
| Pride | Gold, double |
| Loyalty | Blue, with four ticks |

A unit shows one ring at a time, the first in this list. It sits outside the white selection ring, so both can show at once.

![Three ways to show feelings: a badge above the unit, a ring on the ground, or body language only](how-feelings-show.png)

## 3. Panic

- **Panic line:** 650 + loyalty × 0.3, so 830 for a new unit (loyalty 600), 950 at full loyalty and 650 at none.
- **Where it runs:** to the nearest own building or group of four calm friends within 12 tiles that is farther from the enemy. With neither, straight away from the enemy. Aircraft fly home and harvesters drive to the refinery.
- **Cornered:** a unit that can't get away stays and fights.
- **How long:** it ends on reaching cover, or after 8 seconds. Fear drops to 450 and the unit can't panic again for 20 seconds.
- **Orders:** an order given during panic is kept, and the unit carries out the latest one when it recovers. The unit's panel says so.
- **Spread:** a unit that starts to panic adds 20 fear to friends within 4 tiles, once. It is small on purpose: at 150 the test battles turned into whole armies running.

## 4. Who feels

| Unit | Feels? |
|---|---|
| Infantry and vehicles with a crew, including harvesters and builders | Yes |
| Commandos and hero units | Yes, but they never panic |
| Aircraft | Yes, panic sends them home |
| Units inside a transport | On hold until they get out |
| Buildings, mines, unpacked rigs, walls, wild creatures | No |

Each unit also has a steady nerve of 90% to 110%, worked out from its id, so a squad doesn't break in the same instant.

## 5. Starting numbers

These go in `public/assets/data/emotions.json`. "Step" is the emotion turn, every 0.5 seconds of game time for each unit.

| Name | Value | | Name | Value |
|---|---|---|---|---|
| Hit | 900 fear × share of full health lost | | Resting pride | 200 |
| Friend dies within 6 tiles | 50 fear, 90 anger | | Starting loyalty | 600 |
| Friend starts to panic within 4 tiles | 20 fear | | Fear fades per step | 30, or 10 with enemies near |
| Own kill | 120 pride, −80 fear | | Anger fades per step | 20 |
| Outnumbered, per step | 45 × (enemies − friends) ÷ all, by health, within 7 tiles, if positive | | Pride moves to rest per step | 6 |
| Each calm friend near, up to 4 | −12 fear per step, half that with enemies near | | Rank | +20 loyalty and +40 resting pride each |

### What a test model showed

A small battle model (rifles and tanks, 200 battles for each line, 20 for the last) ran these numbers with emotions off and on. It leaves out terrain, ranks, anger from bases, loyalty changes and orders, so the real game needs its own test (EM08).

| Battle | First side wins, off → on | Length, off → on | Units that panic | Largest share of a side running at once (average) | Fighting time lost |
|---|---|---|---|---|---|
| 20 rifles against 20 | 51% → 50% | 18 → 24 s | 20% | 30% | 8% |
| 20 rifles against 26 | 0% → 0% | 14 → 21 s | 20% | 42% | 8% |
| 10 tanks against 10 | 50% → 52% | 33 → 37 s | 8% | 16% | 2% |
| 10 rifles and 6 tanks each | 52% → 53% | 34 → 39 s | 11% | 12% | 4% |
| 20 fully loyal against 20 barely loyal | 51% → 72% | 18 → 24 s | 27% | 41% | 10% |
| 100 rifles against 100 | 45% → 30% (20 battles, too few to tell) | 32 → 42 s | 30% | 26% | 8% |

Fair fights stay fair and the stronger side still wins. Loyalty matters. No unit panicked twice, but these battles were too short to test that well.

**Targets for the real game:** equal armies stay within 45% to 55% wins; at most a third of a side runs at once in an equal fight; at most 10% of fighting time is lost to panic.

## 6. Rules for the code

- Whole numbers only. No `Math.random`, `Date.now` or `Math.pow`. Times are in milliseconds of simulation time, because the tick rate can change.
- Events of a turn are collected first and applied at the end, sorted by unit id, so the order in which units are stored never matters.
- Each unit thinks every 0.5 seconds, spread over the turns by its id. Neighbours come from the combat map grid (`TargetGrid`), which needs a lookup for friends as well as enemies. In a plain Node test this typically took about 0.2 ms a turn for 1,000 units on a 60 x 60 tile field and 0.4 ms packed into 30 x 30.
- Feelings, panic time and the last order go into `hashSimState`, the save file and the replay.
- Combat asks one function for a unit's damage and rate of fire. Rank and feelings are both added there.
- Drawing and sound only read feelings. They never change them.
