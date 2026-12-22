import { KEY_TO_ACTION } from './keyBindings.js';

/**
 * InputHandler — tracks held actions and presses since the last step.
 * Mobile/touch code injects actions via setVirtualDown/Up.
 */
export default class InputHandler {
    constructor() {
        /** @type {Record<string, boolean>} */
        this._down = {};
        this._pressed = new Set();

        window.addEventListener('keydown', e => {
            const action = KEY_TO_ACTION[e.code];
            if (action) this.setVirtualDown(action);
        });

        window.addEventListener('keyup', e => {
            const action = KEY_TO_ACTION[e.code];
            if (action) this._down[action] = false;
        });
    }

    //  Query

    /** True while the action is held. */
    isDown(action) {
        return !!this._down[action];
    }

    /** True only on the first frame the action was activated (rising edge). */
    justPressed(action) {
        return this._pressed.has(action);
    }

    //  Virtual inputs (touch / mobile)

    setVirtualDown(action) {
        // Keep short taps until the next simulation step, including during hit-stop.
        if (!this._down[action]) this._pressed.add(action);
        this._down[action] = true;
    }
    setVirtualUp(action) { this._down[action] = false; }

    //  Frame update

    /** Must be called at the END of each game frame. */
    update() {
        this._pressed.clear();
    }
}
