# AI models that command groups of units

Markus, 3 January 2027: "I want to be able to give the ai model control of a group of units and general commands like: harrass the enemy base, harrass the enemy resource collection, patrol my base, set up an ambush. Think of 20 other command types to have built into testing. These all need to be included in version 1.0 of the game." And: "This was the original point of the game."

## How it works

**The model is the commander, not the driver.** It reads what the player typed and what the side can see, and picks one of 24 commands, a place or a target, and how bold to be. The game carries the command out: routes, targets, pulling back, coming again. Every few seconds, and when something important happens, the model looks again and may change the plan.

1. The player picks units and opens **AI command** (the wide button on the unit card, or `F7`). They click one of the 24 commands, or type what they want: "keep their trucks busy in the north, but don't lose the tanks".
2. Typed words go to the chosen model with a short report of the situation. The answer is a command from the list, never free code. Without a model, the game looks for known words itself.
3. The order goes through the same command system as a click. So saves, replays and matches online work, although two answers of a model are never the same.
4. The group says what it is doing and why, in one line. Any order of the player's own takes those units back at once.

A group keeps going when the model is slow, wrong, or gone. Nothing in a match waits for it.

## Other ways, and why not

| Way | For | Against |
|---|---|---|
| **A model picks commands, the game carries them out** (chosen) | Works without a model and on phones. Each command can be tested. A slow answer does no harm. | A model can only do what the 24 commands allow. |
| A model steers every unit itself | The most freedom. | An answer takes from half a second to several seconds, and a fight needs several decisions a second. Costs grow with every unit. Nothing can be tested or replayed. Studies with StarCraft II found models weak at steering single units, and gave them group commands instead. |
| A model writes a small script for each order | More freedom than a list. | Runs code from outside inside the game. Hard to keep safe and the same on both computers of an online match. |
| A trained neural network drives the group | Fast, no server. | Needs long training for each command, and can't read what the player types. It fits single units later (rows ML01 to ML08). |

Studies: [SwarmBrain](https://arxiv.org/pdf/2401.17749), [TextStarCraft II](https://arxiv.org/pdf/2312.11865), [Adaptive Command](https://arxiv.org/abs/2508.16580).

## The 24 commands

"Needs" is what the player or the model has to point at; without it the game picks the best place that the side knows of. All of them know only what the side has seen. Every one has a test in which units do it in a small match.

| # | Command | Id | Needs | What the group does | Test |
|---|---|---|---|---|---|
| 1 | Harass the enemy base | `harass_base` | - | Hits what stands at the edge far from guns, leaves when the defenders come, rests, comes again elsewhere | A building loses health; the group leaves before half of it is lost, and comes again |
| 2 | Harass their resource collection | `harass_harvest` | - | Hunts harvesters, mine trucks and mines; avoids guns and stronger groups | The harvester is hit, the tank beside it is not chosen |
| 3 | Patrol my base | `patrol_base` | - | Drives round the buildings and answers every alarm in them | Passes all sides of the base; meets an intruder; goes back to its round |
| 4 | Set up an ambush | `ambush` | place | Waits beside the way with guns silent until enough enemies are close, then all fire at once | No shot at the first one; all shoot once the group is in the trap |
| 5 | Hold a place | `hold_place` | place | Spreads out around it, fights there and never chases far | Nobody ends further away than the limit |
| 6 | Escort | `escort` | own unit | Drives with it and fights what comes near; takes the next truck when it is gone | Stays near a truck that drives; ends with a report when it is lost |
| 7 | Scout and report | `scout` | place | Looks at all the ground there, avoids guns, tells what it found | Ends with a report that names the enemies it saw |
| 8 | Cut their supply lines | `cut_supply` | - | Breaks pylons, substations, rails, pipelines and supply trucks outside the base | The pylon outside falls before the factory inside is touched |
| 9 | Hit and run | `hit_and_run` | target | Strikes for a few seconds, drives out of reach, comes back | At least two strikes with a way out between them |
| 10 | Feint | `feint` | - | Shows itself and shoots from far, draws defenders away, gives ground in front of them | Defenders leave their place; the group loses nobody to them |
| 11 | Flank | `flank` | target | Drives round and attacks from the side or from behind | Comes in from a side that isn't the straight way |
| 12 | Besiege | `siege` | target | Long guns shoot from as far as they reach, the rest stand in front of them | Guns stay out of reach of the defences; the building falls |
| 13 | Protect my resource collection | `guard_harvest` | - | Stands by the trucks and mines most in danger and answers raids | The raider at the mine is met |
| 14 | Block a road or bridge | `block_way` | place | Closes the narrowest spot near the place across its whole width | Stands across the gap; an enemy column is stopped there |
| 15 | Hunt a kind of unit | `hunt` | kind | Looks for artillery, tanks, soldiers, aircraft, ships or trucks and goes past others | The artillery is attacked, the tank is passed by |
| 16 | Come to the rescue | `rescue` | - | Goes where own units or buildings are being shot at, the worst place first | Reaches the building under fire |
| 17 | Cover a retreat | `cover_retreat` | - | Stands between the enemy and the units that leave, and leaves last | Stays nearer to the enemy than those who leave, then follows |
| 18 | Fall back in steps | `fall_back` | place | One half stops and shoots while the other drives, in turn, until home | Both halves take turns; all get home |
| 19 | Capture a building | `capture` | target | Fighters clear the way, engineers follow and take it | The guard dies first, then the building changes hands |
| 20 | Clear the way | `clear_way` | place | Goes ahead slowly and destroys every enemy on both sides of the way; mine clearers clear mines | The two posts beside the road are gone on arrival |
| 21 | Shadow an army | `shadow` | - | Follows at the edge of sight, never fights, reports where it goes | Keeps its distance while the army drives, and isn't drawn in |
| 22 | Air cover | `air_cover` | place or own unit | Anti-aircraft guns spread out over it and ignore bait on the ground | A plane is shot at; the group doesn't chase a car |
| 23 | Take and hold ground | `take_ground` | place | Attacks together, clears it, then digs in | Defenders are gone and the group stands there |
| 24 | Test their defences | `probe` | - | Nears the base from several sides, notes the guns, leaves at the first hit, names the weakest side | At least three sides visited; the report names the open one |

Three settings go with every command: **how bold** (careful, normal, all in: at which losses it pulls back), **when it ends** (until told otherwise, once, or after some minutes), and **where**.

## The models

| Where | For whom | What it needs |
|---|---|---|
| Ollama on the same computer | Free, private, no internet | Ollama and a model. Small models that answer with a fixed form do: start with `qwen3.5:9b` on a graphics card with 8 GB, `qwen3.5:4b` on less. The web version also needs the address of the game in `OLLAMA_ORIGINS`, and Chrome asks once whether the game may reach programs on this computer. |
| Claude (Anthropic) | The best understanding of free words | The player's own key. They pay Anthropic for each answer. |
| OpenAI or OpenRouter | The same | The player's own key |
| None | Phones, or no wish for it | Nothing. All 24 commands work from their buttons and from plain words. |

- A key stays on the player's computer. It never goes into a save, a replay, a problem report or a log, and only to the one service it belongs to.
- The game counts answers in each match and stops at the player's limit (200 to begin with). It shows how many it used.
- Nothing is sent anywhere until the player picks a service under Settings, AI models.
- The page may now reach Ollama (this computer, or port 11434 at home) and the three online services. That list stands in the security rule (CSP) of `index.html` and `deployment/nginx/nginx.conf`; every other address stays blocked.
- The model gets only what the side can see: no names, no files, nothing else from the computer.
- An answer may only name units of that group, one of the 24 commands, and a place on the map. Anything else is thrown away, and the group carries on.

### How well they understand

`scripts/ai/bench-commander.mjs` sends ten wordings of each command, with slips and slang, and counts. The goal is 9 of 10 right, and half the answers within 3 seconds.

| Who reads | Right | Half within |
|---|---|---|
| The game's own list of words, no model | 231 of 240 (96%); tuned on these same wordings, so new ones will do worse | at once |
| `qwen3.5:4b` in Ollama, one wording of each command, without a graphics card | 24 of 24 | 33 s, the slowest 76 s |

Still to do for row LC07: a run on a computer with a graphics card, a second Ollama model, and one online model.

## The adviser

`F7` with no fighters picked, or the button with the radio in the build menu, opens the base adviser. It names up to three steps that are worth taking now, each with its reason and a button that does it: a power plant before the lights go out, a mine for a metal that runs short, guns when enemies come. The game finds these steps by rules, at once and without a model. With a model connected, the player can also ask in their own words. The model gets the same facts as text and answers in at most 50 words, with up to three steps of its own. Only a step that can be done at that moment gets a button; anything else is left out. Without an answer the game's own steps show, and a line says why.

## A model that leads an opponent

"AI model leads an opponent" in the skirmish setup. The model sets the plan of the first computer opponent, one minute into the match and then every minute and a half: attack early, as usual or wait; what to prepare for; raids on trucks or on the base. The computer player does the rest as always.

- It reads only what that side sees, and its stores.
- A slow or silent model changes nothing: the last plan goes on, and the player is told.
- The plan is a command like any other, so a replay has it and needs no model. Answers count towards the player's limit.
- The screen after the match says how often the plan changed, and the last reason.

## Opponents that learn

On by default, with a switch in the skirmish setup. After each match of four minutes or more the game keeps a few numbers about the player, on this computer only: how much of the army flies, walks or is armoured, when the first attack came, and how well trucks far from home are guarded. New matches weigh at least 30%.

From the third match on, opponents prepare:

| What stands out | What they do |
|---|---|
| Many aircraft | Radar early, and up to four more anti-aircraft guns before the first plane is seen |
| Many soldiers, light vehicles or heavy tanks | A quarter of the army counters them from the start |
| Early attacks | More guns, and bigger attack waves that come later |
| Late attacks | Smaller waves that come earlier |
| Trucks without guards | Three fast units raid them |

Easy opponents don't use any of it, normal ones only what stands out most. What they see during the match still counts for more. The setup screen says what they know and has a button to forget it; the screen after the match says what they learned. Where attacks come from is not learned: every map is another one, so the last direction says nothing about the next.

Measured with `scripts/ai/learning-trial.mjs`: twenty matches against an easy computer player who also gets two strike planes every two minutes from minute 12. A normal opponent plays each match twice, as it is and with what it learned. In the 18 matches where it had learned something:

| | As it is | After learning |
|---|---|---|
| Anti-aircraft guns | 2.0 | 3.9 |
| Planes shot down | 42 of 102 (41%) | 75 of 124 (60%) |
| Won | 5 | 6 |
| Lost | 13 | 10 |
| Not decided after 28 minutes | 0 | 2 |

So it prepares clearly better against planes. Three matches ended better for it and none went from a win to a loss, but one more win in 18 is no proof that it wins more often: soldiers and tanks on the ground decide most of these matches.

## AI features of the original plan

The original plan (the SDLC of August 2025) had these. Checked against the game and the queue on 3 January 2027.

| Feature then | Today | Row |
|---|---|---|
| Units get goals and decide themselves how | In the game: the 24 commands, beside stances, patrols, escorts, scouting and teams | LC01 to LC06 |
| Ollama helps with the base: what to build next | In the game: the adviser | LL01 to LL05 |
| A model plays a computer opponent | In the game: a model sets its plan | LL06 |
| **Opponents that learn the player's strategies** | Was forgotten. In the game now | LC10 |
| **Maps of danger and influence that units plan with** | **Forgotten: no row had it** | LC11 |
| **Win rate against people** ("wins 40% or more") | **Forgotten.** Levels are only measured against each other | LC12 |
| Units that learn during a match, and show it | Planned, not built. The old learning code isn't used | ML01 to ML08 |
| Goal planning (GOAP) | Left out on purpose: the 24 commands and behaviour trees do the same and are easier to test | - |
| Personalities, levels | Levels are in the game, six styles are planned | AI45 to AI47 |
| Behaviour trees, moving as a flock | In the game | - |
| Maps made with machine learning | Left out on purpose: maps come from rules and a checker, and the old map judge used random numbers that were never trained | - |
