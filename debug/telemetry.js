import { ACTIONS } from '../input/keyBindings.js';

const round = n => Math.round(n * 100) / 100;
const counters = () => ({ hits: 0, blocked: 0, damage: 0 });

function describe(fighter, input, totals) {
    return {
        id: fighter.id,
        x: round(fighter.x), y: round(fighter.y),
        vx: round(fighter.vx), vy: round(fighter.vy),
        facing: fighter.facingRight ? 'right' : 'left',
        grounded: fighter.onGround,
        health: round(fighter.health), maxHealth: fighter.maxHealth,
        state: fighter.state,
        actions: ACTIONS.filter(action => input.isDown(action) || input.justPressed(action)),
        attack: fighter.state.startsWith('attack_') ? fighter.currentAttack?.name : null,
        cooldown: fighter.attackCooldown, stun: fighter.stunTimer,
        totals: { ...totals, damage: round(totals.damage) },
    };
}

// Keep live fighter references private. Consumers only receive detached data.
export default class Telemetry {
    constructor(bus, { match, player, enemy, playerInput, enemyInput, ai }) {
        let logging = true;
        let frame = 0;
        let status = 'menu';
        let totals;
        let latest = null;

        const record = (event, details = {}) => {
            latest = {
                event, frame, round: match.round, phase: status === 'playing' ? match.phase : status,
                score: { player: match.playerWins, enemy: match.enemyWins },
                distance: round(Math.abs(player.x + player.width / 2 - enemy.x - enemy.width / 2)),
                player: describe(player, playerInput, totals.player),
                enemy: { ...describe(enemy, enemyInput, totals.enemy), intent: ai.intent },
                ...details,
            };
            if (logging && (event !== 'step' || frame % 30 === 0)) {
                console.log('[fight]', JSON.stringify(latest));
            }
        };

        bus.on('match:roundStart', () => {
            frame = 0;
            status = 'playing';
            totals = { player: counters(), enemy: counters() };
            record('roundStart');
        });
        bus.on('combat:hit', ({ attacker, damage, blocked, ko, attack }) => {
            const side = attacker === player ? 'player' : 'enemy';
            const stats = totals[side];
            stats[blocked ? 'blocked' : 'hits']++;
            stats.damage += damage;
            record('hit', { hit: { side, move: attack?.name, damage: round(damage), blocked, ko } });
        });
        bus.on('match:roundEnd', ({ winner }) => record('roundEnd', { winner }));
        bus.on('game:paused', () => { status = 'paused'; record('pause'); });
        bus.on('game:resumed', () => { status = 'playing'; record('resume'); });
        bus.on('game:stopped', () => { status = 'menu'; record('quit'); });

        this.beginStep = () => { frame++; };
        this.endStep = () => {
            const changed = player.state !== latest.player.state || enemy.state !== latest.enemy.state;
            record(changed ? 'action' : 'step');
        };
        this.toggle = () => {
            logging = !logging;
            console.info(`[fight] Logging ${logging ? 'on' : 'off'}`);
        };
        window.fightDebug = Object.freeze({ read: () => structuredClone(latest) });
    }
}
