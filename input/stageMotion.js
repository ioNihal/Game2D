import { clamp } from '../utils/math.js';

// Normalized camera input only. No movement is sent to the fighters.
export default class StageMotion {
    constructor(settings, bus) {
        this._settings = settings;
        this._bus = bus;
        this._pointer = event => {
            if (event.pointerType === 'touch') return;
            this._targetX = clamp(event.clientX / innerWidth * 2 - 1, -1, 1);
            this._targetY = clamp(event.clientY / innerHeight * 2 - 1, -1, 1);
        };
        this._center = () => {
            this._neutral = null;
            this._targetX = this._targetY = 0;
        };
        this._tilt = event => {
            if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
            clearTimeout(this._timeout);
            // Project gravity into screen coordinates. Raw beta/gamma can wrap
            // abruptly as a landscape phone passes through vertical.
            const radians = Math.PI / 180;
            const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * radians;
            const beta = event.beta * radians, gamma = event.gamma * radians;
            const x = Math.sin(gamma) * Math.cos(beta), y = Math.sin(beta);
            const roll = x * Math.cos(angle) + y * Math.sin(angle);
            const pitch = Math.atan2(y * Math.cos(angle) - x * Math.sin(angle),
                Math.cos(beta) * Math.cos(gamma));
            this._neutral ??= { roll, pitch };
            const delta = pitch - this._neutral.pitch;
            this._targetX = clamp((roll - this._neutral.roll) / Math.sin(18 * radians), -1, 1);
            this._targetY = clamp(Math.atan2(Math.sin(delta), Math.cos(delta)) / (18 * radians), -1, 1);
        };
        settings.onChange(({ parallax }) => this._select(parallax));
        this._select(settings.parallax);
    }

    _select(mode) {
        if (mode === this.mode) return;
        this.mode = mode;
        this._listeners?.abort();
        clearTimeout(this._timeout);
        this._center();
        this.x = this.y = 0;
        this._bus.emit('parallax:status', '');
        if (mode === 'off') return;

        this._listeners = new AbortController();
        const { signal } = this._listeners;
        window.addEventListener('blur', this._center, { signal });
        if (mode === 'pointer') {
            window.addEventListener('pointermove', this._pointer, { signal });
            document.documentElement.addEventListener('pointerleave', this._center, { signal });
            return;
        }

        const unavailable = message => {
            if (signal.aborted) return;
            this._settings.update({ parallax: 'off' });
            this._bus.emit('parallax:status', message);
        };
        const sensor = window.DeviceOrientationEvent;
        if (!window.isSecureContext || !sensor) {
            unavailable('Phone tilt requires HTTPS and a supported device.');
            return;
        }
        const connect = async () => {
            try {
                if (sensor.requestPermission && await sensor.requestPermission() !== 'granted') {
                    unavailable('Tilt permission denied. Try Mouse pointer instead.');
                    return;
                }
            } catch {
                unavailable('Could not access tilt. Enable motion access and try again.');
                return;
            }
            if (signal.aborted) return;
            window.addEventListener('orientationchange', this._center, { signal });
            screen.orientation?.addEventListener('change', this._center, { signal });
            window.addEventListener('deviceorientation', this._tilt, { signal });
            this._timeout = setTimeout(() => unavailable('No tilt data received. Check motion access.'), 4000);
        };
        // iOS requires a gesture, including when restoring a saved preference.
        if (sensor.requestPermission && !navigator.userActivation?.isActive) {
            window.addEventListener('click', connect, { once: true, signal });
        } else {
            connect();
        }
    }

    sample() {
        const now = performance.now();
        const blend = 1 - Math.exp(-Math.min(100, now - (this._last ?? now)) / 105);
        this._last = now;
        this.x += (this._targetX - this.x) * blend;
        this.y += (this._targetY - this.y) * blend;
        return this;
    }
}
