import { CONFIG } from '../configs/config.js';
import { aabbOverlap } from '../utils/math.js';

// Commit one complete input sample per tick, even during stun and recovery.
// Releasing a button must clear its edge before another press can fire.
class VirtualInput {
    constructor() { this.reset(); }
    reset() { this.held = new Set(); this.previous = new Set(); }
    isDown(action) { return this.held.has(action); }
    justPressed(action) { return this.held.has(action) && !this.previous.has(action); }
    apply(actions) {
        this.previous = this.held;
        this.held = new Set(actions);
    }
}

const DEFAULTS = {
    preferredRange: 67, reactionDelay: 7, mistakeChance: 0.15,
    blockProbability: 0.55, retreatProbability: 0.15, jumpProbability: 0.05,
    aggressionMult: 1, comboWindow: 20, baitChance: 0.4, hesitation: 6,
    chaseDelay: 24, chaseBurst: 28, chaseRest: 18, spacing: 38,
};

export default class AIController {
    constructor(fighter, opponent, { characterConfig = {}, difficulty = 'normal' } = {}) {
        this.fighter = fighter;
        this.opponent = opponent;
        this._config = characterConfig;
        this._input = new VirtualInput();
        this.setDifficulty(difficulty);
        this.reset();
    }

    getInput() { return this._input; }

    setDifficulty(level) {
        const { easy, normal, hard, ...base } = this._config.ai ?? {};
        this._tuning = { ...DEFAULTS, ...base, ...({ easy, normal, hard })[level] };
    }

    reset() {
        this._input.reset();
        this.intent = 'approach';
        this._lastMove = null;
        this._guardReads = 0;
        this._threatAge = 0;
        this._defense = null;
        this._retreat = 0;
        this._guard = 0;
        this._followUp = 0;
        this._wait = null;
        this._triedJump = false;
        this._wasLeaving = false;
        this._chaseWait = 0;
        this._chaseSteps = 0;
    }

    // Learn from confirmed results, not from the player's input buffer.
    onHit({ attacker, blocked }) {
        if (attacker !== this.fighter) {
            this._retreat = 0;
            this._wait = null;
            return;
        }
        if (blocked) {
            this._guardReads = Math.min(3, this._guardReads + 1);
        } else {
            this._guardReads = Math.max(0, this._guardReads - 1);
            this._followUp = this._tuning.comboWindow;
        }
    }

    update() {
        const p = this.opponent;
        const threat = p.state === 'attack_startup' || p.state === 'attack_active';
        this._threatAge = threat ? this._threatAge + 1 : 0;
        if (!threat) this._defense = null;
        this._input.apply(this._decide());
    }

    _act(intent, ...actions) {
        this.intent = intent;
        return actions;
    }

    _decide() {
        const f = this.fighter, p = this.opponent, t = this._tuning;
        const dx = p.x + p.width / 2 - f.x - f.width / 2;
        const distance = Math.abs(dx);
        const toward = dx > 0 ? 'moveRight' : 'moveLeft';
        const away = dx > 0 ? 'moveLeft' : 'moveRight';
        const space = dx > 0 ? f.x : CONFIG.canvasWidth - f.width - f.x;
        const canRetreat = space > f.getWalkSpeed() * 4;

        // React to actual movement, not a held direction against a wall.
        const leaving = p.state === 'walk' && dx * p.vx > 0 &&
            (p.vx > 0 ? p.x + p.width < CONFIG.canvasWidth : p.x > 0);
        if (leaving && !this._wasLeaving && this._chaseWait === 0) {
            this._chaseWait = t.chaseDelay;
            this._chaseSteps = 0;
        }
        this._wasLeaving = leaving;
        if (!leaving) this._chaseSteps = 0;
        if (this._chaseWait > 0) this._chaseWait--;

        if (f.state === 'ko' || p.state === 'ko') return this._act('finished');
        if (f.state.startsWith('attack_')) return this._act('committed');
        if (f.stunTimer || f.state === 'hitstun') {
            return f.state === 'block' ? this._act('guard', 'block') : this._act('stunned');
        }
        if (!f.onGround) {
            if (!f.attackCooldown && this._moves(true).length) return this._act('air strike', 'lightPunch');
            return this._act('airborne');
        }

        // Roll once per threat, after seeing the attack for the reaction delay.
        if (this._threatAge > t.reactionDelay && distance < t.preferredRange + 50) {
            if (!this._defense) {
                this._defense = Math.random() < t.mistakeChance ? 'miss'
                    : (!canRetreat || Math.random() < t.blockProbability ? 'guard' : 'evade');
            }
            if (this._defense === 'guard') return this._act('guard', 'block');
            if (this._defense === 'evade' && canRetreat) return this._act('evade', away);
        }

        const recovering = p.state === 'attack_recovery';
        const followUp = this._followUp > 0;
        if (followUp && !f.attackCooldown) this._followUp--;
        if (this._guard > 0 && !recovering) {
            this._guard--;
            return this._act('bait', 'block');
        }
        if (this._retreat > 0 && canRetreat && !recovering) {
            this._retreat--;
            return this._act('retreat', away);
        }
        this._retreat = this._guard = 0;

        if (distance < t.spacing && canRetreat && !recovering && !leaving) {
            this._retreat = Math.ceil((t.preferredRange - distance) / f.getWalkSpeed());
            return this._act('retreat', away);
        }
        if (!recovering && !this._threatAge && (leaving || distance > t.preferredRange)) {
            if (this._chaseWait > 0) return this._act('hold ground');
            if (leaving && ++this._chaseSteps > t.chaseBurst) {
                this._chaseSteps = 0;
                this._chaseWait = t.chaseRest;
                return this._act('hold ground');
            }
        } else {
            this._chaseWait = 0;
        }

        if (distance > t.preferredRange + 40) {
            this._wait = null;
            if (!this._triedJump && f.state === 'walk' && distance < t.preferredRange + 110) {
                this._triedJump = true;
                if (Math.random() < t.jumpProbability) return this._act('jump in', toward, 'jump');
            }
            return this._act('approach', toward);
        }
        this._triedJump = false;
        if (distance > 2 && f.facingRight !== (dx > 0)) return this._act('turn', toward);

        if (f.attackCooldown > 0 && !followUp) {
            if (this.intent === 'committed' && canRetreat && Math.random() < t.retreatProbability) {
                this._retreat = 5;
                return this._act('retreat', away);
            }
            return distance > t.preferredRange ? this._act('approach', toward) : this._act('cover', 'block');
        }

        const moves = this._moves(false);
        if (!moves.length || (distance > t.preferredRange && !recovering)) {
            return distance > 12 ? this._act('approach', toward) : this._act('wait');
        }
        // Stop walking before striking: walk velocity otherwise carries through
        // the entire attack, often taking the fighter past the target.
        if (f.state !== 'idle' || f.attackCooldown > 0) return this._act('plant');

        if (recovering && p.currentAttack) {
            const left = p.currentAttack.recovery - p.stateTimer;
            const punish = moves.filter(m => m.attack.startup + m.attack.hitFrame <= left)
                .sort((a, b) => b.attack.damage - a.attack.damage)[0];
            if (punish && Math.random() >= t.mistakeChance) return this._strike(punish, 'punish');
        }

        if (this._wait === null) {
            const mistake = Math.random() < t.mistakeChance;
            this._wait = followUp ? 0 : Math.floor(Math.random() * t.hesitation / t.aggressionMult)
                + (mistake ? t.reactionDelay : 0);
            // A single feint per approach. Never loop forever against held block.
            if (p.state === 'block' && Math.random() < t.baitChance * this._guardReads / 3) {
                this._guard = 5 + Math.floor(Math.random() * 9);
                return this._act('bait', 'block');
            }
        }
        if (this._wait > 0) {
            this._wait--;
            return this._act('wait');
        }
        const weighted = moves.map(move => {
            const a = move.attack;
            let weight = a.aiWeight ?? 1;
            if (a.name === this._lastMove && moves.length > 1) weight *= 0.35;
            if (p.state === 'block' && a.big) weight *= 1 + this._guardReads;
            if (followUp || this._threatAge) weight /= a.startup + 1;
            return { move, weight };
        });
        let roll = Math.random() * weighted.reduce((sum, item) => sum + item.weight, 0);
        const choice = weighted.find(item => (roll -= item.weight) <= 0);
        return this._strike(choice.move, followUp ? 'follow up' : 'pressure');
    }

    _strike(move, intent) {
        this._wait = null;
        this._lastMove = move.attack.name;
        this._followUp = 0;
        return this._act(intent, move.action);
    }

    // Use the actual move bindings and mirrored hitboxes rather than a fixed
    // distance threshold that can leave short punches swinging at empty air.
    _moves(air) {
        const f = this.fighter;
        const target = this.opponent.getHurtboxBounds();
        const actions = air ? ['airPunch'] : ['lightPunch', 'heavyPunch', 'sweepKick'];
        const moves = [];
        for (const action of actions) {
            const name = this._config.controls?.[action] ?? action;
            const a = f.attacks.find(move => move.name === name);
            if (!a || a.allowAI === false || (!air && a.aiAirOnly)) continue;
            const x = f.x + (f.facingRight ? a.offsetX : f.width - a.offsetX - a.width);
            if (aabbOverlap({ x, y: f.y + a.offsetY, width: a.width, height: a.height }, target)) {
                moves.push({ action, attack: a });
            }
        }
        return moves;
    }
}
