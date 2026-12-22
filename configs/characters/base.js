/**
 * base.js — shared character data used as defaults by every character config.
 *
 * Individual characters (player.js / enemy.js) spread these and override only
 * what differs, so giving the enemy a different sprite, hurtbox, attacks, or
 * physics never touches the player.
 *
 * Sprite fields:
 *   frameCount/path/extension/frameDuration/loop — animation metadata
 *   hurtbox — { offsetX, offsetY, width, height } rectangle (relative to the
 *             fighter's bounding box) that can receive hits.
 *
 * Attack fields:
 *   name, startup, active, recovery, hitFrame, damage, knockbackX/Y,
 *   offsetX/Y, width/height (hitbox), animKey, cooldownExtra, allowAI
 * AI hints (all optional):
 *   aiWeight     — relative chance during pressure (default 1)
 *   aiAirOnly    — excluded from ground pressure selection (e.g. air attacks)
 */

// Row-major sheet cells. Impact is the zero-based pose held while the hitbox is active.
export function fighterSprites(url) {
    const sheet = { url, columns: 8, cellWidth: 320, cellHeight: 240, scale: 0.5 };
    const standing = { offsetX: 100, offsetY: 180, width: 55, height: 100 };
    function clip(first, frameCount, frameDuration, options = {}) {
        return { sheet, first, frameCount, frameDuration, loop: false, hurtbox: standing, ...options };
    }
    return {
        idle:       clip(0, 8, 7, { loop: true }),
        walk:       clip(8, 10, 3, { loop: true }),
        jump:       clip(18, 8, 5),
        lightPunch: clip(26, 6, 3, { impact: 2 }),
        heavyPunch: clip(32, 8, 4, { impact: 3 }),
        sweepKick:  clip(40, 8, 3, { impact: 3, impactEnd: 4 }),
        airPunch:   clip(48, 5, 3, { impact: 1 }),
        block:      clip(53, 4, 2),
        blockHit:   clip(57, 1, 6),
        hit:        clip(58, 6, 3),
        ko:         clip(64, 12, 4, {
            hurtbox: { offsetX: 65, offsetY: 240, width: 110, height: 40 },
        }),
    };
}

/** Base move set shared by all characters by default. */
export const BASE_ATTACKS = Object.freeze([
    {
        name:         'lightPunch',
        startup:       5,
        active:        3,
        recovery:     10,
        hitFrame:      1,
        damage:        8,
        knockbackX:    5,
        knockbackY:   -3,
        animKey:      'lightPunch',
        offsetX:      135,
        offsetY:      225,
        width:         40,
        height:        25,
        cooldownExtra: 5,
    },
    {
        name:         'heavyPunch',
        big:           true,
        startup:       10,
        active:        4,
        recovery:      18,
        hitFrame:      1,
        damage:        18,
        knockbackX:    10,
        knockbackY:   -5,
        animKey:      'heavyPunch',
        offsetX:      135,
        offsetY:      210,
        width:         50,
        height:        30,
        cooldownExtra: 8,
        aiWeight:      0.65,
    },
    {
        name:         'sweepKick',
        startup:       8,
        active:        4,
        recovery:      14,
        hitFrame:      1,
        damage:        12,
        knockbackX:    8,
        knockbackY:   -1,
        animKey:      'sweepKick',
        offsetX:      136,
        offsetY:      259,            // shin to toe, just above the floor
        width:         49,
        height:        20,
        cooldownExtra: 6,
        aiWeight:      0.55,
    },
    {
        name:         'airPunch',
        startup:       4,
        active:        2,
        recovery:     12,
        hitFrame:      1,
        damage:        6,
        knockbackX:    4,
        knockbackY:   -2,
        animKey:      'airPunch',
        offsetX:      135,
        offsetY:      240,
        width:         30,
        height:        20,
        cooldownExtra: 5,
        aiAirOnly:     true,
    },
]);

/** Default physical dimensions shared by all characters by default. */
export const BASE_PHYSICS = Object.freeze({
    width: 250,
    height: 280,
    maxHealth: 100,
});
