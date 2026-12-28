# Lessons from badly reviewed strategy games

Asked for by Markus on 28 December 2026: what reviewers and players mark down in games like ours, why it happens, and what we do about it. Read on that day: reviews, player reviews and forum threads of 26 real-time strategy games.

**How to read the counts.** The number is how many of the 26 games were marked down for it on the pages read. It is a reading list, not a survey: some games had five pages, some one, and VaporLens pages are automatic summaries of Steam reviews. The causes are our own conclusion from the complaints and from our code; the makers of those games did not state them.

## Complaint, cause and row

| Complaint | Games | Likely cause | In our game | Rows there before | New rows |
|---|---|---|---|---|---|
| Units get lost, stuck or in each other's way | 12 | Every unit plans alone, on a map that doesn't know the others. Narrow places and crowds show it. | Mostly built, still being worked on | U03, U06, U45 | none needed |
| Computer players weak, predictable or cheating | 12 | One script for everybody, and higher levels get extra goods in place of better play, without saying so. | Styles and stronger armies are queued. Brutal's extra goods are not mentioned in the setup, and a beaten computer player never gives up. | AI41, AI42, AI45, QA20 | AI52, GM38 |
| Sides or units look and play alike | 11 | Sides are the same list with other paint, and each picture is judged by itself, never thirty together from far away. | Our three sides have gaps on purpose. Nobody has tested the crowd at the widest zoom. | UR98, UR104 | QA23 |
| Too little in it, or promised things missing | 10 | Sold before the basics were done, with functions shown that never came or old ones taken out. | Plenty is planned. Nothing checks that what menus and texts promise works. | UI33, QA09 | QA24, QA26 |
| Crashes, broken saves, matches out of step | 8 | Long matches are hardly ever tested, and one error takes the whole match with it. | Measured: one error freezes our match for good, with no message. | UI20, R05, QA07, QA08 | E12 |
| Campaigns dull, unfair or cut short | 8 | Missions are written without rules: ambushes nobody could see coming, no save on the way, an end that comes by itself. | Not built yet, so the rules can come first. | CM03, CM11, CM13, QA11 | CM14 |
| Orders slow, lost or ignored | 7 | Input and units are not tested under load: a click is lost, a unit finishes what it is doing first, or it reacts only inside its own reach. | Measured: our tanks stand still and die when shot from out of reach. Some refused orders give no reason. A hidden tab stops the match without a word. | U07, U08, UI12 | U63, UI58, E13, QA22 |
| Slow with many units, long loading | 6 | Measured on fast computers with small armies. | Budgets, graphics levels and long tests are queued. | P10, QA08 | none needed |
| One best plan, or a slow grind | 6 | Figures set by feeling, not by matches played by the hundred. | Balance and match length tests are queued. Decided matches still drag on. | QA03, QA06, EC59 | GM38 |
| Not explained, or too much at once | 5 | Rules are kept in the code and texts in another place, and every system is there from the first minute. | We have many systems, and no list of what each effect on a unit does. | UI04, UI14, UI31 | UI59, QA25 |
| Always online, no saving or no pause | 4 | Playing alone was built on top of the online game. | Ours runs alone in the browser and can be paused. Saving during a match is queued. | UI20, R07 | QA24 |
| Keys, zoom or groups can't be set | 4 | Controls left for last. | Keys can be changed already; more settings are queued. | UI12, UI29, U05 | none needed |
| Sound tiring, wrong or poor | 4 | Sounds are judged one by one, not in a big battle. | A limiter is built in and warnings are queued. | AU05, UI05 | QA26 |

## Measured in our game (28 December 2026, master f4cfe2e)

- **Shot at from out of reach.** Three idle main tanks (reach 5) with one enemy gun (reach 8, 7.5 tiles away), with the systems and data of a match. After 10 seconds the first tank was at 342 of 450, after 60 seconds it was gone, after 120 seconds the second too. None moved or fired, and the gun was unharmed. Row U63.
- **One error ends the match.** An exception in the third step stopped `GameLoop` for good, with a line in the console and nothing on the screen. Row E12.
- **Checked and not a fault:** in a trial of ten tanks against ten, the shots were spread over at least six targets, so there is no row for wasted fire (U60 covers teams).

## Which games

| Complaint | Games marked down for it |
|---|---|
| Units get lost, stuck or in each other's way | Tempest Rising, Stormgate, Rusted Warfare, Age of Darkness, Ashes of the Singularity 2, C&C Remastered, Dying Breed, Crossfire: Legion, Five Nations, Homeworld 3, Supreme Commander 2, Terminator: Dark Fate |
| Computer players weak, predictable or cheating | Tempest Rising, Command & Conquer 4, Company of Heroes 3, Rusted Warfare, Age of Darkness, Broken Arrow, 8-Bit Armies, Crossfire: Legion, Homeworld 3, Supreme Commander 2, Terminator: Dark Fate, Age of Empires III |
| Sides or units look and play alike | Tempest Rising, Stormgate, Age of Darkness, Ashes of the Singularity 2, Ashes of the Singularity, Dying Breed, 8-Bit Armies, Homeworld 3, Act of Aggression, Age of Empires IV, Grey Goo |
| Too little in it, or promised things missing | Tempest Rising, Stormgate, Command & Conquer 4, Company of Heroes 3, Industrial Annihilation, Dying Breed, 8-Bit Armies, Crossfire: Legion, Warcraft III: Reforged, Empire of the Ants |
| Crashes, broken saves, matches out of step | Tempest Rising, Company of Heroes 3, Rusted Warfare, Age of Darkness, C&C Remastered, Crossfire: Legion, Five Nations, Age of Empires III |
| Campaigns dull, unfair or cut short | Age of Darkness, Ashes of the Singularity 2, Starship Troopers, 8-Bit Armies, Homeworld 3, Act of Aggression, Terminator: Dark Fate, Empire of the Ants |
| Orders slow, lost or ignored | Tempest Rising, Stormgate, Command & Conquer 4, Dying Breed, Warcraft III: Reforged, Act of Aggression, Age of Empires IV |
| Slow with many units, long loading | Tempest Rising, Age of Darkness, 8-Bit Armies, Five Nations, Terminator: Dark Fate, Age of Empires III |
| One best plan, or a slow grind | Dying Breed, Crossfire: Legion, Rusted Warfare, Ashes of the Singularity 2, Ashes of the Singularity, Dune: Spice Wars |
| Not explained, or too much at once | Stormgate, Company of Heroes 3, Rusted Warfare, Dune: Spice Wars, Age of Empires IV |
| Always online, no saving or no pause | Stormgate, Command & Conquer 4, Broken Arrow, Homeworld 3 |
| Keys, zoom or groups can't be set | Five Nations, Supreme Commander 2, Age of Empires IV, Command & Conquer 4 |
| Sound tiring, wrong or poor | Company of Heroes 3, Supreme Commander 2, Five Nations, Homeworld 3 |

## Pages read

- Tempest Rising: [vaporlens.app](https://vaporlens.app/app/1486920/tempest_rising.md), [pcgamesn.com](https://www.pcgamesn.com/tempest-rising/review), [game8.co](https://game8.co/articles/reviews/tempest-rising-review), [steamcommunity.com](https://steamcommunity.com/app/1486920/discussions/0/603028262347606554)
- Stormgate: [gamesradar.com](https://gamesradar.com/games/real-time-strategy/stormgate-review), [esportsinsider.com](https://esportsinsider.com/what-happened-to-stormgate), [gamepressure.com](https://www.gamepressure.com/newsroom/stormgates-poor-start-gamers-are-disappointed-with-the-rts-from-v/zb711b), [windowscentral.com](https://www.windowscentral.com/gaming/pc-gaming/stormgate-dev-blames-flop-industry-issues-reviews-suggest-otherwise), [steamcommunity.com](https://steamcommunity.com/id/aztraeuz/recommended/2012510/)
- Command & Conquer 4: [gamespot.com](https://gamespot.com/reviews/command-and-conquer-4-tiberian-twilight-review/1900-6253523/), [gamesradar.com](https://www.gamesradar.com/command-conquer-4-tiberian-twilight-review), [hardcoregaming101.net](https://www.hardcoregaming101.net/command-and-conquer-4-tiberian-twilight/), [videogamer.com](https://www.videogamer.com/reviews/command-and-conquer-4-tiberian-twilight-review)
- Company of Heroes 3: [gamepressure.com](https://www.gamepressure.com/newsroom/company-of-heroes-3-with-mixed-reviews-on-steam/z3517f), [gamepressure.com](https://www.gamepressure.com/newsroom/coh-3-taking-flak-players-returned-to-coh-2/za5669), [community.companyofheroes.com](https://community.companyofheroes.com/coh-franchise-home/company-of-heroes-3/forums/9-coh3-feedback/threads/3624-coh3-fun-game-good-performance-poor-art-direction-and-gui-decisions-for-a-launch-title), [pcgamer.com](https://www.pcgamer.com/games/strategy/relic-thought-company-of-heroes-3s-ambitious-dynamic-campaign-would-eventually-come-together-but-it-didnt-we-bit-off-more-than-we-could-chew/)
- Rusted Warfare: [vaporlens.app](https://vaporlens.app/app/647960/rusted_warfare_rts)
- Age of Darkness: [vaporlens.app](https://vaporlens.app/app/1426450/age_of_darkness_final_stand)
- Ashes of the Singularity 2: [pcgamer.com](https://www.pcgamer.com/games/rts/ashes-of-the-singularity-2-review/)
- Ashes of the Singularity: [gamespot.com](https://www.gamespot.com/reviews/ashes-of-the-singularity-review/1900-6416414/)
- Broken Arrow: [pcgamesn.com](https://www.pcgamesn.com/broken-arrow/cheaters-steam-ratings)
- Starship Troopers: [steamcommunity.com](https://steamcommunity.com/app/1202130/discussions/0/4334230950860681948)
- Industrial Annihilation: [pcgamer.com](https://pcgamer.com/games/rts/planetary-annihilation-successor-has-a-bumpy-landing-on-steam-and-the-backers-arent-happy-so-bare-bones-that-its-basically-an-asset-show-without-a-game)
- C&C Remastered: [vaporlens.app](https://vaporlens.app/app/1213210/command_conquer%E2%84%A2_remastered_collection)
- Dying Breed: [vaporlens.app](https://vaporlens.app/app/2088550/dying_breed)
- 8-Bit Armies: [vaporlens.app](https://vaporlens.app/app/427250/8_bit_armies)
- Crossfire: Legion: [vaporlens.app](https://vaporlens.app/app/1072190/crossfire_legion)
- Five Nations: [vaporlens.app](https://vaporlens.app/app/1565670/five_nations)
- Homeworld 3: [pcgamer.com](https://pcgamer.com/games/rts/homeworld-3-review), [siliconera.com](https://www.siliconera.com/review-homeworld-3-is-frustrating-yet-fascinating/), [steamcommunity.com](https://steamcommunity.com/app/1840080/discussions/0/4357873276729904824)
- Warcraft III: Reforged: [pcgamer.com](https://www.pcgamer.com/warcraft-3-reforged-controversy), [windowscentral.com](https://www.windowscentral.com/warcraft-iii-reforged-really-bad)
- Act of Aggression: [pcgamer.com](https://pcgamer.com/act-of-aggression-review), [gamingtrend.com](https://gamingtrend.com/feature/reviews/act-of-aggression-is-aggessively-mediocre)
- Supreme Commander 2: [gamespot.com](https://gamespot.com/reviews/supreme-commander-2-review/1900-6254130/)
- Dune: Spice Wars: [pcgamer.com](https://pcgamer.com/dune-spice-wars-review)
- Terminator: Dark Fate: [vaporlens.app](https://vaporlens.app/app/1839950/terminator_dark_fate_defiance)
- Empire of the Ants: [vaporlens.app](https://vaporlens.app/app/2287330/empire_of_the_ants)
- Age of Empires III: [vaporlens.app](https://vaporlens.app/app/933110/age_of_empires_iii_definitive_edition)
- Age of Empires IV: [forums.ageofempires.com](https://forums.ageofempires.com/t/qol-complaints-with-aoe4/179141), [forums.ageofempires.com](https://forums.ageofempires.com/t/the-top-reviews-on-steam-ask-for-more-zoom-and-increased-pop-cap/178212)
- Grey Goo: [pcgamer.com](https://www.pcgamer.com/grey-goo-review)
