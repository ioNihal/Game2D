# Stickman Fighter

[![GitHub Stars](https://img.shields.io/github/stars/ioNihal/Game2D?style=social)](https://github.com/ioNihal/Game2D/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/ioNihal/Game2D?style=social)](https://github.com/ioNihal/Game2D/network/members)
[![GitHub Issues](https://img.shields.io/github/issues/ioNihal/Game2D)](https://github.com/ioNihal/Game2D/issues)

A 1v1 browser fighting game built with JavaScript and HTML5 Canvas. Beat the computer in two rounds to win the match. Choose Easy, Normal or Hard in Settings and play with a keyboard or on-screen touch controls.

## Play locally

Clone or download the repository. From the project folder, start a local web server with Python 3:

```sh
python -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/) and select **Start Game** once. If the fighters are still loading, the match starts automatically when they're ready. No build step is required.

Volt and Cinder face off in a short opening before Round 1. Select **Skip Intro** or press **Space**, **Enter** or **Esc** to go straight to the countdown. Later rounds, rematches and devices with reduced motion skip the opening automatically.

**Settings → CRT Screen** toggles curved edges, scanlines and light static across the menus and fights. The game remembers your choice. Static stops moving when your device requests reduced motion.

**Settings → Stage Parallax** lets you move the scenery with **Mouse pointer** or **Phone tilt**. It starts **Off**. For tilt, open the game over HTTPS, hold the phone in landscape at a comfortable angle and allow motion access. The first reading sets the center. Fighters and hitboxes stay fixed relative to the floor.

## Controls

| Action | Keyboard |
| --- | --- |
| Move | A / D or Left / Right |
| Jump | W or Up |
| Light punch | J |
| Air punch | J while jumping |
| Heavy punch | U |
| Sweep kick | I while standing still |
| Block | Hold K on the ground |
| Pause or resume | Esc |

## Combat mechanics

- **Blocking** reduces damage and knockback. A blocked attack still deals 15% of its normal damage and can knock you out.
- **Enemy tactics:** The opponent checks whether a move can reach, looks for openings while you recover, and sometimes waits to draw out a counter after repeated blocks. Difficulty changes its reaction time and how often it makes mistakes.
- **Spacing:** Run away to create breathing room. The enemy hesitates before pursuing, chases in bursts and steps back when crowded. Hard opponents give you less time to escape.
- **Hit-stop** briefly freezes both fighters when a hit lands. By default, heavy hits pause the action for 4 frames and knockouts for 6. Regular and blocked hits cause no pause.
- **Impact sparks** match the attacker: cyan for the fighter with the headband and red for the fighter with the scarf. Blocked hits flash pale blue.

## Customize the game

Edit a file, save it and reload the browser. Start with [match setup](configs/setup.js) to choose fighters and an arena.

| What to change | Where to edit |
| --- | --- |
| Fighters, starting positions and arena selection | [Match setup](configs/setup.js) |
| Opening length (`openingMs`, 0 to disable) and fighter names/colors (`intro`) | [Game rules](configs/config.js), [player](configs/characters/player.js) and [enemy](configs/characters/enemy.js) |
| Health, movement, attacks and sounds for one character | [Player](configs/characters/player.js) or [enemy](configs/characters/enemy.js) |
| Shared animations, attack timing, damage and hit areas | [Character defaults](configs/characters/base.js) |
| Hit-stop duration, spark colors, size and count | [Mechanics](configs/mechanics.js) |
| Gravity, blocking, screen shake and rounds needed to win | [Game rules](configs/config.js) |
| Arena backgrounds, colors, floor grid perspective and parallax travel per layer | [Arena themes](configs/arena.js) |
| Music and sound effects | [Audio](configs/audio.js) |
| Keyboard controls | [Key bindings](input/keyBindings.js) |
| Opponent difficulty and behavior | [Enemy settings](configs/characters/enemy.js) and [AI logic](ai/aiController.js) |
| Pursuit timing in frames (`chaseDelay`, `chaseBurst`, `chaseRest`) | [Enemy difficulty profiles](configs/characters/enemy.js) |
| Screen curvature and static | [CRT textures](render/crt.js) and [screen styles](style.css) |

### Try a different arena

In `configs/setup.js`, change `arena: 'neon-arena'` to `arena: 'dusk'`. You can also give both sides the same `character` ID to fight a copy of your fighter.

### Customize a mechanic for one side

Edit `configs/mechanics.js` to change a mechanic for everyone. To change only the human player's attacks, add this inside the `player` object in `configs/setup.js`:

```js
mechanics: {
    hitStop: { enabled: false },
    sparks: { hitColor: '#ff6688' },
},
```

The player's hits now produce pink sparks without pausing the fight. The opponent keeps its own settings.

You can also put `mechanics` in a character file so the settings follow that fighter. If the same setting appears in several places, **the player or enemy slot takes priority over the character, then the global default**.

### Add your own content

- **Character:** Copy a [character file](configs/characters/player.js), give it a unique `id`, register it in [the character list](configs/characters/index.js), then select its ID in [match setup](configs/setup.js).
- **Intro:** The opening uses the selected character's idle and heavy attack sprites. Set `intro.pose` to another sprite key to change the pose. Use `intro.zoom`, `intro.offsetX` and `intro.offsetY` to adjust framing if your art has extra padding.
- **Animation:** The [player](assets/animations/player.png) and [enemy](assets/animations/enemy.png) sheets use eight columns of 320 × 240 cells. In [the clip list](configs/characters/base.js), `first` is the starting cell, counting from zero across each row. `impact` and `impactEnd` select the poses within a move that play while it can hit. For example, the sweep uses poses 3 and 4 of its eight frames.
- **Mechanic:** Use [hit-stop](mechanics/hitStop.js) or [sparks](mechanics/sparks.js) as a template. Register your module and its settings in [the mechanics list](configs/mechanics.js).

## Debug a match

Open [debug mode](http://localhost:8000/?debug), start a match and open the browser console. Filter for `[fight]` to see a snapshot every 30 simulation steps and when fighters change state, land hits or finish a round.

Each snapshot shows both fighters' positions, movement, actions, health, attack cooldowns and stun timers. `distance` is the horizontal gap between their centers in canvas pixels. `enemy.intent` shows the AI's current decision, such as `guard`, `retreat` or `punish`. Each fighter's `totals` counts direct hits, blocked attacks and damage dealt this round.

To check the latest data without scrolling through logs, run this in the console:

```js
const fight = window.fightDebug.read();
console.table([fight.player, fight.enemy]);
```

`read()` returns a copy, or `null` before the first round. Run it again for fresh data.

| Debug key | Action |
| --- | --- |
| T | Toggle console logs. Live data stays available. |
| B | Show or hide attack areas (red) and vulnerable areas (blue). |
| L | Knock out the opponent to test round transitions. |

## Contributing

Bug reports, suggestions and pull requests are welcome.
