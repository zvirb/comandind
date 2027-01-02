export {
    AUDIO_STORAGE_KEY,
    AUDIO_BUSES,
    MAX_WORLD_SFX_VOICES,
    MIN_WEAPON_RETRIGGER_MS,
    DS18_BUS_SPECS,
    DEFAULT_BUS_VOLUMES,
    DUCK_GAIN_DB,
    dbToGain,
    clampVolume,
    createAudioSettings,
    computeEffectiveBusGain,
    loadAudioSettings,
    saveAudioSettings
} from "./audioSettings.js";
export { AudioEngine } from "./AudioEngine.js";
export { GameAudio } from "./GameAudio.js";
export { MatchSounds } from "./MatchSounds.js";
export { AnimalSoundBank } from "./AnimalSoundBank.js";
export { AnimalSoundscape } from "./AnimalSoundscape.js";
export {
    ALLOWED_ANIMAL_LICENSES,
    ANIMAL_CATEGORIES,
    ANIMAL_SPECIES_META,
    BIOME_AMBIENT_BIRDS,
    MAX_ANIMAL_VOICES,
    NON_ANIMAL_SPRITE_IDS,
    SHOT_QUIET_MS,
    SPRITE_TO_ANIMAL_SOUND,
    hearAnimal,
    isShotQuieted,
    pickBiomeBird,
    pitchForAnimal,
    resolveAnimalSound
} from "./animalSoundCatalog.js";
export { AnnouncerVoice } from "./AnnouncerVoice.js";
export {
    ANNOUNCER_LINES,
    ANNOUNCER_LINE_LIST,
    ANNOUNCER_MAX_P2_QUEUE,
    ANNOUNCER_PRIORITIES,
    ANNOUNCER_TIER_RULES,
    resolveAnnouncerId
} from "./announcerCatalog.js";
export { ChronicleAudio } from "./ChronicleAudio.js";
export {
    CHRONICLE_BY_ID,
    CHRONICLE_ENTRIES,
    CHRONICLE_VOICE_IDS,
    activeSubtitleAt,
    buildSubtitleTimeline,
    getStoryboardPanelAudio
} from "./chronicleCatalog.js";
export {
    CHRONICLE_FOLEY_CUES,
    CHRONICLE_FOLEY_LIST,
    CHRONICLE_FOLEY_PEAK_CEILING_DB,
    renderChronicleFoley
} from "./chronicleFoley.js";
