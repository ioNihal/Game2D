import AssetLoader from '../utils/assetLoader.js';
import GameLoop from './gameLoop.js';
import CombatSystem from '../systems/combat.js';
import MatchSystem from '../systems/match.js';
import { CONFIG } from '../configs/config.js';
import { ASSET_MANIFEST } from '../configs/assets.js';
import { GAME_AUDIO } from '../configs/audio.js';
import { getCharacter } from '../configs/characters/index.js';
import { buildFighter } from '../entities/characterFactory.js';
import { SETUP, resolveSlot } from '../configs/setup.js';
import Mechanics from '../systems/mechanics.js';
import AIController from '../ai/aiController.js';
import HUD from '../render/hud.js';
import Overlays from '../render/overlays.js';
import Opening from '../render/opening.js';
import FloatingText from '../render/floatingText.js';

/**
 * Game — orchestration facade.
 *
 * Composes systems (GameLoop, CombatSystem, MatchSystem, EventBus), entities
 * (fighters built once via CharacterFactory and reused across rounds), and the
 * render modules. Gameplay logic lives in the systems; this class only wires
 * them together and applies visual/audio side-effects in response to their
 * events.
 *
 * Dependencies are injected via constructor (no UIManager construction here):
 *   renderer, bus, audio, input, settingsStore, debug (optional)
 */
export default class Game {
    /**
     * @param {{
     *   renderer: import('../render/renderer.js').default,
     *   bus: import('../core/eventBus.js').default,
     *   audio: import('../utils/audioManager.js').default,
     *   input: import('../input/inputHandler.js').default,
     *   settingsStore: import('../ui/settingsStore.js').default,
     *   debug?: import('../debug/debugControls.js').default,
     * }} deps
     */
    constructor({ renderer, bus, audio, input, settingsStore, debug = null }) {
        this._renderer = renderer;
        this._bus = bus;
        this._audio = audio;
        this._input = input;
        this._settingsStore = settingsStore;
        this._debug = debug;
        this._hud = new HUD();
        this._overlays = new Overlays();

        this._assetLoader = new AssetLoader();

        // Combat + Match systems
        this._combat = new CombatSystem({ bus: this._bus });
        this._match = new MatchSystem({ bus: this._bus });

        // System event handlers
        this._bus.on('sfx', ({ sound, actor }) => {
            const { key, volume } = this._resolveSFX(actor, sound);
            if (key) this._audio.playSFX(key, { volume });
        });
        this._bus.on('combat:hit', (payload) => this._onCombatHit(payload));
        this._bus.on('match:roundStart', () => this._onRoundStart());
        this._bus.on('match:roundEnd', () => this._onRoundEnd());
        this._bus.on('ui:skipOpening', () => {
            if (this._running && !this._paused) this._match.skipOpening();
        });

        // Debug killswitch (only fires when CONFIG.debug is true)
        this._bus.on('debug:killswitch', () => {
            if (this._enemy && this._enemy.state !== 'ko') {
                this._enemy.health = 0;
                this._enemy.enterState('ko');
            }
        });

        // Game flags
        this._running = false;
        this._paused = false;

        // Screen shake
        this._shakeX = 0;
        this._shakeY = 0;

        // Visual collections
        this._floatingTexts = [];

        // Ghost health bar (lag behind real HP visually)
        this._playerGhostHP = 100;
        this._enemyGhostHP = 100;

        // Combo tracking
        this._comboCount = 0;
        this._comboTimer = 0;
        this._comboOwner = null;

        // Fixed-timestep loop: 60 Hz logic, rAF render
        this._loop = new GameLoop({
            update: () => this._step(),
            render: () => this._draw(),
        });

        // Fighters built once, reused across rounds via reset()
        this._playerConfig = resolveSlot(SETUP.player);
        this._enemyConfig = resolveSlot(SETUP.enemy);
        this._opening = new Opening(this._playerConfig, this._enemyConfig, this._assetLoader);
        const spawn = character => buildFighter({
            character,
            x: character.start.x,
            y: CONFIG.groundY - character.physics.height,
            assetLoader: this._assetLoader,
            bus: this._bus,
        });
        this._player = spawn(this._playerConfig);
        this._enemy = spawn(this._enemyConfig);
        this._combat.setFighters([this._player, this._enemy]);

        this._enemyAI = new AIController(this._enemy, this._player, {
            difficulty: this._settingsStore.difficulty,
            characterConfig: this._enemyConfig,
        });
        this.setDifficulty(this._settingsStore.difficulty);

        this._mechanics = new Mechanics();
        this._mechanics.register(this._player, this._enemy, this._playerConfig, SETUP.player, this._input);
        this._mechanics.register(this._enemy, this._player, this._enemyConfig, SETUP.enemy, this._enemyAI.getInput());
        this._bus.on('combat:hit', hit => this._mechanics.onHit(hit));
        this._bus.on('combat:hit', hit => this._enemyAI.onHit(hit));
        this._debug?.attach({
            match: this._match, player: this._player, enemy: this._enemy,
            playerInput: this._input, enemyInput: this._enemyAI.getInput(), ai: this._enemyAI,
        });

        // Difficulty is live-switchable: apply settings changes to the AI
        this._settingsStore.onChange(s => this.setDifficulty(s.difficulty));

        this._preloadAll();
    }

    //  Asset loading

    _preloadAssets() {
        return this._assetLoader.loadImages(ASSET_MANIFEST.images).catch(err =>
            console.error('[Game] Asset load error:', err)
        );
    }

    async _preloadAudio() {
        await this._audio.loadAudioList(ASSET_MANIFEST.audio).catch(err =>
            console.error('[Game] Audio load error:', err)
        );
    }

    /**
     * Only images gate the first match. Music can join once decoded.
     */
    async _preloadAll() {
        this._audioReady = this._preloadAudio();
        await this._preloadAssets();
        this._bus.emit('game:assetsReady');
    }

    //  Public game state API

    startGame() {
        if (this._running) return;
        this._running = true;
        this._paused = false;
        const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        this._match.startMatch({ opening: !reducedMotion });
        this._loop.start();
        this._bus.emit('game:started');
    }

    stopGame() {
        this._running = false;
        this._paused = false;
        this._loop.stop();
        this._bus.emit('game:stopped');
    }

    pauseGame() {
        if (this._running && !this._paused) {
            this._paused = true;
            this._bus.emit('game:paused');
        }
    }
    resumeGame() {
        if (this._running && this._paused) {
            this._paused = false;
            this._loop.resetTiming();
            this._bus.emit('game:resumed');
        }
    }

    isRunning() { return this._running; }
    isPaused() { return this._paused; }
    isGameOver() { return this._match.isSettled; }

    rematch() {
        this._match.nextRound();
    }

    //  Difficulty (reactive to settings changes)

    setDifficulty(val) {
        if (this._difficulty === val) return;
        this._difficulty = val;
        this._enemyAI?.setDifficulty(val);
        // Enemy stats scale with difficulty; the player is never touched.
        const stats = this._enemyConfig.ai?.[val]?.stats ?? {};
        this._enemy?.setStatMultipliers(stats);
    }

    //  Config-driven audio resolution

    /**
     * Resolve a sound for an actor to a loaded buffer key + volume.
     * Order: character audio block (urls → ref → fallback) → shared game key.
     * @param {string} actor  — character id (e.g. 'player', 'enemy')
     * @param {string} sound  — sound name (e.g. 'punch', 'jump')
     * @returns {{ key: string|null, volume: number }}
     */
    _resolveSFX(actor, sound) {
        const entry = getCharacter(actor)?.audio?.[sound] ?? {};
        if (entry.ref) {
            return { key: this._audio.has(entry.ref) ? entry.ref : null, volume: entry.volume ?? 1 };
        }
        const charKey = `${actor}_${sound}`;
        if (entry.urls || this._audio.has(charKey)) {
            return { key: this._audio.has(charKey) ? charKey : null, volume: entry.volume ?? 1 };
        }
        return { key: this._audio.has(sound) ? sound : null, volume: 1 };
    }

    /** Pick the BGM entry for the current round (round map → final → default). */
    _resolveRoundBGM() {
        const bgm = GAME_AUDIO.bgm ?? {};
        const { round, playerWins, enemyWins } = this._match;
        const isFinal = Math.max(playerWins, enemyWins) >= CONFIG.roundsToWin - 1;
        const entry = isFinal
            ? bgm.final
            : (bgm.fight?.[String(round)] ?? bgm.fight?._default);
        return entry ?? bgm.fight?._default ?? null;
    }

    //  Fixed-timestep logic (one step = 1/60 s)

    _step() {
        if (this._paused) return;
        if (this._mechanics.consumeFreeze()) return;

        // Advance match timers (intro countdown, KO delay)
        if (!this._match.isSettled) this._debug?.telemetry.beginStep();
        const opening = this._match.isOpening;
        const previous = opening ? this._match.openingProgress : 0;
        this._match.update();
        if (opening && previous < 0.6 && this._match.openingProgress >= 0.6 && this._audio.has('hit')) {
            this._audio.playSFX('hit', { volume: 0.65, playbackRate: 0.8 });
        }

        // Frozen during intro and after a round settles
        if (this._match.isFighting || this._match.phase === 'koDelay') {
            this._updateFighters();
            this._updateVisuals();
            this._detectKO();
        }

        if (!this._match.isSettled) this._debug?.telemetry.endStep();
        this._input.update();
    }

    _updateFighters() {
        // Player reads physical keyboard + virtual touch via InputHandler
        this._mechanics.update(this._player);
        this._player.update(this._input);

        // AI writes to its own VirtualInput, then fighter reads it
        this._enemyAI.update();
        this._mechanics.update(this._enemy);
        this._enemy.update(this._enemyAI.getInput());

        // Collect + resolve hitboxes (emits combat:hit events)
        for (const fighter of [this._player, this._enemy]) {
            this._combat.collect(fighter);
        }
        this._combat.update();
    }

    _updateVisuals() {
        this._updateFloatingTexts();
        this._updateScreenShake();
        this._updateGhostHP();
        this._updateCombo();
    }

    _detectKO() {
        if (!this._match.isFighting) return;
        if (this._player.state === 'ko' || this._enemy.state === 'ko') {
            this._match.onKO(this._player.state === 'ko' ? 'enemy' : 'player');
        }
    }

    //  Match event side-effects

    _onRoundStart() {
        // Reuse fighters: reset to their start positions + full health
        this._player.reset(this._playerConfig.start.x);
        this._enemy.reset(this._enemyConfig.start.x);
        this._enemyAI.reset();
        this._combat.clear();
        this._mechanics.reset();

        // Ghost HP bars
        this._playerGhostHP = this._player.health;
        this._enemyGhostHP = this._enemy.health;

        // Reset per-round visual state
        this._floatingTexts = [];
        this._comboCount = 0;
        this._comboTimer = 0;
        this._comboOwner = null;
        this._shakeX = 0;
        this._shakeY = 0;

        Promise.all([this._audio.resumeContext(), this._audioReady]).then(() => {
            if (!this._running || this._match.isSettled) return;
            const track = this._resolveRoundBGM();
            if (track?.track) {
                this._audio.playMusic(track.track, {
                    volume: track.volume,
                    loop: track.loop !== false,
                });
            }
        });
    }

    _onRoundEnd() {
        this._audio.stopMusic();
        this._bus.emit('game:roundEnd', { matchOver: this._match.isMatchOver });
    }

    //  Combat event side-effects (visual + audio)

    _onCombatHit({ attacker, damage, blocked, ko, x, y, big }) {
        if (damage > 0) {
            this._floatingTexts.push(new FloatingText(
                `-${Math.round(damage)}`,
                x,
                y
            ));

            this._triggerShake(big ? CONFIG.shakeMagnitude * 1.5 : CONFIG.shakeMagnitude);

            const who = (attacker === this._player) ? 'player' : 'enemy';
            if (this._comboOwner === who) {
                this._comboCount++;
            } else {
                this._comboCount = 1;
                this._comboOwner = who;
            }
            this._comboTimer = 90;
        }

        if (blocked && !ko) {
            const { key, volume } = this._resolveSFX(attacker.id, 'block');
            if (key) this._audio.playSFX(key, { volume });
        } else if (ko) {
            const { key, volume } = this._resolveSFX(attacker.id, 'ko');
            if (key) this._audio.playSFX(key, { volume });
        } else {
            const { key, volume } = this._resolveSFX(attacker.id, 'hit');
            if (key) this._audio.playSFX(key, { volume });
        }
    }

    //  Visual systems

    _triggerShake(magnitude) {
        const angle = Math.random() * Math.PI * 2;
        this._shakeX = Math.cos(angle) * magnitude;
        this._shakeY = Math.sin(angle) * magnitude;
    }

    _updateScreenShake() {
        this._shakeX *= CONFIG.shakeDecay;
        this._shakeY *= CONFIG.shakeDecay;
        if (Math.abs(this._shakeX) < 0.1) this._shakeX = 0;
        if (Math.abs(this._shakeY) < 0.1) this._shakeY = 0;
    }

    _updateFloatingTexts() {
        for (let i = this._floatingTexts.length - 1; i >= 0; i--) {
            this._floatingTexts[i].update();
            if (this._floatingTexts[i].isExpired()) this._floatingTexts.splice(i, 1);
        }
    }

    _updateGhostHP() {
        const speed = CONFIG.ghostBarSpeed;
        if (this._playerGhostHP > this._player.health) {
            this._playerGhostHP = Math.max(this._player.health, this._playerGhostHP - speed);
        }
        if (this._enemyGhostHP > this._enemy.health) {
            this._enemyGhostHP = Math.max(this._enemy.health, this._enemyGhostHP - speed);
        }
    }

    _updateCombo() {
        if (this._comboTimer > 0) {
            this._comboTimer--;
        } else {
            this._comboCount = 0;
            this._comboOwner = null;
        }
    }

    //  Drawing

    _draw() {
        const ctx = this._renderer.ctx;
        if (this._match.isOpening) {
            this._opening.draw(ctx, this._match.openingProgress);
            return;
        }

        this._renderer.beginWorld(this._shakeX, this._shakeY);

        // Background
        this._renderer.drawBackground(ctx, this._assetLoader.getImage('arena_bg'));

        // Fighters
        if (this._player) this._player.draw(ctx);
        if (this._enemy) this._enemy.draw(ctx);
        this._mechanics.draw(ctx);

        // Floating texts
        for (const ft of this._floatingTexts) ft.draw(ctx);

        this._renderer.endWorld();

        // HUD (not shaken)
        if (this._player && this._enemy) {
            this._hud.draw(ctx, {
                playerHealth: this._player.health,
                playerGhostHP: this._playerGhostHP,
                playerMaxHealth: this._player.maxHealth,
                enemyHealth: this._enemy.health,
                enemyGhostHP: this._enemyGhostHP,
                enemyMaxHealth: this._enemy.maxHealth,
                playerWins: this._match.playerWins,
                enemyWins: this._match.enemyWins,
                round: this._match.round,
            });
        }

        // Round intro overlay
        if (this._match.isIntro) {
            this._overlays.drawIntro(ctx, { round: this._match.round, timer: this._match.introMs });
        }

        // Game over overlay
        if (this._match.isSettled) {
            this._overlays.drawGameOver(ctx, {
                winner: this._match.winner,
                playerWins: this._match.playerWins,
                enemyWins: this._match.enemyWins,
            });
        }

        // Combo display
        if (this._comboCount >= 2 && this._comboTimer > 0) this._overlays.drawCombo(ctx, this._comboCount);

        // Debug hitboxes (only when CONFIG.debug is active)
        this._debug?.drawDebugHitboxes(ctx, this._player, this._enemy, this._combat.getActiveHitboxes());
    }
}
