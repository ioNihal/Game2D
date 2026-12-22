// Generate two small textures once. The browser scales the displacement map
// to the whole screen; moving a tiled noise layer needs no game-loop work.
function texture(size, pixel) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            image.data.set(pixel(2 * x / (size - 1) - 1, 2 * y / (size - 1) - 1), 4 * (y * size + x));
        }
    }
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
}

export default function setupCRT(settings) {
    const warp = document.getElementById('crtWarp');
    const glass = document.getElementById('crtGlass');
    const resize = () => {
        // Keep the maximum shift small enough for touch targets near the edges.
        warp.setAttribute('scale', Math.min(32, innerHeight * 0.04));
    };
    let initialized = false;
    function apply({ crt }) {
        if (crt && !initialized) {
            const map = document.getElementById('crtMap');
            map.setAttribute('href', texture(128, (x, y) => [
                127.5 + 127 * x * y * y, 127.5 + 127 * y * x * x, 0, 255,
            ]));
            const grain = texture(160, () => {
                const v = Math.random() * 255;
                return [v, v, v, 255];
            });
            glass.style.setProperty('--grain', `url(${grain})`);
            resize();
            window.addEventListener('resize', resize);
            initialized = true;
        }
        document.body.classList.toggle('crt', crt);
    }
    apply(settings.getAll());
    settings.onChange(apply);
}
