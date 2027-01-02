# Vision

**Status: draft. Not in force until Markus approves it by merging the PR that adds it.** Only Markus changes this page. Reviews judge every PR against it (see [`work-queue/review-rules.md`](work-queue/review-rules.md)).

Command & Independent Thought is a classic base-building RTS in the browser, where you give units goals and they work out for themselves how to carry them out.

## What the game must become

| # | Goal | How to spot it in play |
|---|---|---|
| V1 | **Classic base-building RTS.** Harvest, build, produce, fight. | A player can go from a starting base to a won or lost match without being told how. |
| V2 | **Units think for themselves.** The player sets the goal; the unit decides how. | Given one order, units choose routes, targets and retreats without further clicks. |
| V3 | **Units get smarter during a match, and you can see it.** | An experienced unit acts differently from a new one, and a visible marker shows its level. |
| V4 | **AI models help command** (Ollama on the player's computer, or an online model). The player hands over a group with a general command, and can ask for advice on the base. | "Harass their trucks" is enough for a group to do it well, take losses into account and say what it is doing. The game still plays fully without a model. |
| V5 | **Skirmish and multiplayer.** | A match can be played against AI opponents and against other people. |
| V6 | **Modern comfort.** Sharp 2D graphics, zoom, fog of war, smooth with large armies. | Zooming stays sharp, hidden areas stay hidden, and big battles stay responsive. |
| V7 | **Cohesive classic RTS world.** Distinct factions, readable high-detail 3D-to-sprite art, and consistent audio. | All three factions read cleanly at gameplay zoom with cohesive military-industrial art and sound. |
| V8 | **A campaign on one growing map** (Markus, 26 Dec 2026). | Each mission doubles the map in the direction the story needs, and the base built before is still there. |

## When

Version 1.0 is the 1950s game: V1, V2, V4, V6, V7, V8 and the skirmish part of V5. V3, online play and the war of 2050 come after it. Markus put unit learning and multiplayer last on 23 December 2026, and on 2 January 2027 parked 2050 "until 1.0 is out". On 3 January 2027 he moved AI models that command groups of units into 1.0, with at least 24 commands: "This was the original point of the game" ([design](gameplay/ai-commands.md)). He also took in the adviser, a model that plays a computer opponent, and opponents that learn how you play; units that learn (V3) come right after 1.0. The same day: "i want this to end up being a AAA quality game".

## What it must never become

- A game where units need constant hand-holding, or where the AI plays the match for the player. Handing over a group is the player's choice each time, and one order takes it back.
- A set of demo pages. Features count only when they work in the real game.

## Not decided here

Setting, factions, camera, art style and the other open choices are question rows Q01-Q52 in the [work queue](work-queue/README.md). Until Markus answers one, a review must not treat any option, including the recommended one, as the vision.
