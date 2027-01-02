# What people say

> "you should be able to hear sentiment for all sorts of things from the radio in towns and by overhearing what people are saying. Soldiers should also have things to say when they are idle along the same lines. Please use gemini to generate the voices (i.e. use antigravity)" (Markus, 27 Dec 2026)

```mermaid
flowchart LR
  A[What happens<br>in the match] --> B[Opinions by topic<br>and mood VO01]
  B --> C[Radio in towns<br>WL10]
  B --> D[Townspeople you<br>overhear VO03]
  B --> E[Idle soldiers<br>VO04]
  F[Written lines<br>VO02] --> G[Voices made with Gemini<br>by Antigravity VO05, VO06]
  G --> C
  G --> D
  G --> E
```

## What they talk about

| Topic | On the radio | On the street | Idle soldiers |
|---|---|---|---|
| Food | "Bread is a penny dearer today, and nobody knows why." | "Three hours in the queue. For this!" | "Stew again. I think it's the same stew." |
| Light | "The lights on the harbour are back." | "Geneva's lamps are lovely. Have you seen the bill?" | "Dark tonight. I like it dark." |
| A side | "We put it to the UN officer. He said it was complicated." | "They built a wall through my cousin's garden." | "They wave at us now. Last month they threw cabbages." |
| Rescue | "The square is still singing." | "That tall one carried my mother out." | "Did you see her face? That was worth the walk." |
| Shelling | "The school is closed until there is a roof." | "I count the seconds after the whistle. You do too." | "Nobody told me there were houses there." |
| Dirt | "Doctors ask you to keep windows shut." | "I washed that sheet twice. Look at it." | "I cough, he coughs. The plant doesn't care." |
| Weather | "Sand by the evening, says the man on the roof." | "My knee says rain." | "Mud. Of course there's mud." |
| Battle | "Heavy fighting was heard in the north." | "They say forty tanks. My brother says four." | "I'm not scared. I just like this wall." |
| Prisoners | "They are fed and may write home." | "Somebody's sons, all the same." | "He showed me a photograph. Two girls." |
| Home | "A greeting from Leila to her brother in the third company." | "The goat ate the letter." | "It's plum season at home." |

These are examples of the tone, not final lines.

## Rules

- What is said is true for this match, and nobody gives away what the player may not know.
- One voice at a time, only at close zoom, never over an order or an alarm. Every line has a caption. The setting "talk" is often, seldom or off.
- No side is the villain, and nobody's people or faith is mocked.
- The voices are files made beforehand. The game never calls Gemini.

## In a match

- From zoom 1.4 on, one person within 8 tiles of the middle of the picture says something, with a caption above their head (`TownTalkView.js`). `Settings > Sound > Talk in towns` is often (every 6 seconds), seldom (every 18) or off.
- Every line in `townTalk.js` names the fact that it needs: an empty or full food store, light, trust in your side, shots nearby, things that vehicles broke, water, the weather, a medicine that is on its way. A new topic needs a fact in the match first.
- A click on the caption tells who that is and the one thing that the town needs most: an end to the shooting, then food, light, medicine, work, homes and water.
- Beside soldiers of a side that they fear, people say nothing. Children don't speak. Nobody speaks over an alarm, or while you place a building or give an order that needs a click.
- Talk only reads the match, so a match is the same with it and without it. The same line comes back only after 20 others, or after a minute of silence.

## How the voices are made

Google's documentation says that its text-to-speech takes text only, has 30 ready voices besides a larger library, and can be directed in style, accent, pace and tone. It returns WAV at 24 kHz ([speech generation](https://ai.google.dev/gemini-api/docs/speech-generation), read 27 Dec 2026). Its [terms of October 2025](https://ai.google.dev/gemini-api/terms-archive/terms_10_17_25) say "Google won't claim ownership over that content", and forbid using the service as part of an app that people under 18 are likely to use. `VO05` reads the current terms before the first big run, and checks what that means for finished files in a game.

The script needs a Gemini API key in the environment of the computer that Antigravity runs on. It never goes into the repo.

For the 24 standard civilian population archetypes, per-resident `VO07` voice-print micro-variations (6 regional accents x 3 adult age timbres x 5 temperaments, staying within `VO06`'s `15 MB` per-match load cap), and the 57 campaign characters (`CM12`, `GV31`, `EX21`), see [characters-and-civilians.md](characters-and-civilians.md).
