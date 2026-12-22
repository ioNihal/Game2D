import { CONFIG } from './config.js';
import { getCharacter } from './characters/index.js';

// Slots own spawn positions, so either side can use any registered fighter.
export const SETUP = {
    player: { character: 'player', x: 100, facingRight: true },
    enemy: { character: 'enemy', rightInset: 100, facingRight: false },
    arena: 'neon-arena',
};

export function resolveSlot(slot) {
    const character = getCharacter(slot.character);
    if (!character) throw new Error(`Unknown character: ${slot.character}`);
    const x = slot.x ?? CONFIG.canvasWidth - slot.rightInset - character.physics.width;
    if (!Number.isFinite(x)) throw new Error(`Invalid spawn for ${slot.character}`);
    return {
        ...character,
        start: { x, facingRight: slot.facingRight },
    };
}
