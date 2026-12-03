/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
/*
 * Planificador de paso fijo: convierte las marcas de tiempo de requestAnimationFrame
 * (que dependen de la pantalla: 30, 60, 144 Hz...) en un número entero de «ticks»
 * a frecuencia constante. Así la física avanza igual en cualquier monitor.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.Stepper = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    /**
     * hz: ticks por segundo (60). maxTicksPerFrame: tope para no entrar en espiral si
     * el equipo va lento (los ticks que no caben se descartan). maxGapMs: una pausa larga
     * (pestaña en segundo plano) se recorta para no provocar una ráfaga de ticks.
     */
    function createFixedStepper(hz, maxTicksPerFrame, maxGapMs) {
        const tickMs = 1000 / (hz || 60);
        const maxTicks = maxTicksPerFrame || 5;
        const maxGap = maxGapMs || 250;
        let acc = 0, last = null;
        return {
            tickMs,
            /** Devuelve cuántos ticks hay que ejecutar en este fotograma. */
            advance(nowMs) {
                if (last === null) { last = nowMs; return 0; }
                const gap = Math.min(Math.max(nowMs - last, 0), maxGap);
                last = nowMs;
                acc += gap;
                let n = Math.floor(acc / tickMs);
                acc -= n * tickMs;
                if (n > maxTicks) { n = maxTicks; acc = 0; }
                return n;
            },
            reset() { acc = 0; last = null; }
        };
    }

    return { createFixedStepper };
}));
