import { MECHANICS } from '../configs/mechanics.js';

export default class Mechanics {
    constructor() {
        this._modules = new Map();
        this._freezeFrames = 0;
    }

    register(fighter, opponent, character, slot, input) {
        const modules = [];
        for (const [id, defaults] of Object.entries(MECHANICS)) {
            const config = { ...defaults, ...character.mechanics?.[id], ...slot.mechanics?.[id] };
            if (!config.enabled) continue;
            modules.push(config.create({
                config, fighter, opponent, input,
                freeze: frames => {
                    if (!Number.isSafeInteger(frames) || frames < 0) {
                        throw new Error(`${id}: freeze duration must be a non-negative frame count`);
                    }
                    this._freezeFrames = Math.max(this._freezeFrames, frames);
                },
            }));
        }
        this._modules.set(fighter, modules);
    }

    onHit(hit) {
        for (const mod of this._modules.get(hit.attacker)) mod.onHit?.(hit);
        for (const mod of this._modules.get(hit.target)) mod.onReceiveHit?.(hit);
    }

    consumeFreeze() {
        if (this._freezeFrames > 0) {
            this._freezeFrames--;
            return true;
        }
        return false;
    }

    update(fighter) {
        for (const mod of this._modules.get(fighter)) mod.update?.();
    }

    draw(ctx) {
        for (const modules of this._modules.values()) {
            for (const mod of modules) {
                if (!mod.draw) continue;
                ctx.save();
                mod.draw(ctx);
                ctx.restore();
            }
        }
    }

    reset() {
        this._freezeFrames = 0;
        for (const modules of this._modules.values()) {
            for (const mod of modules) mod.reset?.();
        }
    }
}
