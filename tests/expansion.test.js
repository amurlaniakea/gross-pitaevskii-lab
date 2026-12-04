/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
// Expansión libre e interferencia de dos condensados (ħ = m = ω = 1).
// Referencias independientes del código: la gaussiana libre exacta f(u,t) = exp(-u²/(2(σ²+it)))/√(1+it/σ²)
// y la identidad ⟨r²⟩(t) = ⟨r²⟩₀ + 2E·t² (contacto 2D, trampa apagada, partiendo del reposo).
const test = require('node:test');
const assert = require('node:assert');
const GPE = require('../js/gpe.js');

const DT = 0.004;

function ground(g, N = 64, L = 16) {
    const sim = GPE.createSimulation({ N, L, g });
    sim.setGaussian(1.5);
    assert.ok(sim.groundState({ dtau: 0.004, tol: 1e-8 }).converged);
    return sim;
}

function advance(sim, t) { for (let k = 0; k < Math.round(t / DT); k++) sim.step(DT); }

/** Densidad exacta de dos gaussianas libres a tiempo t (g = 0), normalizada sobre la malla de `sim`. */
function exactTwoClouds(sim, sep, sigma, phase, t) {
    const N = sim.N, x0 = sep / 2, out = new Float64Array(N * N);
    const f = (u) => {
        const d = sigma ** 4 + t * t, a = -(u * u) * sigma * sigma / (2 * d), b = (u * u) * t / (2 * d);
        const m = Math.pow(1 + t * t / sigma ** 4, -0.25), ph = -0.5 * Math.atan2(t, sigma * sigma);
        return [Math.exp(a) * m * Math.cos(b + ph), Math.exp(a) * m * Math.sin(b + ph)];
    };
    const c = Math.cos(phase), sn = Math.sin(phase);
    let tot = 0;
    for (let j = 0; j < N; j++) {
        const fy = f(sim.x[j]);
        for (let i = 0; i < N; i++) {
            const fp = f(sim.x[i] - x0), fm = f(sim.x[i] + x0);
            const ar = fp[0] + (fm[0] * c - fm[1] * sn), ai = fp[1] + (fm[0] * sn + fm[1] * c);
            const pr = ar * fy[0] - ai * fy[1], pi = ar * fy[1] + ai * fy[0];
            out[j * N + i] = pr * pr + pi * pi; tot += out[j * N + i];
        }
    }
    for (let k = 0; k < out.length; k++) out[k] /= tot * sim.dx * sim.dx;
    return out;
}

function profilePeaks(sim) {   // máximos locales del perfil central (y = 0), con interpolación parabólica
    const N = sim.N, rho = sim.density(new Float64Array(N * N)), row = N / 2, prof = [];
    for (let i = 0; i < N; i++) prof.push(rho[row * N + i]);
    const mx = Math.max(...prof), pk = [];
    for (let i = 1; i < N - 1; i++) {
        if (prof[i] > prof[i - 1] && prof[i] >= prof[i + 1] && prof[i] > 0.05 * mx) {
            const a = prof[i - 1], b = prof[i], c = prof[i + 1];
            pk.push(sim.x[i] + 0.5 * (a - c) / (a - 2 * b + c) * sim.dx);
        }
    }
    return pk;
}

test('setTrap: apagar la trampa no cambia ψ, anula la energía potencial y se puede revertir', () => {
    const sim = ground(20);
    const before = Float64Array.from(sim.psiRe), e0 = sim.energies();
    sim.setTrap(false);
    assert.strictEqual(sim.trapOn, false);
    assert.deepStrictEqual(Array.from(sim.psiRe), Array.from(before));
    const e1 = sim.energies();
    assert.strictEqual(e1.potential, 0);
    assert.ok(Math.abs(e1.energy - (e0.kinetic + e0.interaction)) < 1e-12, 'E libre = T + E_int');
    sim.setTrap(true);
    assert.ok(Math.abs(sim.energies().energy - e0.energy) < 1e-12);
});

test('expansión libre: ⟨r²⟩(t) = ⟨r²⟩₀ + 2E·t² con E = T + E_int conservada (g = 0 y g = 50)', () => {
    for (const g of [0, 50]) {
        const sim = ground(g);
        const I0 = sim.meanR2(), e = sim.energies(), Ef = e.kinetic + e.interaction;
        sim.setTrap(false);
        let t = 0;
        for (const target of [0.5, 1.0]) {
            advance(sim, target - t); t = target;
            assert.ok(sim.edgeFraction() < 1e-5, `g=${g}, t=${t}: la nube ya toca el borde (${sim.edgeFraction()})`);
            const pred = I0 + 2 * Ef * t * t;
            assert.ok(Math.abs(sim.meanR2() - pred) / pred < 1e-5, `g=${g}, t=${t}: ⟨r²⟩=${sim.meanR2()} vs ${pred}`);
            assert.ok(Math.abs(sim.energies().energy - Ef) < 1e-5 * Ef, `g=${g}, t=${t}: deriva de E`);
            assert.ok(Math.abs(sim.norm() - 1) < 1e-10);
        }
    }
});

test('gaussiana libre exacta (g = 0): ⟨r²⟩ = σ² + t²/σ²', () => {
    const sigma = 0.9, sim = GPE.createSimulation({ N: 64, L: 16, g: 0 });
    sim.setGaussian(sigma); sim.setTrap(false);
    advance(sim, 1);
    assert.ok(Math.abs(sim.meanR2() - (sigma ** 2 + 1 / sigma ** 2)) < 1e-6, `⟨r²⟩=${sim.meanR2()}`);
});

test('edgeFraction: avisa cuando la nube llega al borde y entonces la ley de expansión deja de valer', () => {
    const c = GPE.createSimulation({ N: 64, L: 16, g: 0 });
    c.setGaussian(1);
    assert.ok(c.edgeFraction() < 1e-12, 'una nube centrada no toca el borde');
    c.setTwoClouds({ separation: 16 - 0.6, sigma: 0.5 });
    assert.ok(c.edgeFraction() > 0.9, `nubes pegadas al borde: ${c.edgeFraction()}`);
    // una nube pegada al borde en y (y no solo en x) también debe contar
    const N = 64, ye = GPE.createSimulation({ N, L: 16, g: 0 });
    const re = new Float64Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) re[j * N + i] = Math.exp(-(ye.x[i] ** 2 + (ye.x[j] - 7.5) ** 2) / 1);
    ye.setPsi(re);
    assert.ok(ye.edgeFraction() > 0.5, `nube pegada al borde en y: ${ye.edgeFraction()}`);
    // g grande: tras t = 2 la nube ya se enrolla en la caja periódica
    const sim = ground(200);
    const I0 = sim.meanR2(), e = sim.energies(), Ef = e.kinetic + e.interaction;
    sim.setTrap(false);
    advance(sim, 2);
    const pred = I0 + 2 * Ef * 4;
    assert.ok(sim.edgeFraction() > 0.05, `fracción en el borde: ${sim.edgeFraction()}`);
    assert.ok(Math.abs(sim.meanR2() - pred) / pred > 1e-3, 'con la nube en el borde la ley ya no debería cumplirse');
});

test('dos condensados: coinciden punto a punto con la solución exacta de dos gaussianas libres', () => {
    const N = 128, L = 20, sep = 6, sigma = 0.8;
    for (const [t, phase, tol, region] of [[1, 0, 1e-7, 10], [2, Math.PI / 2, 1e-3, 6], [2, Math.PI, 1e-3, 6]]) {
        const sim = GPE.createSimulation({ N, L, g: 0 });
        sim.setTwoClouds({ separation: sep, sigma, phase }); sim.setTrap(false);
        assert.ok(Math.abs(sim.norm() - 1) < 1e-12);
        advance(sim, t);
        const rho = sim.density(new Float64Array(N * N)), ex = exactTwoClouds(sim, sep, sigma, phase, t);
        let mx = 0, worst = 0;
        for (const v of ex) if (v > mx) mx = v;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
            if (Math.abs(sim.x[i]) < region && Math.abs(sim.x[j]) < region) worst = Math.max(worst, Math.abs(rho[j * N + i] - ex[j * N + i]) / mx);
        }
        assert.ok(worst < tol, `t=${t}, φ=${phase.toFixed(2)}: error máximo ${worst} (tolerancia ${tol})`);
    }
});

test('franjas: periodo 2π/k con k = d·t/(σ⁴+t²); la fase relativa desplaza el máximo central en −φ/k; φ = π anula ρ(0)', () => {
    const N = 128, L = 20, sep = 6, sigma = 0.8, t = 2;
    const k = sep * t / (sigma ** 4 + t * t), period = 2 * Math.PI / k;
    const run = (phase) => {
        const sim = GPE.createSimulation({ N, L, g: 0 });
        sim.setTwoClouds({ separation: sep, sigma, phase }); sim.setTrap(false);
        advance(sim, t);
        return sim;
    };
    const s0 = run(0), pk = profilePeaks(s0);
    const central = pk.filter((v) => Math.abs(v) < 1.6 * period);
    assert.ok(central.length >= 3, `picos centrales: ${central.length}`);
    const spacing = (central[central.length - 1] - central[0]) / (central.length - 1);
    assert.ok(Math.abs(spacing - period) / period < 0.01, `periodo medido ${spacing} vs ${period}`);
    assert.ok(Math.abs(central.reduce((a, b) => (Math.abs(a) < Math.abs(b) ? a : b))) < 0.05, 'con φ = 0 hay un máximo en x = 0');
    for (const phase of [Math.PI / 2, -Math.PI / 2]) {
        const near = profilePeaks(run(phase)).reduce((a, b) => (Math.abs(a) < Math.abs(b) ? a : b));
        assert.ok(Math.abs(near - (-phase / k)) < 0.08, `φ=${phase.toFixed(2)}: máximo central en ${near}, esperado ${-phase / k}`);
    }
    const sPi = run(Math.PI), rho = sPi.density(new Float64Array(N * N));
    assert.ok(rho[N / 2 * N + N / 2] < 1e-12 * Math.max(...rho), 'φ = π: ρ(0,0) = 0 por simetría');
});

test('setTwoClouds: valida parámetros, normaliza y con fase 0 es simétrica en x', () => {
    const sim = GPE.createSimulation({ N: 64, L: 16, g: 0 });
    assert.throws(() => sim.setTwoClouds({ sigma: 0 }), RangeError);
    assert.throws(() => sim.setTwoClouds({ separation: -1 }), RangeError);
    assert.throws(() => sim.setTwoClouds({ phase: NaN }), RangeError);
    sim.setTwoClouds({ separation: 5, sigma: 0.8, phase: 0 });
    assert.ok(Math.abs(sim.norm() - 1) < 1e-12);
    const N = 64;
    for (const [i, j] of [[40, 32], [45, 20], [50, 35]]) {   // x → −x equivale a i → N − i
        assert.ok(Math.abs(sim.psiRe[j * N + i] - sim.psiRe[j * N + (N - i)]) < 1e-12, `simetría en (${i}, ${j})`);
    }
});
