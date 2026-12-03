/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
// Vórtices cuantizados y agitador (ħ = m = ω = 1). Referencias analíticas independientes del código:
//   ψ = (x + iy)^n · e^{-r²/2} es autoestado del oscilador 2D con L_z = n y E = 1 + |n|.
const test = require('node:test');
const assert = require('node:assert');
const GPE = require('../js/gpe.js');

const N = 64, L = 16;

/** ψ = ((x-x0) + i(y-y0))^n · e^{-r²/2}, construida aquí (no con el código del proyecto). */
function analytic(n, x0, y0, g = 0) {
    const sim = GPE.createSimulation({ N, L, g });
    const re = new Float64Array(N * N), im = new Float64Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = sim.x[i] - x0, y = sim.x[j] - y0;
        const a = Math.pow(Math.hypot(x, y), Math.abs(n)) * Math.exp(-(sim.x[i] ** 2 + sim.x[j] ** 2) / 2);
        const ph = n * Math.atan2(y, x);
        re[j * N + i] = a * Math.cos(ph); im[j * N + i] = a * Math.sin(ph);
    }
    sim.setPsi(re, im);
    return sim;
}

function groundBase(g) {
    const sim = GPE.createSimulation({ N, L, g });
    sim.setGaussian(1.5);
    assert.ok(sim.groundState({ dtau: 0.004, tol: 1e-8 }).converged);
    return sim;
}

function tangential(sim, n, radius) {   // media de r·v_θ sobre un anillo fino
    const vx = new Float64Array(N * N), vy = new Float64Array(N * N);
    sim.velocity(vx, vy);
    let acc = 0, cnt = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = sim.x[i], y = sim.x[j], r = Math.hypot(x, y);
        if (Math.abs(r - radius) < 0.15) { acc += -y * vx[j * N + i] + x * vy[j * N + i]; cnt++; }
    }
    assert.ok(cnt > 10);
    return acc / cnt;
}

test('detección por enrollamiento de fase: una celda marca el vórtice con su carga y posición', () => {
    for (const n of [1, -1]) {
        const sim = analytic(n, 0.3, -0.7);
        const v = sim.findVortices();
        assert.strictEqual(v.length, 1, `n=${n}: vórtices detectados ${v.length}`);
        assert.strictEqual(v[0].charge, n);
        assert.ok(Math.hypot(v[0].x - 0.3, v[0].y + 0.7) < sim.dx, `n=${n}: posición (${v[0].x}, ${v[0].y})`);
    }
    // el rectángulo que encierra el vórtice da n (también para |n| ≥ 2); uno que no lo encierra, 0
    for (const n of [1, -1, 2, 3]) {
        const sim = analytic(n, 0.3, -0.7);
        assert.ok(Math.abs(sim.windingRect(10, 10, 54, 54) - n) < 1e-9, `n=${n}: enrollamiento de la ventana`);
        assert.ok(Math.abs(sim.windingRect(5, 5, 15, 15)) < 1e-9, 'una ventana vacía no enrolla');
    }
});

test('limitación conocida: una celda no resuelve cargas |n| ≥ 2 (alias de la fase envuelta); el rectángulo sí', () => {
    const sim = analytic(2, 0.3, -0.7);
    const detected = sim.findVortices().reduce((a, q) => a + q.charge, 0);
    assert.ok(detected < 2, `la detección por celda subestima la carga 2: suma ${detected}`);
    assert.ok(Math.abs(sim.windingRect(10, 10, 54, 54) - 2) < 1e-9);
});

test('el enrollamiento es la suma de las cargas encerradas (par ++ → 2, par +− → 0)', () => {
    const mk = (q2) => {
        const sim = GPE.createSimulation({ N, L, g: 0 });
        sim.setGaussian(2.0);
        sim.imprintVortex(-2.05, 0.1, 1);
        sim.imprintVortex(2.1, 0.05, q2);
        return sim;
    };
    const pp = mk(1), pm = mk(-1);
    assert.ok(Math.abs(pp.windingRect(8, 8, 56, 56) - 2) < 1e-9);
    assert.ok(Math.abs(pm.windingRect(8, 8, 56, 56)) < 1e-9);
    assert.deepStrictEqual(pp.findVortices().map((q) => q.charge).sort(), [1, 1]);
    assert.deepStrictEqual(pm.findVortices().map((q) => q.charge).sort(), [-1, 1]);
});

test('estados ψ = (x+iy)^n e^{-r²/2}: L_z = n y E = 1 + |n| (referencias analíticas del oscilador 2D)', () => {
    for (const n of [0, 1, 2, -1]) {
        const sim = analytic(n, 0, 0);
        assert.ok(Math.abs(sim.angularMomentum() - n) < 1e-9, `n=${n}: Lz=${sim.angularMomentum()}`);
        assert.ok(Math.abs(sim.energies().energy - (1 + Math.abs(n))) < 1e-9, `n=${n}: E=${sim.energies().energy}`);
    }
});

test('circulación cuantizada: r·v_θ = n a cualquier radio (∮v·dl = 2πn con ħ/m = 1)', () => {
    for (const n of [1, 2]) {
        const sim = analytic(n, 0, 0);
        for (const r of [1, 1.5, 2]) {
            const c = tangential(sim, n, r);
            assert.ok(Math.abs(c - n) < 1e-4, `n=${n}, r=${r}: r·v_θ=${c}`);
        }
    }
});

test('vórtice estacionario con g = 50 (tiempo imaginario con L_z = 1): carga +1, L_z = 1, v_θ = 1/r, virial', () => {
    const sim = GPE.createSimulation({ N, L, g: 50 });
    const re = new Float64Array(N * N), im = new Float64Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = sim.x[i], y = sim.x[j], a = Math.exp(-(x * x + y * y) / 2);
        re[j * N + i] = x * a; im[j * N + i] = y * a;
    }
    sim.setPsi(re, im);
    assert.ok(sim.groundState({ dtau: 0.004, tol: 1e-8 }).converged);
    assert.ok(Math.abs(sim.angularMomentum() - 1) < 1e-6, `Lz=${sim.angularMomentum()}`);
    assert.ok(Math.abs(sim.windingRect(16, 16, 48, 48) - 1) < 1e-9, 'enrollamiento alrededor del centro');
    const e = sim.energies();
    assert.ok(Math.abs(e.kinetic + e.interaction - e.potential) / e.energy < 1e-4, 'virial del estado estacionario');
    for (const r of [1, 1.5, 2]) assert.ok(Math.abs(tangential(sim, 1, r) - 1) < 1e-3, `r·v_θ(r=${r}) = ${tangential(sim, 1, r)}`);
    assert.ok(e.energy > groundBase(50).energies().energy + 0.3, 'el vórtice cuesta energía respecto al estado fundamental');
});

for (const charge of [1, -1]) {
    test(`vórtice impreso fuera del centro (carga ${charge > 0 ? '+' : ''}${charge}): persiste, conserva su carga y precesa`, () => {
        const sim = groundBase(50);
        sim.imprintVortex(1.5, 0, charge, 0.5);
        const dt = 0.004;
        let prev = null, swept = 0;
        for (let k = 0; k <= Math.round(8 / dt); k++) {
            if (k % 125 === 0) {
                const v = sim.findVortices();
                assert.strictEqual(v.length, 1, `t=${(k * dt).toFixed(1)}: vórtices ${v.length}`);
                assert.strictEqual(v[0].charge, charge);
                assert.ok(Math.hypot(v[0].x, v[0].y) < GPE.thomasFermi(50).radius, 'dentro de la nube');
                const ang = Math.atan2(v[0].y, v[0].x);
                if (prev !== null) { let d = ang - prev; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); swept += d; }
                prev = ang;
            }
            sim.step(dt);
        }
        // observado en esta simulación (no se atribuye a una fuente): gira en el sentido de la circulación
        assert.ok(swept * charge > 2, `ángulo barrido ${swept}`);
        assert.ok(Math.abs(sim.norm() - 1) < 1e-10);
    });
}

test('agitador: sin amplitud no hay efecto (bit a bit), y la validación rechaza parámetros absurdos', () => {
    const base = groundBase(20);
    const mk = () => { const q = GPE.createSimulation({ N, L, g: 20 }); q.setPsi(base.psiRe, base.psiIm); return q; };
    const a = mk(), b = mk();
    b.setStirrer({ amp: 0, width: 0.5, radius: 2, omega: 1 });
    assert.strictEqual(b.stirrerCenter(), null);
    for (let k = 0; k < 50; k++) { a.step(0.004); b.step(0.004); }
    assert.deepStrictEqual(Array.from(b.psiRe), Array.from(a.psiRe));
    assert.deepStrictEqual(Array.from(b.psiIm), Array.from(a.psiIm));
    assert.throws(() => b.setStirrer({ amp: 1, width: 0 }), RangeError);
    assert.throws(() => b.setStirrer({ amp: 1, radius: -1 }), RangeError);
    assert.throws(() => b.imprintVortex(0, 0, 0), RangeError);
    assert.throws(() => b.imprintVortex(0, 0, 1.5), RangeError);
    assert.throws(() => b.windingRect(5, 5, 5, 9), RangeError);
});

test('agitador giratorio: en el sistema rotante se conserva J = E − Ω·L_z aunque E cambie más de un 5 %', () => {
    const omega = 0.6;
    const sim = groundBase(20);
    sim.setStirrer({ amp: 3, width: 0.6, radius: 2, omega });
    const dt = 0.004;
    let J0 = null, worst = 0, eMin = Infinity, eMax = -Infinity;
    for (let k = 0; k <= Math.round(8 / dt); k++) {
        if (k % 50 === 0) {
            const E = sim.energies().energy, J = E - omega * sim.angularMomentum();
            if (J0 === null) J0 = J;
            worst = Math.max(worst, Math.abs(J - J0));
            eMin = Math.min(eMin, E); eMax = Math.max(eMax, E);
        }
        sim.step(dt);
    }
    assert.ok((eMax - eMin) / eMin > 0.05, `E apenas cambia: ${eMin}..${eMax}`);
    assert.ok(worst < 1e-4, `deriva de J = ${worst}`);
    assert.ok(Math.abs(sim.norm() - 1) < 1e-10);
});

test('agitar nuclea vórtices y transfiere L_z con el signo de Ω; Ω → −Ω da la imagen especular; sin agitar no hay nada', () => {
    const base = groundBase(50);
    const run = (omega, amp) => {
        const s = GPE.createSimulation({ N, L, g: 50 });
        s.setPsi(base.psiRe, base.psiIm);
        s.setStirrer({ amp, width: 0.8, radius: 1.5, omega });
        for (let k = 0; k < Math.round(20 / 0.004); k++) s.step(0.004);
        const v = s.findVortices();
        return { v, net: v.reduce((a, q) => a + q.charge, 0), lz: s.angularMomentum() };
    };
    const pos = run(0.8, 4), neg = run(-0.8, 4), off = run(0.8, 0.001);
    assert.ok(pos.v.length >= 4, `vórtices con Ω = 0.8: ${pos.v.length}`);
    assert.ok(pos.v.every((q) => Math.abs(q.charge) === 1), 'cargas unitarias');
    assert.ok(pos.net >= 2 && pos.lz > 3, `carga neta ${pos.net}, Lz ${pos.lz}`);
    assert.strictEqual(neg.v.length, pos.v.length);
    assert.strictEqual(neg.net, -pos.net);
    assert.ok(Math.abs(neg.lz + pos.lz) < 1e-8, `simetría especular: ${neg.lz} vs ${pos.lz}`);
    assert.strictEqual(off.v.length, 0, 'amplitud despreciable: sin vórtices');
    assert.ok(Math.abs(off.lz) < 1e-3, `Lz con amplitud despreciable: ${off.lz}`);
});
