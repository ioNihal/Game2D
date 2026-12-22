import { CONFIG } from '../configs/config.js';
import { ARENA_THEME } from '../configs/arena.js';

/**
 * Renderer — owns the canvas/context, DPR-aware sizing, the arena background
 * (drawn from the config-driven ARENA_THEME), and the screen-shake transform
 * that wraps world layers (background, fighters, floating text). HUD/overlays
 * draw after endWorld() so they are never shaken.
 */
export default class Renderer {
    constructor(canvas) {
        this._canvas = canvas;
        this._ctx = canvas.getContext('2d');
    }

    /** The shared 2D context. */
    get ctx() { return this._ctx; }

    /**
     * Fit the canvas to the window and apply DPR for crisp rendering on
     * high-DPI displays. Drawing stays in logical (CONFIG) coordinates.
     */
    resize() {
        const dpr = window.devicePixelRatio || 1;
        this._dpr = dpr;
        this._canvas.width = Math.round(CONFIG.canvasWidth * dpr);
        this._canvas.height = Math.round(CONFIG.canvasHeight * dpr);
        this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const scaleX = window.innerWidth / CONFIG.canvasWidth;
        const scaleY = window.innerHeight / CONFIG.canvasHeight;
        const scale = Math.min(scaleX, scaleY);
        this._canvas.style.width = `${CONFIG.canvasWidth * scale}px`;
        this._canvas.style.height = `${CONFIG.canvasHeight * scale}px`;
    }

    //  World transform (screen shake)

    /** Save + translate by the shake offset. Call before world layers. */
    beginWorld(shakeX = 0, shakeY = 0) {
        this._ctx.save();
        this._ctx.translate(Math.round(shakeX), Math.round(shakeY));
    }

    /** Restore the transform — HUD/overlays draw after this (unshaken). */
    endWorld() {
        this._ctx.restore();
    }

    //  Background

    /**
     * Draws the arena from ARENA_THEME (configs/arena.js). Every layer can be
     * toggled/restyled via config; an optional backdrop image (asset key
     * 'arena_bg', injected by Game) is drawn behind everything.
     */
    drawBackground(ctx = this._ctx, backgroundImage = null) {
        const W = CONFIG.canvasWidth;
        const H = CONFIG.canvasHeight;
        const G = CONFIG.groundY;
        const theme = ARENA_THEME;
        const depth = this.stageMotion && this.stageMotion.mode !== 'off' ? theme.parallax : null;
        const view = depth ? this.stageMotion.sample() : null;
        const x = view ? -view.x : 0;
        const y = view ? -view.y * (depth.vertical ?? 0.45) : 0;

        if (theme.sky?.enabled !== false) this._drawSky(ctx, theme, W, G);
        if (theme.ground?.enabled !== false) this._drawGround(ctx, theme, W, H, G);
        if (backgroundImage) {
            const pad = depth?.backdrop ?? 0;
            const zoom = 1 + 2 * pad / Math.min(W, H);
            ctx.drawImage(backgroundImage, W * (1 - zoom) / 2 + x * pad,
                H * (1 - zoom) / 2 + y * pad, W * zoom, H * zoom);
        } else if (depth?.skyline) {
            this._drawSkyline(ctx, theme, W, G, x * depth.skyline, y * depth.skyline);
        }
        if (theme.floorLine?.enabled !== false) this._drawFloorLine(ctx, theme, W, G);

        if (theme.pillars?.enabled) {
            ctx.save();
            ctx.translate(x * (depth?.pillars ?? 0), 0);
            this._drawPillars(ctx, theme, W, G, y * (depth?.pillars ?? 0));
            ctx.restore();
        }
        if (theme.crowd?.enabled) {
            ctx.save();
            ctx.translate(x * (depth?.crowd ?? 0), y * (depth?.crowd ?? 0));
            this._drawCrowd(ctx, theme, W, G);
            ctx.restore();
        }
        if (theme.grid?.enabled) this._drawGrid(ctx, theme, W, H, G, x * (depth?.grid ?? 0));
        if (theme.footer?.enabled) this._drawFooter(ctx, theme, W, H, G);
    }

    //  Theme helpers

    _drawSkyline(ctx, theme, W, G, dx, dy) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, W, G);
        ctx.clip();
        for (const layer of [0.4, 1]) {
            for (let i = -2; i < W / 38 + 2; i++) {
                const left = i * 38 + dx * layer + layer * 18;
                const roof = G - (135 - 64 * layer) * (1 + 0.32 * Math.sin(i * 7.8 + layer * 9)) + dy * layer;
                ctx.fillStyle = '#08091e';
                ctx.globalAlpha = 0.23 + 0.45 * layer;
                ctx.fillRect(left, roof, 39, G - roof);
                ctx.fillStyle = theme.floorLine?.color ?? '#c084fc';
                ctx.globalAlpha = 0.09 + 0.16 * layer;
                for (let j = 0; j < 8; j++) {
                    if (Math.cos(i * 41 + j * 17) > 0) ctx.fillRect(left + 5 + (j % 3) * 9, roof + 7 + j * 6, 5, 2);
                }
            }
        }
        ctx.restore();
    }

    /** Vertical linear gradient from { pos, color } stops. */
    _makeVerticalGradient(ctx, y0, y1, stops) {
        const grad = ctx.createLinearGradient(0, y0, 0, y1);
        for (const s of stops ?? []) grad.addColorStop(s.pos, s.color);
        return grad;
    }

    _drawSky(ctx, theme, W, G) {
        ctx.fillStyle = this._makeVerticalGradient(ctx, 0, G, theme.sky?.colors);
        ctx.fillRect(0, 0, W, G);
    }

    _drawGround(ctx, theme, W, H, G) {
        ctx.fillStyle = this._makeVerticalGradient(ctx, G, H, theme.ground?.colors);
        ctx.fillRect(0, G, W, H - G);
    }

    _drawFloorLine(ctx, theme, W, G) {
        const fl = theme.floorLine ?? {};
        ctx.save();
        if (fl.glow) {
            ctx.shadowColor = fl.glow;
            ctx.shadowBlur = fl.glowBlur ?? 18;
        }
        ctx.strokeStyle = fl.color ?? '#c084fc';
        ctx.lineWidth = fl.width ?? 2;
        ctx.beginPath();
        ctx.moveTo(0, G);
        ctx.lineTo(W, G);
        ctx.stroke();
        ctx.restore();
    }

    _drawPillars(ctx, theme, W, G, dy) {
        for (const col of theme.pillars.columns ?? []) {
            const x = col.x < 0 ? W + col.x : col.x;
            this._drawPillar(ctx, theme, x, G, col, dy);
        }
    }

    _drawPillar(ctx, theme, x, groundY, col, dy) {
        const w = col.width ?? 25;
        const h = (col.height ?? 160) - dy;
        ctx.save();
        const grad = ctx.createLinearGradient(x, groundY - h, x + w, groundY - h);
        for (const s of theme.pillars.gradient ?? []) grad.addColorStop(s.pos, s.color);
        ctx.fillStyle = grad;
        ctx.fillRect(x, groundY - h, w, h);

        // Neon edge
        const e = theme.pillars.edge ?? {};
        if (e.glow) {
            ctx.shadowColor = e.glow;
            ctx.shadowBlur = e.glowBlur ?? 10;
        }
        ctx.strokeStyle = e.color ?? '#7c3aed';
        ctx.lineWidth = e.width ?? 1;
        ctx.strokeRect(x, groundY - h, w, h);
        ctx.restore();
    }

    _drawCrowd(ctx, theme, W, G) {
        const c = theme.crowd ?? {};
        ctx.save();
        ctx.globalAlpha = c.alpha ?? 0.18;
        ctx.fillStyle = c.color ?? '#4a1d6e';
        const spacing = c.spacing ?? 18;
        const radius = c.radius ?? 9;
        for (let i = 0; i < W; i += spacing) {
            const h = 20 + Math.sin(i * 0.3) * 8 + Math.sin(i * 0.7 + 1) * 5;
            ctx.beginPath();
            ctx.arc(i + 9, G - h, radius, Math.PI, 0);
            ctx.fill();
        }
        ctx.restore();
    }

    _drawGrid(ctx, theme, W, H, G, dx = 0) {
        const g = theme.grid ?? {};
        ctx.save();
        ctx.globalAlpha = g.alpha ?? 0.12;
        ctx.strokeStyle = g.color ?? '#c084fc';
        ctx.lineWidth = g.width ?? 1;

        // Project the back edge onto a wider foreground around one vanishing
        // point. The same depth ratio sets the spacing of the horizontal rows.
        const spread = Math.max(1, g.perspective ?? 2.3);
        const rows = g.rows ?? 5;
        ctx.beginPath();
        for (let r = 1; r < rows; r++) {
            const t = r / rows;
            const y = G + (H - G) * t / (spread * (1 - t) + t);
            ctx.moveTo(0, y);
            ctx.lineTo(W, y);
        }

        const cols = Math.max(1, g.cols ?? 12);
        for (let c = 0; c <= cols; c++) {
            const x = W * c / cols;
            ctx.moveTo(x, G);
            ctx.lineTo(W / 2 + (x - W / 2) * spread + dx, H);
        }
        ctx.stroke();
        ctx.restore();
    }

    _drawFooter(ctx, theme, W, H, G) {
        const f = theme.footer ?? {};
        ctx.fillStyle = f.color ?? '#0d0810';
        const off = f.offsetY ?? 1;
        ctx.fillRect(0, G + off, f.leftWidth ?? 120, H - G - off);
        ctx.fillRect(W - (f.rightWidth ?? 145), G + off, f.rightWidth ?? 145, H - G - off);
    }
}
