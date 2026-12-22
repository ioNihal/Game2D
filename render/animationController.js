/**
 * AnimationController — drives frame-by-frame sprite playback.
 * Handles looping vs. one-shot animations and horizontal flip for
 * left-facing characters.
 */
export class AnimationController {
    /**
     * @param {Record<string, { frameCount: number, frameDuration: number, loop: boolean, imageKeys: string[] }>} animationsConfig
     * @param {import('../utils/assetLoader.js').default} assetLoader
     */
    constructor(animationsConfig, assetLoader) {
        this._config = animationsConfig;
        this._loader = assetLoader;
        this.current = 'idle';
        this._frameIndex = 0;
        this._frameTimer = 0;
    }

    //  Control

    /** Switch to `key`; resets to frame 0 only when the key actually changes. */
    setAnimation(key, restart = false) {
        if (this.current === key && !restart) return;
        this.current = key;
        this._frameIndex = 0;
        this._frameTimer = -1;
    }

    /** Advances the frame timer; must be called once per game frame. */
    update(state, timer, attack) {
        const anim = this._config[this.current];
        if (!anim) return;
        if (attack && anim.impact != null && state.startsWith('attack_')) {
            const { impact, impactEnd = impact, frameCount } = anim;
            const windup = attack.startup + attack.hitFrame;
            if (state === 'attack_startup' || (state === 'attack_active' && timer < attack.hitFrame)) {
                const elapsed = state === 'attack_startup' ? timer : attack.startup + timer;
                this._frameIndex = Math.floor(impact * elapsed / windup);
            } else if (state === 'attack_active' || timer < attack.hitFrame) {
                // A hitbox lives for `active` steps starting on hitFrame, including
                // the first recovery step when hitFrame is 1.
                const age = (state === 'attack_active' ? timer : attack.active + timer) - attack.hitFrame;
                this._frameIndex = impact + Math.floor(age * (impactEnd - impact + 1) / attack.active);
            } else {
                const remaining = frameCount - impactEnd - 1;
                this._frameIndex = !remaining ? impactEnd
                    : impactEnd + 1 + Math.floor((timer - attack.hitFrame) * remaining /
                        Math.max(1, attack.recovery - attack.hitFrame));
            }
            return;
        }

        this._frameTimer++;
        if (this._frameTimer >= anim.frameDuration) {
            this._frameTimer = 0;
            this._frameIndex++;
            if (this._frameIndex >= anim.frameCount) {
                this._frameIndex = anim.loop ? 0 : anim.frameCount - 1;
            }
        }
    }

    //  Rendering

    /**
     * Draws the current frame onto `ctx`.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} width
     * @param {number} height
     * @param {boolean} [facingRight=true]
     * @param {number} [drawOffsetY]  — vertical nudge; falls back to the
     *                                  sprite config's drawOffsetY, then 70
     */
    draw(ctx, x, y, width, height, facingRight = true, drawOffsetY) {
        this.drawFrame(ctx, this.current, this._frameIndex, x, y, width, height, facingRight, drawOffsetY);
    }

    // Preview a pose without advancing or restarting gameplay animation.
    drawFrame(ctx, key, frame, x, y, width, height, facingRight = true, drawOffsetY) {
        const anim = this._config[key];
        if (!anim) {
            ctx.fillStyle = '#888';
            ctx.fillRect(x, y, width, height);
            return;
        }

        const imageKey = anim.sheet?.url ?? anim.imageKeys[frame];
        const img = this._loader.getImage(imageKey);

        if (!img) {
            ctx.fillStyle = '#f0f';
            ctx.fillRect(x, y, width, height);
            return;
        }

        if (anim.sheet) {
            const { columns, cellWidth, cellHeight, scale = 1 } = anim.sheet;
            const cell = anim.first + frame;
            const w = cellWidth * scale;
            const h = cellHeight * scale;
            ctx.save();
            ctx.translate(x + width / 2, y + height + (drawOffsetY ?? anim.drawOffsetY ?? 0));
            if (!facingRight) ctx.scale(-1, 1);
            ctx.drawImage(img, cell % columns * cellWidth, Math.floor(cell / columns) * cellHeight,
                cellWidth, cellHeight, -w / 2, -h, w, h);
            ctx.restore();
            return;
        }
        const offsetY = drawOffsetY ?? anim.drawOffsetY ?? 70;
        const drawY = y + offsetY;

        if (facingRight) {
            ctx.drawImage(img, x, drawY, width, height);
        } else {
            ctx.save();
            ctx.translate(x + width / 2, drawY + height / 2);
            ctx.scale(-1, 1);
            ctx.drawImage(img, -width / 2, -height / 2, width, height);
            ctx.restore();
        }
    }

    /**
     * Re-draws the current frame with a white hit-flash tint.
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x
     * @param {number} y
     * @param {number} width
     * @param {number} height
     * @param {boolean} [facingRight=true]
     * @param {number} [drawOffsetY=0]  — vertical nudge; falls back to the sprite config
     * @param {number} [alpha=0.65]  — flash opacity (caller fades it over time)
     */
    drawFlash(ctx, x, y, width, height, facingRight = true, drawOffsetY, alpha = 0.65) {
        ctx.save();
        ctx.globalAlpha = alpha;
        try {
            ctx.filter = 'brightness(0) invert(1)';
        } catch (e) {
            // Fallback for browsers with strict filter security or incomplete support
        }
        this.draw(ctx, x, y, width, height, facingRight, drawOffsetY);
        ctx.restore();
    }
}
