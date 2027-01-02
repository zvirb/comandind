/**
 * Pure War Chronicle audio catalog linking all 28 Storyboard I panels, all 19
 * Storyboard II panels (plus 1956-B archival tape & Ending 2050-A / 2050-B),
 * and 19 recurring 1950s/2050 C&C briefing & radio transmissions to their
 * voiceover IDs, procedural foley cues, mixer buses, and subtitle timelines (AU09).
 */

const turn = (speaker, text) => Object.freeze({ speaker, text });
const makeEntry = ({ id, group, panelId = null, title, era, filter, voiceId = null, foleyIds = [], defaultDurationSec = 4, turns = [] }) =>
    Object.freeze({
        id,
        group,
        panelId,
        title,
        era,
        filter,
        voiceBus: "voice",
        foleyBus: "ui",
        voiceId,
        foleyIds: Object.freeze([...foleyIds]),
        defaultDurationSec,
        turns: Object.freeze(turns)
    });

export const CHRONICLE_ENTRIES = Object.freeze([
    // --- Storyboard I: The First Cherenkovite War (1947-1956, 28 panels) ---
    makeEntry({
        id: "sb1-1-1", group: "storyboard-1", panelId: "1.1", title: "1.1 Blue Streaks Over Marsa Zarqa", era: "1950", filter: "clean_voice",
        voiceId: "sb1-1-1", foleyIds: ["foley-marsa-harbour-bolide"], defaultDurationSec: 3.4,
        turns: [turn("Child", "It's morning."), turn("Fisherman", "No. Look at the compass.")]
    }),
    makeEntry({
        id: "sb1-1-2", group: "storyboard-1", panelId: "1.2", title: "1.2 The Floating Magnet", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-1-2", foleyIds: ["foley-floating-magnet-ring"], defaultDurationSec: 5.5,
        turns: [turn("Young Chemist", "Whole, it carries current for ever. Heat it or break it, and it turns to dust. And the dust grows, sir.")]
    }),
    makeEntry({
        id: "sb1-1-3", group: "storyboard-1", panelId: "1.3", title: "1.3 The Blue Sickness", era: "1950", filter: "uncc_radio",
        voiceId: "sb1-1-3", foleyIds: ["foley-glassy-cough"], defaultDurationSec: 4.5,
        turns: [turn("Dr. Ruth Lindqvist", "It changes whatever touches it: wheat, wool, bone, lungs. Get everyone out.")]
    }),
    makeEntry({
        id: "sb1-1-4", group: "storyboard-1", panelId: "1.4", title: "1.4 The Cairo Walkout", era: "1950", filter: "am_radio",
        voiceId: "sb1-1-4", foleyIds: ["foley-bell-and-call", "foley-flashbulbs-and-relays"], defaultDurationSec: 5.2,
        turns: [turn("Father Boutros Hanna", "We pray in different houses, but we bury our dead in the same ground. Today the belt is free.")]
    }),
    makeEntry({
        id: "sb1-1-5", group: "storyboard-1", panelId: "1.5", title: "1.5 The Two Faces of Geneva", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-1-5", foleyIds: ["foley-flashbulbs-and-relays", "foley-glass-valve-sand-hiss"], defaultDurationSec: 2.8,
        turns: [turn("Dr. Viktor Senn", "Then somebody will have to invite us to a crater.")]
    }),
    makeEntry({
        id: "sb1-2-1", group: "storyboard-1", panelId: "2.1", title: "2.1 The Concrete Belt", era: "1950", filter: "clean_voice",
        voiceId: "sb1-2-1", foleyIds: ["foley-shortwave-channel-flip"], defaultDurationSec: 2.9,
        turns: [turn("Fisherman", "Keep the glass. Bring it back when you bring us back.")]
    }),
    makeEntry({
        id: "sb1-2-2", group: "storyboard-1", panelId: "2.2", title: "2.2 Harvester Raid at Dusk", era: "1950", filter: "nalf_headset",
        voiceId: "sb1-2-2", foleyIds: ["foley-shortwave-channel-flip"], defaultDurationSec: 3.4,
        turns: [turn("Khalid Darwish", "Three minutes on target — clear the wadi before their attack planes turn.")]
    }),
    makeEntry({
        id: "sb1-2-3", group: "storyboard-1", panelId: "2.3", title: "2.3 The First Crack", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-2-3", foleyIds: ["foley-crystal-battery-drive"], defaultDurationSec: 3.8,
        turns: [turn("Dr. Viktor Senn", "We have been studying it for three years, Commander. We can clean this up.")]
    }),
    makeEntry({
        id: "sb1-2-4", group: "storyboard-1", panelId: "2.4", title: "2.4 The Clean-Up Agreement", era: "1950", filter: "uncc_radio",
        voiceId: "sb1-2-4", foleyIds: ["foley-crystal-battery-drive"], defaultDurationSec: 2.5,
        turns: [turn("Sentry", "Has anyone told the people in the camp?")]
    }),
    makeEntry({
        id: "sb1-3-1", group: "storyboard-1", panelId: "3.1", title: "3.1 Outside Our Own Gate", era: "1950", filter: "clean_voice",
        voiceId: "sb1-3-1", foleyIds: ["foley-bell-and-call"], defaultDurationSec: 3.2,
        turns: [turn("Child", "Who decides when it is safe?"), turn("Fisherman", "Not us. Not yet.")]
    }),
    makeEntry({
        id: "sb1-3-2", group: "storyboard-1", panelId: "3.2", title: "3.2 Blue Bands, White Tanks", era: "1950", filter: "nalf_headset",
        voiceId: "sb1-3-2", foleyIds: ["foley-crystal-battery-drive"], defaultDurationSec: 3.5,
        turns: [turn("Khalid Darwish", "Those are not UN tanks. Same flag, different guns. Break off!")]
    }),
    makeEntry({
        id: "sb1-3-3", group: "storyboard-1", panelId: "3.3", title: "3.3 The Night Trucks", era: "1950", filter: "clean_voice",
        voiceId: "sb1-3-3", foleyIds: ["foley-telephoto-and-presses"], defaultDurationSec: 4.1,
        turns: [turn("Tariq el-Masri", "Eleven tonnes. Ash weighs nothing. They told the world they were burning it.")]
    }),
    makeEntry({
        id: "sb1-3-4", group: "storyboard-1", panelId: "3.4", title: "3.4 The Front Page", era: "1950", filter: "uncc_radio",
        voiceId: "sb1-3-4", foleyIds: ["foley-rotary-press-sting"], defaultDurationSec: 2.6,
        turns: [turn("UN Secretary", "Get them out of our crater. Today.")]
    }),
    makeEntry({
        id: "sb1-4-1", group: "storyboard-1", panelId: "4.1", title: "4.1 Thrown Out", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-4-1", foleyIds: ["foley-shortwave-channel-flip"], defaultDurationSec: 3.1,
        turns: [turn("GEC Column Commander", "Take the bands off. Commissioner says the crater is ours now.")]
    }),
    makeEntry({
        id: "sb1-4-2", group: "storyboard-1", panelId: "4.2", title: "4.2 One Day of Peace", era: "1950", filter: "clean_voice",
        voiceId: "sb1-4-2", foleyIds: ["foley-truce-tent-telephones"], defaultDurationSec: 4.2,
        turns: [turn("Dr. Ruth Lindqvist", "It has doubled, and nobody has told anybody."), turn("Fisherman", "When it stops, go home.")]
    }),
    makeEntry({
        id: "sb1-4-3", group: "storyboard-1", panelId: "4.3", title: "4.3 Good Customers", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-4-3", foleyIds: ["foley-jingle-1950"], defaultDurationSec: 3.6,
        turns: [turn("Marcel Rochat", "This quarter, war pays better. Your old teacher set the prices himself.")]
    }),
    makeEntry({
        id: "sb1-4-4", group: "storyboard-1", panelId: "4.4", title: "4.4 Intercepted Manifest", era: "1950", filter: "uncc_radio",
        voiceId: "sb1-4-4", foleyIds: ["foley-teletype-clatter"], defaultDurationSec: 3.2,
        turns: [turn("UNCC Analyst", "Four hundred tons to Geneva alone. What are they building?")]
    }),
    makeEntry({
        id: "sb1-4-5", group: "storyboard-1", panelId: "4.5", title: "4.5 The Exact Weapon", era: "1950", filter: "clean_voice",
        voiceId: "sb1-4-5", foleyIds: ["foley-splinter-missile-darts"], defaultDurationSec: 3.4,
        turns: [turn("Woman at the Tap", "You hit nothing else? Then what is growing in my street?")]
    }),
    makeEntry({
        id: "sb1-4-5b", group: "storyboard-1", panelId: "4.5b", title: "4.5b Whose Wind?", era: "1950", filter: "clean_voice",
        voiceId: "sb1-4-5b", foleyIds: ["foley-winch-rocket-glass-wash"], defaultDurationSec: 3.0,
        turns: [turn("Father Boutros", "And whose wind?"), turn("Village Woman", "Who was that for?")]
    }),
    makeEntry({
        id: "sb1-4-5c", group: "storyboard-1", panelId: "4.5c", title: "4.5c One Day's Warning", era: "1950", filter: "clean_voice",
        voiceId: "sb1-4-5c", foleyIds: ["foley-four-props-tea-rattle"], defaultDurationSec: 3.1,
        turns: [turn("Herder", "It says that we have to go. It does not say where.")]
    }),
    makeEntry({
        id: "sb1-4-6", group: "storyboard-1", panelId: "4.6", title: "4.6 Geneva's Power Towers", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-4-6", foleyIds: ["foley-jingle-1950"], defaultDurationSec: 4.3,
        turns: [turn("Dr. Viktor Senn", "Free light for the first year. The second year, whoever lights Europe need never ask.")]
    }),
    makeEntry({
        id: "sb1-4-7", group: "storyboard-1", panelId: "4.7", title: "4.7 The First Bill", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-4-7", foleyIds: ["foley-switchboard-grid-cutoff"], defaultDurationSec: 4.0,
        turns: [turn("Lukas Meyer", "Nobody has been switched off, Minister. You have simply not been switched on.")]
    }),
    makeEntry({
        id: "sb1-4-8", group: "storyboard-1", panelId: "4.8", title: "4.8 Ultimatum Across Three Channels", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-4-8", foleyIds: ["foley-three-clocks-0400"], defaultDurationSec: 4.5,
        turns: [turn("Dr. Viktor Senn", "The machine advises waiting. The machine has no customers. Full power at four.")]
    }),
    makeEntry({
        id: "sb1-5-1", group: "storyboard-1", panelId: "5.1", title: "5.1 The Night Europe Lit Up", era: "1950", filter: "gec_intercom",
        voiceId: "sb1-5-1", foleyIds: ["foley-twelve-towers-printer"], defaultDurationSec: 3.4,
        turns: [turn("Young Chemist", "All twelve on line. Sir, the machine still says to stop.")]
    }),
    makeEntry({
        id: "sb1-5-2", group: "storyboard-1", panelId: "5.2", title: "5.2 Each Sets Off the Next", era: "1950", filter: "nalf_headset",
        voiceId: "sb1-5-2", foleyIds: ["foley-station-one-shutter-shell"], defaultDurationSec: 2.8,
        turns: [turn("Saboteur", "Look. It's morning."), turn("Child from the Roof", "No.")]
    }),
    makeEntry({
        id: "sb1-5-3", group: "storyboard-1", panelId: "5.3", title: "5.3 The Shattered Core (Silent)", era: "1950", filter: "silent",
        voiceId: null, foleyIds: ["foley-stratospheric-wind-chime"], defaultDurationSec: 4.0,
        turns: [turn("Silent Beat", "No dialogue — silent upper-atmosphere plume (4 seconds).")]
    }),
    makeEntry({
        id: "sb1-5-4", group: "storyboard-1", panelId: "5.4", title: "5.4 Three Front Pages", era: "1950", filter: "clean_voice",
        voiceId: "sb1-5-4", foleyIds: ["foley-basel-brick-tin", "foley-rotary-press-sting"], defaultDurationSec: 1.8,
        turns: [turn("Young Chemist", "Somebody will ask.")]
    }),
    makeEntry({
        id: "sb1-5-5", group: "storyboard-1", panelId: "5.5", title: "5.5 Jet Stream", era: "1950", filter: "announcer_booth",
        voiceId: "sb1-5-5", foleyIds: ["foley-stratospheric-wind-chime"], defaultDurationSec: 4.1,
        turns: [turn("Epilogue Narrator", "Ninety-four years later there is a table again. Look who is sitting at it.")]
    }),

    // --- Storyboard II: 2050 The Reclamation War (19 panels + archival tape + 2 endings) ---
    makeEntry({
        id: "sb2-1-1", group: "storyboard-2", panelId: "1.1", title: "1.1 The Breach at 50° North", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-1-1", foleyIds: ["foley-sdr-waterfall-lock"], defaultDurationSec: 10.5,
        turns: [
            turn("Captain Aigerim Sadyk", "It's inside. It's in my father's wheat."),
            turn("NCZM Telemetry Officer", "Confirming biological drift across Sector Twelve — nine kilometres north of the buffer trench. Ambient temperature minus eleven Celsius. The old frost barrier no longer holds.")
        ]
    }),
    makeEntry({
        id: "sb2-1-2", group: "storyboard-2", panelId: "1.2", title: "1.2 Dead-Lattice Soil", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-1-2", foleyIds: ["foley-dead-lattice-pulse"], defaultDurationSec: 9.8,
        turns: [turn("Dr. Mateo Alvarez", "No fire. No orbital slag. Tuned acoustic catalysis snaps the mineral bond and neutralises the spore sheath. The soil underneath tests clean in seventy-two hours. We can reclaim home.")]
    }),
    makeEntry({
        id: "sb2-1-3", group: "storyboard-2", panelId: "1.3", title: "1.3 The Tin Behind the Brick", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-1-3", foleyIds: ["foley-basel-brick-tin"], defaultDurationSec: 12.2,
        turns: [
            turn("Nour", "Load above limit. That's Geneva. Station One hit. That's the UN guns. Cooling stations lost. That's us."),
            turn("ERF Commander", "To kill a continental Hyper-Core without repeating nineteen fifty-six, we need the original Geneva baseline."),
            turn("Nour", "My grandparent was in the Alps that day. They always told us: we only turned off a light.")
        ]
    }),
    makeEntry({
        id: "sb2-1-4", group: "storyboard-2", panelId: "1.4", title: "1.4 Boardroom Above the Clouds", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-1-4", foleyIds: ["foley-jingle-2050"], defaultDurationSec: 10.8,
        turns: [
            turn("Claire Vaucher", "Two billion people pay us because the basins cannot farm or burn fossil fuels. Shut down the proving ground before the data spreads."),
            turn("Youngest Director", "Why not drop a mining rock on the coast today?"),
            turn("Claire Vaucher", "Courts first. Then the switch. The jets if we must.")
        ]
    }),
    makeEntry({
        id: "sb2-2-1", group: "storyboard-2", panelId: "2.1", title: "2.1 The Quiet Audit", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-2-1", foleyIds: ["foley-region41-switch-fan"], defaultDurationSec: 10.4,
        turns: [
            turn("Jonas Weller", "Region forty-one, off. It says maintenance. How long is the maintenance?"),
            turn("Supervisor", "Until they stop."),
            turn("Nour", "They can't shut us down with paper."),
            turn("Dr. Mateo Alvarez", "They can. That is how it is always done. Light the lamp.")
        ]
    }),
    makeEntry({
        id: "sb2-2-2", group: "storyboard-2", panelId: "2.2", title: "2.2 Operation Scorched Border", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-2-2", foleyIds: ["foley-sdr-waterfall-lock"], defaultDurationSec: 10.2,
        turns: [
            turn("Marshal Ilya Voronov", "Sterilise fifty kilometres, and every place where it has already come through. Clear the firebreak — no exceptions."),
            turn("Captain Aigerim Sadyk", "Marshal, one of those places is mine."),
            turn("Marshal Ilya Voronov", "Then you will know the roads. Get them out by noon.")
        ]
    }),
    makeEntry({
        id: "sb2-2-3", group: "storyboard-2", panelId: "2.3", title: "2.3 White Jets Over the Proving Ground", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-2-3", foleyIds: ["foley-cargo-jet-parachutes"], defaultDurationSec: 9.8,
        turns: [
            turn("Drop-Group Lead", "All loads down. Three unmanned rail tanks online. Priority target is the acoustic array."),
            turn("Jonas Weller", "The dish crew have no armour. They're standing right next to it."),
            turn("Drop-Group Lead", "Is the link up or not, Weller?")
        ]
    }),
    makeEntry({
        id: "sb2-2-4", group: "storyboard-2", panelId: "2.4", title: "2.4 Swarm Against Microwave", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-2-4", foleyIds: ["foley-sdr-waterfall-lock"], defaultDurationSec: 7.4,
        turns: [turn("ERF Tactical Operator", "Radio-jamming umbrella ahead — switching Group Two to fiber-optic spools! Heavy quads, lay mines on the drop apron and keep the server barge afloat!")]
    }),
    makeEntry({
        id: "sb2-2-5", group: "storyboard-2", panelId: "2.5", title: "2.5 The Town That Lives From the Crystal", era: "2050", filter: "clean_voice",
        voiceId: "sb2-2-5", foleyIds: ["foley-coughing-generator-spark"], defaultDurationSec: 8.6,
        turns: [
            turn("Mayor", "Nine hundred families here load that crystal. You clean my fields on Monday. What do they eat on Tuesday?"),
            turn("Dr. Mateo Alvarez", "I don't know yet."),
            turn("Dockworker", "Then come back when you do.")
        ]
    }),
    makeEntry({
        id: "sb2-2-6", group: "storyboard-2", panelId: "2.6", title: "2.6 Three-Way Map Fracture", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-2-6", foleyIds: ["foley-teletype-sting"], defaultDurationSec: 6.4,
        turns: [turn("Situation Report", "In three months, Operation Scorched Border has cut the overland corridors across Europe. Now the autumn storms are building over the Red Zones.")]
    }),
    makeEntry({
        id: "sb2-3-1", group: "storyboard-2", panelId: "3.1", title: "3.1 Grounded Wings", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-3-1", foleyIds: ["foley-stratospheric-wind-chime"], defaultDurationSec: 6.2,
        turns: [turn("Air Control", "All fixed-wing and vertical-lift sorties grounded until atmospheric charge drops below threshold. You are on surface and naval assets only.")]
    }),
    makeEntry({
        id: "sb2-3-2", group: "storyboard-2", panelId: "3.2", title: "3.2 The Coat on the Chair", era: "2050", filter: "clean_voice",
        voiceId: "sb2-3-2", foleyIds: ["foley-freighter-lamp-rain"], defaultDurationSec: 8.8,
        turns: [
            turn("Dr. Mateo Alvarez", "If they stop trusting us, they stop trusting the cure. Not now, Nour."),
            turn("Nour", "That's what the man who locked the vault said. Somebody finds their tin."),
            turn("Dr. Mateo Alvarez", "You'll come back, then.")
        ]
    }),
    makeEntry({
        id: "sb2-3-3", group: "storyboard-2", panelId: "3.3", title: "3.3 Blue-Water Chokepoint", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-3-3", foleyIds: ["foley-catapult-vtol-swell"], defaultDurationSec: 8.6,
        turns: [
            turn("ERF Fleet Captain", "If we lose this strait, our ports run out of fuel and clean water in ten days."),
            turn("Mandate Gunner", "Captain, contact below us. Small. No flag."),
            turn("Captain Aigerim Sadyk", "I see nothing, and neither do you.")
        ]
    }),
    makeEntry({
        id: "sb2-3-4", group: "storyboard-2", panelId: "3.4", title: "3.4 Boarding the Sea-Platform", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-3-4", foleyIds: ["foley-catapult-vtol-swell"], defaultDurationSec: 6.8,
        turns: [turn("ERF Engineer Squad", "Ramp down — deck secured! Hold the sea-wall for ninety seconds while we pull the nineteen fifty-six resonance archives before they scuttle the rig!")]
    }),
    makeEntry({
        id: "sb2-3-5", group: "storyboard-2", panelId: "3.5", title: "3.5 The Vault Opens", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-3-5", foleyIds: ["foley-tape-reel-1956b"], defaultDurationSec: 13.5,
        turns: [
            turn("ERF Engineer", "Archive verified — full nineteen fifty-six deep-core harmonics downloaded."),
            turn("Nour", "It matches, to the second. All three of us did it. We have to tell them."),
            turn("Dr. Mateo Alvarez", "After the crater, Nour. Please. Let me heal it first."),
            turn("GOS Orbital Command", "We lost Helios-Four. Move Rock Seven into a de-orbit pass over the Mediterranean crater.")
        ]
    }),
    makeEntry({
        id: "sb2-3-5-tape-1956", group: "storyboard-2", panelId: "3.5-tape", title: "3.5 Archival 1956-B GEC Chairman Tape", era: "1950", filter: "magnetic_tape_1956",
        voiceId: "sb2-3-5-tape-1956", foleyIds: ["foley-tape-reel-1956b"], defaultDurationSec: 8.4,
        turns: [turn("1956 GEC Chairman (Tape 1956-B)", "Station One gallery log, zero-three-fifty-nine. Ring load above limit. The machine advises waiting. The machine has no customers. Full power at four.")]
    }),
    makeEntry({
        id: "sb2-4-1", group: "storyboard-2", panelId: "4.1", title: "4.1 The Continental Catalyst Array", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-4-1", foleyIds: ["foley-dead-lattice-pulse"], defaultDurationSec: 9.2,
        turns: [
            turn("Nour", "This was Marsa Zarqa. My grandparent stood on a roof, about here."),
            turn("Dr. Mateo Alvarez", "Calibration from the nineteen fifty-six Geneva archives checks clean. Charge time to planetary cascade: eight minutes. Hold this headland.")
        ]
    }),
    makeEntry({
        id: "sb2-4-2", group: "storyboard-2", panelId: "4.2", title: "4.2 Three-Way Storm", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "sb2-4-2", foleyIds: ["foley-cargo-jet-parachutes"], defaultDurationSec: 12.2,
        turns: [
            turn("Marshal Ilya Voronov", "Battery One, drop thermobarics on the headland ridge — stop the broadcast!"),
            turn("GOS Orbital Link", "Beacon is up. Asteroid impact in two minutes."),
            turn("Jonas Weller", "You're drawing it from the valley lines. The valley has a school."),
            turn("ERF Commander", "Screen the array, rally every veteran hull on the seawall — two minutes left!")
        ]
    }),
    makeEntry({
        id: "sb2-4-3", group: "storyboard-2", panelId: "4.3", title: "4.3 Falling Rock, Rising Pulse (Peak)", era: "2050", filter: "silent",
        voiceId: null, foleyIds: ["foley-mach20-asteroid-catalyst"], defaultDurationSec: 3.0,
        turns: [turn("Audio Peak", "No dialogue — Mach-20 asteroid re-entry meets Catalyst shockwave (3 seconds).")]
    }),
    makeEntry({
        id: "sb2-4-4", group: "storyboard-2", panelId: "4.4", title: "4.4 Grey Earth, Living Horizon", era: "2050", filter: "clean_voice",
        voiceId: "sb2-4-4", foleyIds: ["foley-stratospheric-wind-chime"], defaultDurationSec: 9.8,
        turns: [
            turn("Soldier on the Harbour Wall", "Look. It's morning."),
            turn("Nour", "For real this time."),
            turn("Epilogue Narrator", "At the Primary Crater, the broadcast worked. For the first time in ninety-four years, the Blueglass died faster than it grew. Choose your command.")
        ]
    }),
    makeEntry({
        id: "sb2-ending-2050a", group: "storyboard-2", panelId: "ending-2050a", title: "Ending 2050-A — Tell the World", era: "2050", filter: "clean_voice",
        voiceId: "sb2-ending-2050a", foleyIds: ["foley-jingle-2050"], defaultDurationSec: 3.4,
        turns: [turn("Captain Aigerim Sadyk", "Is it true?"), turn("Nour", "All of it. Ours too.")]
    }),
    makeEntry({
        id: "sb2-ending-2050b", group: "storyboard-2", panelId: "ending-2050b", title: "Ending 2050-B — Keep it Quiet", era: "2050", filter: "clean_voice",
        voiceId: "sb2-ending-2050b", foleyIds: ["foley-steel-locker-2050b"], defaultDurationSec: 4.1,
        turns: [turn("Nour", "People should know."), turn("ERF Commander", "They won. There is nothing to add.")]
    }),

    // --- Recurring C&C Briefing & 3-Channel Radio Transmissions (1950s & 2050) ---
    makeEntry({
        id: "tx-1950-ashworth-cordon", group: "transmissions", title: "BBC Overseas — Edward Ashworth (Cordon)", era: "1950", filter: "am_radio",
        voiceId: "tx-1950-ashworth-cordon", foleyIds: ["foley-shortwave-channel-flip"], defaultDurationSec: 9.0,
        turns: [turn("Edward Ashworth (BBC)", "This is London, calling the Mediterranean on fifteen point zero seven megacycles. Blue-helmeted engineers completed the Cyrenaica cordon before dusk, while relief teams issued ration cards at Sector Four.")]
    }),
    makeEntry({
        id: "tx-1950-ashworth-saboteurs", group: "transmissions", title: "BBC Overseas — Edward Ashworth (9 May 1956)", era: "1950", filter: "am_radio",
        voiceId: "tx-1950-ashworth-saboteurs", foleyIds: ["foley-rotary-press-sting"], defaultDurationSec: 7.5,
        turns: [turn("Edward Ashworth (BBC)", "Urgent bulletin from London. Saboteurs in the Valais passes have shattered Europe's Alpine power grid before dawn. Emergency coal rationing resumes at noon.")]
    }),
    makeEntry({
        id: "tx-1950-fouad-gate", group: "transmissions", title: "Cairo Shortwave — Nadia Fouad (Gate)", era: "1950", filter: "am_radio",
        voiceId: "tx-1950-fouad-gate", foleyIds: ["foley-shortwave-channel-flip"], defaultDurationSec: 7.2,
        turns: [turn("Nadia Fouad (Free Basin)", "This is the Voice of the Free Basin on nine point four five megacycles! Nobody asked the fishermen of Marsa Zarqa before they locked the harbour gate and called it mercy.")]
    }),
    makeEntry({
        id: "tx-1950-fouad-lantern", group: "transmissions", title: "Cairo Shortwave — Nadia Fouad (Lantern Scoop)", era: "1950", filter: "am_radio",
        voiceId: "tx-1950-fouad-lantern", foleyIds: ["foley-rotary-press-sting"], defaultDurationSec: 6.8,
        turns: [turn("Nadia Fouad (Free Basin)", "Read the Cairo Lantern front page tonight! Three hundred covered trucks marked ash, weighing eleven tonnes apiece, bound straight for Geneva!")]
    }),
    makeEntry({
        id: "tx-1950-delacroix-caution", group: "transmissions", title: "Radio-Genève — Henri Delacroix (Furnaces)", era: "1950", filter: "am_radio",
        voiceId: "tx-1950-delacroix-caution", foleyIds: ["foley-jingle-1950"], defaultDurationSec: 7.8,
        turns: [turn("Henri Delacroix (Radio-Genève)", "Radio-Genève International. The Energetics Commission urges calm scientific stewardship. Sealed Geneva furnaces reduce hazardous crystal to sterile ash without a single puff of smoke.")]
    }),
    makeEntry({
        id: "tx-1950-delacroix-lamps", group: "transmissions", title: "Radio-Genève — Henri Delacroix (Free Light)", era: "1950", filter: "am_radio",
        voiceId: "tx-1950-delacroix-lamps", foleyIds: ["foley-jingle-1950"], defaultDurationSec: 6.4,
        turns: [turn("Henri Delacroix (Radio-Genève)", "Free clean light for every municipality in our first Charter Year — brought to your kitchen and hospital by the twelve Alpine towers of Station One.")]
    }),
    makeEntry({
        id: "tx-1950-hollis-briefing", group: "transmissions", title: "UNCC — Col. Arthur Hollis (Briefing)", era: "1950", filter: "uncc_radio",
        voiceId: "tx-1950-hollis-briefing", foleyIds: ["foley-shortwave-channel-flip"], defaultDurationSec: 8.2,
        turns: [turn("Col. Arthur Hollis", "Good morning, Commander. Set your helmet down. Behind that limestone ridge is Marsa Zarqa — seal the gap, walk every family out to the hospital tent, and hold your fire near the cottages.")]
    }),
    makeEntry({
        id: "tx-1950-lindqvist-triage", group: "transmissions", title: "UNCC — Dr. Ruth Lindqvist (Triage)", era: "1950", filter: "uncc_radio",
        voiceId: "tx-1950-lindqvist-triage", foleyIds: [], defaultDurationSec: 6.8,
        turns: [turn("Dr. Ruth Lindqvist", "First evacuee cart is inside the relief awning. Pale-blue armbands on every nurse, clean cots ready — keep the haul road clear for the children.")]
    }),
    makeEntry({
        id: "tx-1950-khalid-briefing", group: "transmissions", title: "NALF — Khalid Darwish (Briefing)", era: "1950", filter: "nalf_headset",
        voiceId: "tx-1950-khalid-briefing", foleyIds: ["foley-shortwave-channel-flip"], defaultDurationSec: 7.4,
        turns: [turn("Khalid Darwish", "Morning, brother. Compass is spinning again, which means a heavy convoy is rolling down Marker Six. Drop the sand nets, pop oil smoke, and grab those haulage crates.")]
    }),
    makeEntry({
        id: "tx-1950-boutros-camp", group: "transmissions", title: "NALF — Father Boutros Hanna (Camp)", era: "1950", filter: "nalf_headset",
        voiceId: "tx-1950-boutros-camp", foleyIds: [], defaultDurationSec: 6.6,
        turns: [turn("Father Boutros Hanna", "One lamp is enough for both tents tonight. Protect the water carts, and remember that our neighbours live downwind of whatever we fire.")]
    }),
    makeEntry({
        id: "tx-1950-senn-briefing", group: "transmissions", title: "GEC — Dr. Viktor Senn (Briefing)", era: "1950", filter: "gec_intercom",
        voiceId: "tx-1950-senn-briefing", foleyIds: ["foley-teletype-sting"], defaultDurationSec: 7.0,
        turns: [turn("Dr. Viktor Senn", "Welcome to the bench, Field Director. Keep the optical rangefinders calibrated, seal every furnace manifest, and let the clean fuel pay for the next valley.")]
    }),
    makeEntry({
        id: "tx-1950-rochat-zurich", group: "transmissions", title: "GEC — Marcel Rochat (Zurich Desk)", era: "1950", filter: "gec_intercom",
        voiceId: "tx-1950-rochat-zurich", foleyIds: [], defaultDurationSec: 6.2,
        turns: [turn("Marcel Rochat", "Suite twelve signs in sterling, suite fourteen signs in francs, and both armies buy the exact same clean-fuel canisters before breakfast.")]
    }),
    makeEntry({
        id: "tx-2050-sadyk", group: "transmissions", title: "NCZM — Capt. Aigerim Sadyk (2050)", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "tx-2050-sadyk", foleyIds: ["foley-sdr-waterfall-lock"], defaultDurationSec: 4.8,
        turns: [turn("Captain Aigerim Sadyk", "Buses are rolling toward School Lane, Commander. Hold fire until the white lanterns wave clear.")]
    }),
    makeEntry({
        id: "tx-2050-voronov", group: "transmissions", title: "NCZM — Marshal Ilya Voronov (2050)", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "tx-2050-voronov", foleyIds: ["foley-sdr-waterfall-lock"], defaultDurationSec: 5.0,
        turns: [turn("Marshal Ilya Voronov", "Maintain radar mast power and seal the frost breach before nightfall. No panic on the civic channels.")]
    }),
    makeEntry({
        id: "tx-2050-vaucher", group: "transmissions", title: "GOS — Dir. Claire Vaucher (2050)", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "tx-2050-vaucher", foleyIds: ["foley-jingle-2050"], defaultDurationSec: 5.0,
        turns: [turn("Claire Vaucher", "Enforce the maintenance suspension quietly. The white jets fly only if the coast fails to comply.")]
    }),
    makeEntry({
        id: "tx-2050-weller", group: "transmissions", title: "GOS — Jonas Weller (2050)", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "tx-2050-weller", foleyIds: ["foley-region41-switch-fan"], defaultDurationSec: 4.8,
        turns: [turn("Jonas Weller", "Holding target uplink six seconds — crew is clearing the pad. Logging link nominal.")]
    }),
    makeEntry({
        id: "tx-2050-alvarez", group: "transmissions", title: "ERF — Dr. Mateo Alvarez (2050)", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "tx-2050-alvarez", foleyIds: ["foley-dead-lattice-pulse"], defaultDurationSec: 5.2,
        turns: [turn("Dr. Mateo Alvarez", "Hold the headland dish steady. Once the acoustic cascade finishes, the soil tests clean in seventy-two hours.")]
    }),
    makeEntry({
        id: "tx-2050-nour", group: "transmissions", title: "ERF — Nour (2050)", era: "2050", filter: "digital_telemetry_2050",
        voiceId: "tx-2050-nour", foleyIds: ["foley-basel-brick-tin"], defaultDurationSec: 5.0,
        turns: [turn("Nour", "Twelve gauges match the strip from the Basel tin, down to the second. My coat stays on the chair.")]
    }),
    makeEntry({
        id: "tx-2050-kofi", group: "transmissions", title: "Free Basin HF — Kofi Mensah (2050)", era: "2050", filter: "am_radio",
        voiceId: "tx-2050-kofi", foleyIds: ["foley-sdr-waterfall-lock"], defaultDurationSec: 6.2,
        turns: [turn("Kofi Mensah (7.18 MHz)", "Free Basin Amateur HF on seven point one eight megahertz! Doctor Alvarez's cure frequency is live and free — download it tonight.")]
    })
]);

export const CHRONICLE_BY_ID = Object.freeze(
    Object.fromEntries(CHRONICLE_ENTRIES.map((entry) => [entry.id, entry]))
);

export const CHRONICLE_VOICE_IDS = Object.freeze(
    new Set(CHRONICLE_ENTRIES.map((entry) => entry.voiceId).filter(Boolean))
);

/** Look up audio/foley/subtitle metadata for a Storyboard I or II panel (supporting ending branches). */
export function getStoryboardPanelAudio(storyboardId, panelId, { branch = null } = {}) {
    if (storyboardId === "storyboard-2" && panelId === "4.4" && branch === "2050-A") {
        return CHRONICLE_BY_ID["sb2-ending-2050a"];
    }
    if (storyboardId === "storyboard-2" && panelId === "4.4" && branch === "2050-B") {
        return CHRONICLE_BY_ID["sb2-ending-2050b"];
    }
    return CHRONICLE_ENTRIES.find((entry) => entry.group === storyboardId && entry.panelId === panelId) || null;
}

/** Build deterministic non-overlapping subtitle cue timestamps spanning `[0, totalDurationSec]`. */
export function buildSubtitleTimeline(entry, totalDurationSec = null) {
    if (!entry) return [];
    const duration = Math.max(0.5, Number.isFinite(totalDurationSec) && totalDurationSec > 0 ? totalDurationSec : entry.defaultDurationSec);
    const turns = entry.turns && entry.turns.length > 0 ? entry.turns : [];
    if (turns.length === 0) return [];
    const weights = turns.map((t) => Math.max(8, t.text.length));
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let cursor = 0;
    return turns.map((t, idx) => {
        const share = (weights[idx] / totalWeight) * duration;
        const startSec = Number(cursor.toFixed(3));
        const endSec = idx === turns.length - 1
            ? Number(duration.toFixed(3))
            : Number(Math.min(duration, cursor + share).toFixed(3));
        cursor = endSec;
        return Object.freeze({
            index: idx,
            speaker: t.speaker,
            text: t.text,
            startSec,
            endSec
        });
    });
}

/** Return the active subtitle cue for a given playback offset in seconds. */
export function activeSubtitleAt(timeline, elapsedSec = 0) {
    if (!Array.isArray(timeline) || timeline.length === 0) return null;
    const t = Math.max(0, Number.isFinite(elapsedSec) ? elapsedSec : 0);
    for (const cue of timeline) {
        if (t >= cue.startSec && t < cue.endSec) return cue;
    }
    return t >= timeline[timeline.length - 1].endSec ? timeline[timeline.length - 1] : timeline[0];
}
