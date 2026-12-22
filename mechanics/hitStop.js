export function hitStop({ config, freeze }) {
    return {
        onHit({ attack, blocked, big, ko }) {
            const frames = ko ? config.koFrames
                : blocked ? config.blockFrames
                : big ? config.bigFrames : config.normalFrames;
            freeze(attack?.hitStopFrames ?? frames);
        },
    };
}
