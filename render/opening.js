import { CONFIG } from '../configs/config.js';
import { buildAnimationsConfig } from '../entities/characterFactory.js';
import { AnimationController } from './animationController.js';

const progress = (t, start, end) => Math.min(1, Math.max(0, (t - start) / (end - start)));
const ease = t => 1 - (1 - t) ** 3;

// Separate preview tracks let the portraits pose while both fighters stay at spawn.
export default class Opening {
    constructor(player, enemy, loader) {
        this.sides = [player, enemy].map(character => {
            const clips = buildAnimationsConfig(character);
            const idle = [character.animations?.idle, 'idle', ...Object.keys(clips)].find(key => clips[key]);
            const pose = [character.intro?.pose, character.animations?.attack_active,
                character.attacks.find(a => a.big)?.animKey, idle].find(key => clips[key]);
            return { character, clips, idle, pose, animator: new AnimationController(clips, loader) };
        });
    }

    draw(ctx, t) {
        ctx.save();
        ctx.scale(CONFIG.canvasWidth / 800, CONFIG.canvasHeight / 450);
        ctx.fillStyle = '#080713';
        ctx.fillRect(0, 0, 800, 450);
        ctx.globalAlpha = 1 - progress(t, 0.92, 1);
        this._panel(ctx, 0, t);
        this._panel(ctx, 1, t);

        const clash = ease(progress(t, 0.55, 0.67));
        if (clash > 0) {
            ctx.save();
            ctx.globalAlpha *= clash;
            ctx.translate(400, 220);
            const zoom = 2.2 - 1.2 * clash;
            ctx.scale(zoom, zoom);
            ctx.rotate(-0.12);
            ctx.font = 'italic 100px "Jersey 10", sans-serif';
            ctx.textAlign = 'center';
            ctx.lineWidth = 13;
            ctx.strokeStyle = '#100b20';
            ctx.strokeText('VS', 0, 28);
            ctx.fillStyle = '#fff3b5';
            ctx.fillText('VS', 0, 28);
            ctx.restore();
        }
        ctx.restore();
    }

    _panel(ctx, index, t) {
        const { character, clips, animator, idle, pose: poseKey } = this.sides[index];
        const dir = index ? -1 : 1;
        const enter = ease(progress(t, index * 0.23, index * 0.23 + 0.24));
        const color = character.intro?.color ?? (index ? '#ff3957' : '#16dfff');
        const name = character.intro?.name ?? character.displayName ?? character.id;
        ctx.save();
        ctx.translate(index * 800 - dir * 460 * (1 - enter), 0);
        ctx.scale(dir, 1);
        ctx.beginPath();
        ctx.moveTo(0, 44);
        ctx.lineTo(397 + dir * 47, 44);
        ctx.lineTo(397 - dir * 47, 400);
        ctx.lineTo(0, 400);
        ctx.closePath();
        ctx.clip();
        const bg = ctx.createRadialGradient(195, 200, 10, 195, 200, 290);
        bg.addColorStop(0, color);
        bg.addColorStop(1, '#110b24');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 44, 450, 356);
        ctx.save();
        ctx.transform(1, -0.16, 0, 1, 0, 0);
        ctx.fillStyle = '#09072366';
        for (let i = 0; i < 32; i++) {
            const x = (i * 173 + t * (550 + i * 16)) % 700 - 220;
            ctx.fillRect(x, 48 + i * 14, 70 + (i % 5) * 37, i % 4 + 1);
        }
        ctx.restore();

        const pose = progress(t, 0.46 + index * 0.04, 0.61);
        const key = pose > 0 ? poseKey : idle;
        const clip = clips[key];
        const frame = key === idle ? Math.floor(t * CONFIG.openingMs * 0.06 / (clip.frameDuration || 7)) % clip.frameCount
            : Math.round(pose * Math.min(clip.impact ?? Infinity, clip.frameCount - 1));
        const { width, height } = character.physics;
        const { zoom = 1, offsetX = 0, offsetY = 0 } = character.intro ?? {};
        const sheet = clips[idle].sheet;
        const portraitHeight = character.sprites[idle].hurtbox?.height ||
            (sheet ? sheet.cellHeight * (sheet.scale ?? 1) : height);
        const scale = (325 + t * 45) * zoom / portraitHeight;
        ctx.save();
        ctx.translate(176 + 15 * pose + offsetX, 415 + offsetY);
        ctx.scale(scale, scale);
        animator.drawFrame(ctx, key, frame, -width / 2, -height, width, height);
        ctx.restore();

        ctx.fillStyle = '#080713ef';
        ctx.fillRect(0, 307, 450, 93);
        ctx.fillStyle = color;
        ctx.fillRect(0, 307, 450, 3);
        ctx.scale(dir, 1);
        ctx.textAlign = index ? 'right' : 'left';
        ctx.font = '20px "Jersey 10", sans-serif';
        ctx.fillText(index ? 'CPU' : 'PLAYER 01', dir * 43, 335);
        ctx.fillStyle = 'white';
        ctx.font = '64px "Jersey 10", sans-serif';
        ctx.fillText(name.toUpperCase(), dir * 40, 385, 280);
        ctx.restore();
    }
}
