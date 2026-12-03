/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
const test = require('node:test');
const assert = require('node:assert');
const FFT = require('../js/fft.js');

function rng(seed) {   // mulberry32, determinista
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const randomArray = (n, r) => Float64Array.from({ length: n }, () => r() - 0.5);
const maxAbsDiff = (a, b) => a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0);

function naiveDFT(re, im) {   // definición directa O(n²), referencia independiente
    const n = re.length, oRe = new Float64Array(n), oIm = new Float64Array(n);
    for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) {
        const a = -2 * Math.PI * j * k / n, c = Math.cos(a), s = Math.sin(a);
        oRe[k] += re[j] * c - im[j] * s;
        oIm[k] += re[j] * s + im[j] * c;
    }
    return [oRe, oIm];
}

test('FFT: rechaza tamaños que no son potencia de 2', () => {
    for (const n of [0, 3, 12, 100, 1.5]) assert.throws(() => FFT.createPlan(n), RangeError);
    for (const n of [1, 2, 64, 128]) assert.doesNotThrow(() => FFT.createPlan(n));
});

test('FFT 1D coincide con la DFT directa (n = 2, 8, 32)', () => {
    const r = rng(1);
    for (const n of [2, 8, 32]) {
        const re = randomArray(n, r), im = randomArray(n, r);
        const [eRe, eIm] = naiveDFT(re, im);
        const aRe = Float64Array.from(re), aIm = Float64Array.from(im);
        FFT.transform(FFT.createPlan(n), aRe, aIm, false);
        assert.ok(maxAbsDiff(aRe, eRe) < 1e-12 && maxAbsDiff(aIm, eIm) < 1e-12, `n=${n}`);
        // y no es la identidad: la transformada cambia la señal
        assert.ok(maxAbsDiff(aRe, re) > 1e-3);
    }
});

test('FFT 1D: un modo puro exp(2πi·m·j/n) cae en un único coeficiente k = m con valor n', () => {
    const n = 64, m = 5;
    const re = new Float64Array(n), im = new Float64Array(n);
    for (let j = 0; j < n; j++) { re[j] = Math.cos(2 * Math.PI * m * j / n); im[j] = Math.sin(2 * Math.PI * m * j / n); }
    FFT.transform(FFT.createPlan(n), re, im, false);
    for (let k = 0; k < n; k++) {
        assert.ok(Math.abs(re[k] - (k === m ? n : 0)) < 1e-10, `re[${k}]`);
        assert.ok(Math.abs(im[k]) < 1e-10, `im[${k}]`);
    }
});

test('FFT 1D: ida y vuelta recupera la señal y se cumple Parseval', () => {
    const r = rng(2), n = 128, plan = FFT.createPlan(n);
    const re0 = randomArray(n, r), im0 = randomArray(n, r);
    const re = Float64Array.from(re0), im = Float64Array.from(im0);
    const e0 = re0.reduce((s, v, i) => s + v * v + im0[i] * im0[i], 0);
    FFT.transform(plan, re, im, false);
    const eK = re.reduce((s, v, i) => s + v * v + im[i] * im[i], 0);
    assert.ok(Math.abs(e0 - eK / n) < 1e-12 * e0, 'Parseval');
    FFT.transform(plan, re, im, true);
    assert.ok(maxAbsDiff(re, re0) < 1e-13 && maxAbsDiff(im, im0) < 1e-13, 'ida y vuelta');
});

test('FFT 2D: separable f(x)g(y) → F(kx)G(ky), ida y vuelta y Parseval', () => {
    const r = rng(3), n = 32, p2 = FFT.createPlan2D(n), p1 = FFT.createPlan(n);
    const fRe = randomArray(n, r), fIm = randomArray(n, r), gRe = randomArray(n, r), gIm = randomArray(n, r);
    const re = new Float64Array(n * n), im = new Float64Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {   // índice = j·n + i, f en i (x), g en j (y)
        re[j * n + i] = fRe[i] * gRe[j] - fIm[i] * gIm[j];
        im[j * n + i] = fRe[i] * gIm[j] + fIm[i] * gRe[j];
    }
    const re0 = Float64Array.from(re), im0 = Float64Array.from(im);
    const e0 = re0.reduce((s, v, i) => s + v * v + im0[i] * im0[i], 0);
    const FR = Float64Array.from(fRe), FI = Float64Array.from(fIm), GR = Float64Array.from(gRe), GI = Float64Array.from(gIm);
    FFT.transform(p1, FR, FI, false); FFT.transform(p1, GR, GI, false);
    FFT.transform2D(p2, re, im, false);
    let worst = 0;
    for (let ky = 0; ky < n; ky++) for (let kx = 0; kx < n; kx++) {
        const eRe = FR[kx] * GR[ky] - FI[kx] * GI[ky], eIm = FR[kx] * GI[ky] + FI[kx] * GR[ky];
        worst = Math.max(worst, Math.abs(re[ky * n + kx] - eRe), Math.abs(im[ky * n + kx] - eIm));
    }
    assert.ok(worst < 1e-11, `separabilidad: ${worst}`);
    const eK = re.reduce((s, v, i) => s + v * v + im[i] * im[i], 0);
    assert.ok(Math.abs(e0 - eK / (n * n)) < 1e-11 * e0, 'Parseval 2D');
    FFT.transform2D(p2, re, im, true);
    assert.ok(maxAbsDiff(re, re0) < 1e-13 && maxAbsDiff(im, im0) < 1e-13, 'ida y vuelta 2D');
});
