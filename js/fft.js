/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
/*
 * FFT radix-2 propia (sin dependencias), 1D y 2D, en Float64Array.
 *
 * Convención: la transformada directa es X_k = Σ_j x_j · exp(-2πi·jk/n) sin
 * normalizar; la inversa usa exp(+2πi·jk/n) y divide por n (por dimensión).
 * Con esa convención, Parseval es Σ|x|² = (1/n)·Σ|X|² en 1D.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.FFT = factory();
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function isPowerOfTwo(n) {
        return Number.isInteger(n) && n >= 1 && (n & (n - 1)) === 0;
    }

    /** Plan 1D: tabla de inversión de bits y de senos/cosenos para tamaño n. */
    function createPlan(n) {
        if (!isPowerOfTwo(n)) throw new RangeError('FFT: n debe ser potencia de 2, recibido ' + n);
        const bits = Math.round(Math.log2(n));
        const rev = new Uint32Array(n);
        for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | ((i & 1) << (bits - 1));
        const half = Math.max(n >> 1, 1);
        const cos = new Float64Array(half);
        const sin = new Float64Array(half);
        for (let k = 0; k < half; k++) {
            cos[k] = Math.cos(2 * Math.PI * k / n);
            sin[k] = Math.sin(2 * Math.PI * k / n);
        }
        return { n, rev, cos, sin };
    }

    /**
     * FFT 1D in situ sobre re/im, empezando en `off` (n elementos contiguos).
     * inverse = true aplica la inversa normalizada (divide por n).
     */
    function transform(plan, re, im, inverse, off) {
        const { n, rev, cos, sin } = plan;
        off = off | 0;
        for (let i = 0; i < n; i++) {
            const j = rev[i];
            if (j > i) {
                const a = off + i, b = off + j;
                let t = re[a]; re[a] = re[b]; re[b] = t;
                t = im[a]; im[a] = im[b]; im[b] = t;
            }
        }
        for (let size = 2; size <= n; size <<= 1) {
            const half = size >> 1;
            const step = n / size;
            for (let start = 0; start < n; start += size) {
                for (let j = 0, k = 0; j < half; j++, k += step) {
                    const wr = cos[k];
                    const wi = inverse ? sin[k] : -sin[k];
                    const a = off + start + j, b = a + half;
                    const tr = re[b] * wr - im[b] * wi;
                    const ti = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - tr; im[b] = im[a] - ti;
                    re[a] += tr; im[a] += ti;
                }
            }
        }
        if (inverse) {
            const s = 1 / n;
            for (let i = 0; i < n; i++) { re[off + i] *= s; im[off + i] *= s; }
        }
    }

    /** Plan 2D para mallas n×n (almacenadas por filas: índice = j·n + i). */
    function createPlan2D(n) {
        return { n, plan: createPlan(n), tmpRe: new Float64Array(n), tmpIm: new Float64Array(n) };
    }

    /** FFT 2D in situ: filas y luego columnas. La inversa divide por n² en total. */
    function transform2D(p, re, im, inverse) {
        const { n, plan, tmpRe, tmpIm } = p;
        for (let j = 0; j < n; j++) transform(plan, re, im, inverse, j * n);
        for (let i = 0; i < n; i++) {
            for (let j = 0; j < n; j++) { tmpRe[j] = re[j * n + i]; tmpIm[j] = im[j * n + i]; }
            transform(plan, tmpRe, tmpIm, inverse, 0);
            for (let j = 0; j < n; j++) { re[j * n + i] = tmpRe[j]; im[j * n + i] = tmpIm[j]; }
        }
    }

    return { isPowerOfTwo, createPlan, transform, createPlan2D, transform2D };
}));
