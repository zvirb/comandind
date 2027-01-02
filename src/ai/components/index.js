/**
 * AI Components Module
 * Exports Q-learning and experience replay components for ECS integration
 */

import { QLearningComponent } from "./QLearningComponent.js";
import { ExperienceBuffer } from "./ExperienceBuffer.js";

export { QLearningComponent, ExperienceBuffer };

// Re-export for convenience
export default {
    QLearningComponent,
    ExperienceBuffer
};