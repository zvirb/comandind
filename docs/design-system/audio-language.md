# DS18 Audio language

**Status: approved by Markus.** Signed off on 26 December 2026. Audio jobs (`AU01`–`AU07`) build directly on these rules.

<!-- preview: sounds -->

**How it is built (27 December 2026).** The game makes every sound itself, in a background thread when it starts, so there are no sound files to download and nothing of anyone else's in it. Guns, explosions and buttons are recipes in [`effects.js`](../../src/audio/synth/effects.js); the eleven songs are written as notes in [`songs.js`](../../src/audio/music/songs.js), which also explains how to read and change them. Which sound belongs to which moment is in [`soundRules.js`](../../src/audio/soundRules.js). Listen to all of them with `?debug=ui&section=sounds`.

**Decisions this page follows**

| Question / Row | Decision | What it means for audio |
|---|---|---|
| Q01 Setting | Alternate-history dieselpunk (1950s tech gone wild) | Mechanical relays, tube radios, brass valves, diesel chugs, hydraulic locks and turbine hum — never modern sci-fi bleeps. |
| Q37 Music | Procedural / adaptive | Web Audio generated/layered stems reacting to match phase and combat intensity. |
| Q38 Unit voices | Text-to-speech generated lines | Distinct per-faction TTS voices processed through era-authentic radio/intercom filters. |
| Q51 HUD theme | Faction-coloured HUD | Subtle UI click flavour accents echo each faction's physical console (enamel/brass, cockpit, lab desk). |
| DS02 Identities | Three distinct factions | Gruff armoured radio (`A`), clipped aviation headset (`B`), calm lab intercom (`C`). |

---

## 1. Mix architecture and bus hierarchy (`AU01`, `AU07`)

All sound runs through Web Audio gain/compressor buses exposed cleanly in Settings (`UI09`) with persistent user sliders:

| Bus | Default gain | Peak ceiling | Ducking / sidechain | Role |
|---|---|---|---|---|
| **Master** | `0 dB` (`80%` slider) | `-1.0 dBFS` limiter | — | Final safety limiter, mute toggle |
| **World SFX** | `-3 dB` | `-3 dBFS` | Ducked `-4 dB` under P0 alerts | Weapons, explosions, engines, footsteps, construction |
| **UI SFX** | `-6 dB` | `-8 dBFS` | Never ducked | Clicks, build tabs, placement snaps, toggles |
| **Voices & Announcer** | `0 dB` | `-2 dBFS` | Ducks Music `-6 dB`, World `-3 dB` | Unit acks (`AU04`) and announcer alerts (`AU05`) |
| **Music** | `-12 dB` | `-10 dBFS` | Ducked `-6 dB` during alerts | Adaptive procedural score (`AU06`) |

### Polyphony & throttle rules (`AU07`)
- **Max simultaneous World SFX voices:** `24` (oldest lowest-priority distant sound stolen first).
- **Per-weapon minimum retrigger interval:** `65 ms` (prevents machine-gun/flak clipping in big battles).
- **Distance attenuation:** Full level inside camera viewport; gentle stereo pan across horizontal screen position; sounds outside `1.5×` viewport radius culled or dropped `-18 dB`.

---

## 2. UI sound palette (`AU02`)

1950s tactile mechanical foley — crisp, short (`40–180 ms`), low-fatigue so hundreds of clicks never grate:

| Event | Core sound design | Faction flavour nuance |
|---|---|---|
| **Button / tab click** | Snappy bakelite switch / toggle detent | `A`: heavier brass thock · `B`: crisp light micro-switch · `C`: clean ceramic click |
| **Build queued / start** | Mechanical card punch + short relay clack | Shared core + subtle metallic pitch shift |
| **Build complete** | Twin muted brass chime / vacuum relay release | Distinct from error buzz |
| **Building place confirm** | Heavy hydraulic lock + dust thud | Scales slightly by footprint (`1×1` vs `3×3`) |
| **Invalid action / blocked** | Short dull double-thud (`140 Hz`) | Never harsh square-wave shrieks |
| **Low power warning (`Q16`)** | Falling diesel/dynamo whine + muted warning bell | Repeats softly at most every `20 s` |
| **Radar ping / alert jump** | Warm vacuum-tube sonar/radar ping | Crisp, narrow band |

---

## 3. Weapon and world SFX language (`AU03`)

Weapon audio mirrors the weapon class coding from DS16/DS20 so players hear threats before seeing them:

| Weapon / Event | Sonic signature | Envelope / length |
|---|---|---|
| **Rifle / Vehicle MG** | Dry mid-punch pop + brass casing sparkle | `80–140 ms`, tight attack |
| **Anti-armour rocket** | Ignited hiss/whoosh + low thump | `350–600 ms` |
| **Light / Main cannon** | Deep chesty boom + heavy breech metallic clack | `450–750 ms` |
| **Artillery shell** | Distant hollow mortar/howitzer thud + falling whistle | `700–1,400 ms` |
| **Flak / AA missile** | Rapid crisp bark (`flak`) or tight high-velocity zip (`missile`) | `200–450 ms` |
| **Precision gun (Geneva)** | Dry high crack, a relay click before it and one ringing glass note after | `350–600 ms` |
| **Particle beam (Syndicate, 2050 only)** | Rising charge whine, then a short tearing hiss | `250–900 ms` |
| **Small / Med / Large explosion** | Scaled sub-bass impact + filtered noise debris tail | `400 ms` / `850 ms` / `1,600 ms` |
| **Vehicle destroyed** | Buckling metal over the explosion | `400 ms` |
| **Infantry crush (`Q15`)** | Heavy track crunch + short low thud | `250 ms`, non-graphic |
| **Hiding and coming out (`B`)** | Canvas and netting pulled over / thrown back; in 2050 a muted turbine hush | `300 ms` |
| **Harvester crystal gather** | Subtle crystalline chime-scrape (very quiet background bed) | `400 ms`, low gain |

---

## 4. Unit voice tone & TTS pipeline (`Q38`, `AU04`)

**Voices are made with Google's Gemini, by Antigravity** (Markus, 27 December 2026: "Please use gemini to generate the voices (i.e. use antigravity)"; rows `VO05` and `VO06`). They are generated offline into short compressed `.ogg`/`.mp3` clips (or pre-baked audio bank) with deterministic radio-filter EQ so no runtime external API is required.

| Faction | Persona & cadence | Radio / EQ filter | Sample line tone |
|---|---|---|---|
| **Faction A** (*UN Containment Command*) | Steady, grounded, gruff crew commander; deliberate pace | Bandpass `300 Hz–3.0 kHz`, warm tube saturation, faint mic click | *"Orders received."*, *"Armour moving."*, *"Holding the line."* |
| **Faction B** (*Non-Aligned Liberation Front*) | Crisp, fast, clipped test-pilot / raider; cool under pressure | Bandpass `400 Hz–3.6 kHz`, light squelch hiss, clean compression | *"On the wire."*, *"Moving fast."*, *"Going dark."* |
| **Faction C** (*Geneva Energetics Commission*) | Precise, brisk, calm 1950s laboratory engineer | Bandpass `350 Hz–3.8 kHz`, subtle room intercom resonance | *"Output nominal."*, *"Range confirmed."*, *"The machine agrees."* |

- **Standard event bank:** `select` (3 variants), `move` (3), `attack` (3), `under-fire` (1), `promoted` (1), `deploy` (1 for builder), `capture` (1 for engineer).
- **Cooldown throttle:** At least **`2.5 s`** between unit voice lines; selecting a mixed group plays the highest-tier/frontmost unit's line only. Never stack two unit acknowledgements simultaneously.

---

## 5. Announcer voice & 4-tier alert priority (`AU05`)

Neutral, clear mid-century broadcast/control-room announcer with crisp enunciation (never theatrical shouting).

| Priority | Category | Examples | Preemption | Cooldown per type |
|---|---|---|---|---|
| **P0 — Critical** | Match-changing threat | Base under attack, Superweapon detected/ready, HQ lost | Interrupts P1–P3 immediately | `15 s` |
| **P1 — Urgent** | Economy / power crisis | Low power, Harvester under attack, Building lost, Capture warning | Interrupts P2–P3 | `20 s` |
| **P2 — Production** | Completion cues | Unit ready, Construction complete, Upgrade unlocked | Queues behind P0/P1, drops if > 2 queued | `5 s` |
| **P3 — Info** | Minor tactical feedback | Insufficient funds, Cannot deploy here, Rally set | Drops if busy | `4 s` |

---

## 6. Procedural / adaptive music moods (`Q37`, `AU06`)

Built using Web Audio oscillators, filtered noise percussion and synthesized brass/bass envelopes — zero copyrighted tracks, nothing to download, seamless dynamic transitions synced to **4-bar phrase boundaries** (`~8 s` at `120 BPM`).

The original Command & Conquer soundtrack is the inspiration (Markus, 27 December 2026): its mix of industrial, funk, rock and electronic music, with a groove under it. Only the style is borrowed; no melody, sample or recording is. One building-up song, *The Concrete Belt*, is garage house at his request: `122 BPM`, a kick on every beat, organ and piano, with the slapped bass far behind the round one.

**Mastering** (his request, 27 December 2026). All songs pass one chain in [`MusicPlayer.js`](../../src/audio/music/MusicPlayer.js): nothing below 30 Hz, a thinner low middle, a clearer top, everything below 130 Hz in the middle of the room, then a gentle compressor. Each song's `level` brings it to its mood's loudness: about -16 LUFS for the menu and building up, -15 for a fight, -14.5 for a great battle and the endings. The slapped bass stays behind the drums and the melody everywhere, above all in its snap, which small speakers make loud.

| Mood / Layer | Trigger | Tempo / Key feel | Instrumentation & texture |
|---|---|---|---|
| **Menu / Setup** | Main menu, Lobby, Skirmish setup | `88 BPM`, warm minor-industrial | Slow pulsing bass ostinato, distant metallic ticking, soft low brass pad |
| **Build-up / Economy** | Active match, low combat | `96–122 BPM`, confident steady | Clockwork snare brush, warm upright/synth bass, subtle factory rhythm |
| **Skirmish** | Active units exchanging fire | `118 BPM`, taut driving | Tight mechanical percussion, rhythmic muted brass stabs, active bassline |
| **Climax / All-out** | Heavy army clash, Tier 4 / Superweapon live | `128 BPM`, urgent dramatic | Full layered drums, insistent brass motifs, high-voltage harmonic drone accent |
| **Victory / Defeat** | Match end (`Results` screen) | One-shot ending (`9–13 s`) | Victory: uplifting bold brass resolve · Defeat: descending muted horn & slowing turbine |

- **Transition hysteresis:** Intensity ramps up quickly (`1 bar`) when combat starts and eases back down slowly (`4–8 bars`) after fighting stops so music never whipsaws.
- **Accessibility & player control (`DS22` / `UI09`):** Independent Music toggle + volume slider; mute-all hotkey (`M`); respects browser autoplay policy by unlocking AudioContext on first user gesture.
