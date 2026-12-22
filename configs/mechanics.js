import { hitStop } from '../mechanics/hitStop.js';
import { sparks } from '../mechanics/sparks.js';

// Registration order is hook order. Override individual fields by ID on
// a character or slot, including `create` to replace the implementation.
export const MECHANICS = {
    hitStop: {
        create: hitStop, enabled: true,
        normalFrames: 0, bigFrames: 4, blockFrames: 0, koFrames: 6,
    },
    sparks: {
        create: sparks, enabled: true,
        count: 9, lifetime: 10, radius: 32, width: 2,
        hitColor: '#ffdc83', blockColor: '#80edff',
    },
};
