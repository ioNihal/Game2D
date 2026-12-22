// Only the middle copy is exposed to assistive technology. Its two neighbors
// allow scrolling in either direction without adding nodes on every loop.
export default class AboutRoll {
    constructor(view, toggle) {
        this.view = view;
        this.toggle = toggle;
        this.content = view.firstElementChild;
        for (const side of ['before', 'after']) {
            const copy = this.content.cloneNode(true);
            copy.setAttribute('aria-hidden', 'true');
            this.content[side](copy);
        }
        toggle.addEventListener('click', () => this.setPlaying(!this.playing));
        const pause = () => this.setPlaying(false);
        view.addEventListener('wheel', pause, { passive: true });
        view.addEventListener('pointerdown', pause);
        view.addEventListener('keydown', event => {
            if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Space'].includes(event.code)) pause();
        });
        view.addEventListener('scroll', () => {
            if (!this.playing) this._wrap(view.scrollTop);
        });
    }

    open() {
        this.view.scrollTop = this.content.offsetHeight;
        this.setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        this.toggle.focus({ preventScroll: true });
    }

    _wrap(position) {
        const height = this.content.offsetHeight;
        if (!height) return position;
        if (position >= height * 2) position -= height;
        else if (position < height) position += height;
        this.view.scrollTop = position;
        return position;
    }

    setPlaying(playing) {
        cancelAnimationFrame(this.frame);
        this.playing = playing;
        this.toggle.textContent = playing ? 'Pause Scroll' : 'Resume Scroll';
        if (!playing) return;
        let previous = performance.now();
        let position = this.view.scrollTop;
        const tick = now => {
            // Preserve subpixel travel even when scrollTop rounds to an integer.
            position = this._wrap(position + Math.min(80, now - previous) * 0.028);
            previous = now;
            this.frame = requestAnimationFrame(tick);
        };
        this.frame = requestAnimationFrame(tick);
    }
}
