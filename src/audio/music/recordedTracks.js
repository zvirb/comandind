/**
 * Recorded gameplay music tracks imported by `scripts/audio/import-tracks.mjs`.
 * Re-run that script after downloading more tracks to add them and clean up
 * duplicates from Downloads.
 */
import { BASE_URL } from "../../utils/buildInfo.js";

export const RECORDED_TRACKS = Object.freeze([
    { id: "beyond-the-glass", title: "Beyond the Glass", mood: "calm", src: BASE_URL + "assets/music/beyond_the_glass.mp3", level: 0.85 },
    { id: "concrete-protocol", title: "Concrete Protocol", mood: "calm", src: BASE_URL + "assets/music/concrete_protocol.mp3", level: 0.85 },
    { id: "heavy-treads", title: "Heavy Treads", mood: "calm", src: BASE_URL + "assets/music/heavy_treads.mp3", level: 0.85 },
    { id: "metal-bleeds-into-sand", title: "Metal Bleeds into Sand", mood: "skirmish", src: BASE_URL + "assets/music/metal_bleeds_into_sand.mp3", level: 0.85 },
    { id: "mission-on-repeat", title: "Mission on Repeat", mood: "calm", src: BASE_URL + "assets/music/mission_on_repeat.mp3", level: 0.85 },
    { id: "orders-complete", title: "Orders Complete", mood: "skirmish", src: BASE_URL + "assets/music/orders_complete.mp3", level: 0.85 },
    { id: "perfect-advance", title: "Perfect Advance", mood: "skirmish", src: BASE_URL + "assets/music/perfect_advance.mp3", level: 0.85 },
    { id: "steel-on-impact", title: "Steel on Impact", mood: "climax", src: BASE_URL + "assets/music/steel_on_impact.mp3", level: 0.85 },
    { id: "strike-the-killing-belt", title: "Strike the Killing Belt", mood: "calm", src: BASE_URL + "assets/music/strike_the_killing_belt.mp3", level: 0.85 },
    { id: "the-dawn-offensive", title: "The Dawn Offensive", mood: "calm", src: BASE_URL + "assets/music/the_dawn_offensive.mp3", level: 0.85 },
    { id: "the-engine-stands-still", title: "The Engine Stands Still", mood: "calm", src: BASE_URL + "assets/music/the_engine_stands_still.mp3", level: 0.85 },
    { id: "we-are-the-storm", title: "We Are the Storm", mood: "climax", src: BASE_URL + "assets/music/we_are_the_storm.mp3", level: 0.85 },
    { id: "where-the-world-begins", title: "Where the World Begins", mood: "calm", src: BASE_URL + "assets/music/where_the_world_begins.mp3", level: 0.85 }
]);
