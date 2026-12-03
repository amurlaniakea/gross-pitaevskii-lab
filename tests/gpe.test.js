/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
// Física real del núcleo (ħ = m = ω = 1). Todas las pruebas ejecutan js/gpe.js;
// las referencias analíticas de cada prueba son independientes del código.
const test = require('node:test');
const assert = require('node:assert');
const GPE = require('../js/gpe.js');

const PERIOD_MONOPOLE = Math.PI;   // 2ω → T = 2π/(2ω) = π (Pitaevskii y Rosch 1997)

function virialResidual(e) { return Math.abs(e.kinetic + e.interaction - e.potential) / e.energy; }

function groundState(g, dtau, N = 64, L = 16, sigma0 = 1.5, tol = 1e-9) {
    const sim = GPE.createSimulation({ N, L, g });
    sim.setGaussian(sigma0);
    const r = sim.groundState({ dtau, tol, maxSteps: 400000 });
    assert.ok(r.converged, `el tiempo imaginario no convergió (g=${g}, dtau=${dtau})`);
    return { sim, r };
}

/** Evoluciona un número entero de pasos y devuelve la serie ⟨r²⟩(t) y las deslizas de E y la norma. */
function breathing(g, stepsPerPeriod, periods) {
    const { sim } = groundState(g, 0.002);
    sim.applyBreathingKick(0.1);
    const E0 = sim.energies().energy;
    const dt = PERIOD_MONOPOLE / stepsPerPeriod, n = Math.round(periods * stepsPerPeriod);
    const I = [sim.meanR2()];
    let dE = 0, dN = 0;
    for (let k = 0; k < n; k++) {
        sim.step(dt); I.push(sim.meanR2());
        if (k % 20 === 0) {
            dE = Math.max(dE, Math.abs(sim.energies().energy - E0));
            dN = Math.max(dN, Math.abs(sim.norm() - 1));
        }
    }
    return { I, dt, n, E0, dE, dN };
}

test('createSimulation valida las opciones', () => {
    assert.throws(() => GPE.createSimulation({ N: 60 }), RangeError);
    assert.throws(() => GPE.createSimulation({ L: 0 }), RangeError);
    assert.throws(() => GPE.createSimulation({ g: -1 }), RangeError);
    assert.throws(() => GPE.createSimulation({ g: NaN }), RangeError);
});

test('energías de una gaussiana de ancho σ: T = 1/(2σ²), V = σ²/2, interacción = g/(4πσ²)', () => {
    const sigma = 1.3, g = 7;
    const sim = GPE.createSimulation({ N: 64, L: 16, g });
    sim.setGaussian(sigma);
    const e = sim.energies();
    assert.ok(Math.abs(sim.norm() - 1) < 1e-12);
    assert.ok(Math.abs(e.kinetic - 1 / (2 * sigma ** 2)) < 1e-9, `T=${e.kinetic}`);
    assert.ok(Math.abs(e.potential - sigma ** 2 / 2) < 1e-9, `V=${e.potential}`);
    assert.ok(Math.abs(e.interaction - g / (4 * Math.PI * sigma ** 2)) < 1e-9, `Eint=${e.interaction}`);
    assert.ok(Math.abs(sim.meanR2() - sigma ** 2) < 1e-9, '⟨r²⟩ = σ²');
});

test('g = 0: el estado fundamental es ψ = π^(-1/2)·exp(-r²/2) con energía 1', () => {
    const { sim, r } = groundState(0, 0.002, 64, 16, 0.5);   // arranca estrecho: no es el estado fundamental
    assert.ok(Math.abs(r.energy - 1) < 1e-8, `E=${r.energy}`);
    const e = sim.energies();
    assert.ok(Math.abs(e.kinetic - 0.5) < 1e-4 && Math.abs(e.potential - 0.5) < 1e-4, 'T = V = 1/2');
    let worst = 0;
    for (let j = 0; j < sim.N; j++) for (let i = 0; i < sim.N; i++) {
        const exact = Math.exp(-(sim.x[i] ** 2 + sim.x[j] ** 2) / 2) / Math.sqrt(Math.PI);
        worst = Math.max(worst, Math.abs(sim.psiRe[j * sim.N + i] - exact), Math.abs(sim.psiIm[j * sim.N + i]));
    }
    assert.ok(worst < 1e-5, `desviación máxima de la gaussiana: ${worst}`);
});

test('g > 0: virial del estado fundamental (T + E_int = V, ⟨r²⟩ = E) y orden 2 en dτ', () => {
    const a = groundState(20, 0.004), b = groundState(20, 0.002);
    const ea = a.sim.energies(), eb = b.sim.energies();
    assert.ok(virialResidual(eb) < 5e-6, `virial: ${virialResidual(eb)}`);
    assert.ok(Math.abs(b.sim.meanR2() - eb.energy) / eb.energy < 5e-6, '⟨r²⟩ = E');
    // El sesgo del esquema debe caer ×4 al partir dτ por la mitad. Con sesgo de primer
    // orden (normalizar mal el paso no lineal) el cociente sería ≈ 2.
    const ratio = virialResidual(ea) / virialResidual(eb);
    assert.ok(ratio > 3 && ratio < 5, `cociente de sesgo ${ratio}, se esperaba ≈ 4`);
    assert.ok(Math.abs(ea.energy - eb.energy) < 1e-5, 'la energía no depende de dτ a este nivel');
});

test('límite de Thomas-Fermi (g grande, norma 1): μ → sqrt(g/π), ⟨r²⟩ → R²/3, E → 2μ/3', () => {
    const errs = {};
    for (const g of [250, 1000]) {
        const { sim } = groundState(g, 0.004, 128, 20, 1.0, 1e-8);
        const e = sim.energies(), tf = GPE.thomasFermi(g);
        errs[g] = Math.abs(e.mu - tf.mu) / tf.mu;
        if (g === 1000) {
            assert.ok(errs[g] < 0.01, `μ: error relativo ${errs[g]}`);
            assert.ok(Math.abs(sim.meanR2() - tf.meanR2) / tf.meanR2 < 0.02, `⟨r²⟩=${sim.meanR2()} vs ${tf.meanR2}`);
            assert.ok(Math.abs(e.energy - tf.energy) / tf.energy < 0.01, `E=${e.energy} vs ${tf.energy}`);
            assert.ok(Math.sqrt(2 * e.mu) > 0.95 * tf.radius, 'radio coherente con R = sqrt(2μ)');
        } else {
            assert.ok(errs[g] < 0.02, `μ(g=250): error relativo ${errs[g]}`);
        }
    }
    assert.ok(errs[1000] < errs[250], 'el error de Thomas-Fermi debe bajar al crecer g');
});

test('tiempo real: la norma se conserva (tolerancia 1e-10) y la energía deriva ≤ 1e-5, con orden 2 en dt', () => {
    const a = breathing(20, 800, 1), b = breathing(20, 1600, 1);
    assert.ok(a.dN < 1e-10 && b.dN < 1e-10, `norma: ${a.dN}, ${b.dN}`);
    assert.ok(a.dE / a.E0 < 1e-5, `deriva de E: ${a.dE / a.E0}`);
    const ratio = a.dE / b.dE;
    assert.ok(ratio > 3 && ratio < 5, `cociente de derivas ${ratio}, se esperaba ≈ 4`);
});

for (const g of [0, 20]) {
    test(`modo de respiración (g = ${g}): ⟨r²⟩ oscila a 2ω (periodo π) alrededor de E`, () => {
        const { I, dt, n, E0 } = breathing(g, 1600, 2);
        // oscilación no trivial
        const amp = (Math.max(...I) - Math.min(...I)) / 2;
        assert.ok(amp > 0.1, `amplitud ${amp}`);
        // nivel de equilibrio: media sobre dos periodos exactos = E (identidad exacta en 2D)
        let mean = 0;
        for (let k = 0; k < n; k++) mean += (I[k] + I[k + 1]) / 2 * dt;
        mean /= n * dt;
        assert.ok(Math.abs(mean - E0) < 1e-4 * E0, `⟨⟨r²⟩⟩=${mean} vs E=${E0}`);
        // periodo: cruces ascendentes por la media, con interpolación lineal
        const cross = [];
        for (let k = 0; k < n; k++) if (I[k] < mean && I[k + 1] >= mean) cross.push((k + (mean - I[k]) / (I[k + 1] - I[k])) * dt);
        assert.ok(cross.length >= 2, 'faltan cruces');
        const period = cross[1] - cross[0];
        assert.ok(Math.abs(period - PERIOD_MONOPOLE) / PERIOD_MONOPOLE < 1e-4, `periodo ${period} vs π`);
    });
}

test('setG cambia la interacción sin tocar ψ, y density() integra la norma', () => {
    const sim = GPE.createSimulation({ N: 64, L: 16, g: 5 });
    sim.setGaussian(1.2);
    const before = Float64Array.from(sim.psiRe);
    sim.setG(9);
    assert.strictEqual(sim.g, 9);
    assert.deepStrictEqual(Float64Array.from(sim.psiRe), before, 'ψ no debe cambiar');
    assert.ok(Math.abs(sim.energies().interaction - 9 / (4 * Math.PI * 1.2 ** 2)) < 1e-9, 'la energía de interacción usa el g nuevo');
    const rho = sim.density(new Float64Array(64 * 64));
    assert.ok(Math.abs(rho.reduce((a, b) => a + b, 0) * sim.dx * sim.dx - 1) < 1e-12, '∫|ψ|² = 1');
    assert.throws(() => sim.setG(-1), RangeError);
    assert.throws(() => sim.density(new Float64Array(10)), RangeError);
});

test('relaxChunk: la velocidad de cambio de ψ decrece y alcanza la convergencia por tandas', () => {
    const sim = GPE.createSimulation({ N: 64, L: 16, g: 20 });
    sim.setGaussian(1.5);
    const rates = [];
    let converged = false;
    for (let k = 0; k < 400 && !converged; k++) {
        const r = sim.relaxChunk({ dtau: 0.004, steps: 25, tol: 1e-6 });
        rates.push(r.rate); converged = r.converged;
    }
    assert.ok(converged, 'no convergió por tandas');
    assert.ok(rates[0] > 100 * rates[rates.length - 1], 'la velocidad de cambio debe caer');
    // el resultado por tandas es el mismo estado que groundState (energía de F1: ≈ 2.0051)
    assert.ok(Math.abs(sim.energies().energy - 2.005147) < 1e-4, `E=${sim.energies().energy}`);
});

test('relaxChunk: rate = ‖Δψ‖ / (steps·dτ), medido sobre los datos reales', () => {
    const sim = GPE.createSimulation({ N: 64, L: 16, g: 20 });
    sim.setGaussian(1.5);
    const dtau = 0.004, steps = 10;
    const re0 = Float64Array.from(sim.psiRe), im0 = Float64Array.from(sim.psiIm);
    const r = sim.relaxChunk({ dtau, steps, tol: 1e-6 });
    let d2 = 0;
    for (let i = 0; i < re0.length; i++) d2 += (sim.psiRe[i] - re0[i]) ** 2 + (sim.psiIm[i] - im0[i]) ** 2;
    const l2 = Math.sqrt(d2 * sim.dx * sim.dx);
    assert.ok(l2 > 1e-3, 'el estado inicial debe cambiar de forma apreciable');
    assert.ok(Math.abs(r.rate - l2 / (steps * dtau)) < 1e-12 * r.rate, `rate=${r.rate} vs ${l2 / (steps * dtau)}`);
});
