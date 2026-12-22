export function sparks({ config }) {
    const bursts = [];
    return {
        onHit({ target, blocked, x }) {
            const bounds = target.getHurtboxBounds();
            bursts.push({
                x, y: bounds.y + bounds.height / 2, age: 0,
                color: blocked ? config.blockColor : config.hitColor,
            });
        },
        update() {
            for (let i = bursts.length - 1; i >= 0; i--) {
                if (++bursts[i].age >= config.lifetime) bursts.splice(i, 1);
            }
        },
        draw(ctx) {
            for (const burst of bursts) {
                const t = burst.age / config.lifetime;
                ctx.globalAlpha = 1 - t;
                ctx.strokeStyle = burst.color;
                ctx.lineWidth = config.width;
                ctx.beginPath();
                for (let i = 0; i < config.count; i++) {
                    const angle = i * 2 * Math.PI / config.count;
                    const dx = Math.cos(angle) * config.radius;
                    const dy = Math.sin(angle) * config.radius;
                    ctx.moveTo(burst.x + dx * t, burst.y + dy * t);
                    ctx.lineTo(burst.x + dx * (0.4 + 0.6 * t), burst.y + dy * (0.4 + 0.6 * t));
                }
                ctx.stroke();
            }
        },
        reset() { bursts.length = 0; },
    };
}
