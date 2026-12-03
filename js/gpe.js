/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
/*
 * Núcleo físico: ecuación de Gross-Pitaevskii 2D adimensional (ħ = m = ω = 1)
 *
 *     i ∂ψ/∂t = [ -½∇² + V(x,y) + g|ψ|² ] ψ,    V = ½(x² + y²),    ∫|ψ|² = 1
 *
 * Método: split-step Fourier de Strang (medio paso de potencial en el espacio
 * real, paso cinético completo en el espacio k, medio paso de potencial), con
 * contorno periódico en una caja de lado L y malla N×N (N potencia de 2).
 * Tiempo real (dinámica) y tiempo imaginario con renormalización (estado
 * fundamental).
 *
 * Todas las magnitudes son por partícula (ψ normalizada a 1).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('./fft.js'));
    else root.GPE = factory(root.FFT);
}(typeof self !== 'undefined' ? self : this, function (FFT) {
    'use strict';

    /**
     * Límite de Thomas-Fermi en 2D (g grande, ∫|ψ|² = 1): n(r) = (μ - V)/g para V < μ.
     *   normalización:  π μ² / g = 1  →  μ = sqrt(g/π),  radio R = sqrt(2μ)
     *   ⟨r²⟩ = R²/3  (perfil parabólico invertido)
     *   E = μ/3 (trampa) + μ/3 (interacción) = 2μ/3 por partícula
     */
    function thomasFermi(g) {
        const mu = Math.sqrt(g / Math.PI);
        const radius = Math.sqrt(2 * mu);
        return { mu, radius, meanR2: radius * radius / 3, energy: 2 * mu / 3 };
    }

    /**
     * Crea una simulación.
     * opciones: N (potencia de 2, 64 por defecto), L (lado de la caja, 16),
     *           g (interacción adimensional, g ≥ 0, 0).
     */
    function createSimulation(opts) {
        opts = opts || {};
        const N = opts.N === undefined ? 64 : opts.N;
        const L = opts.L === undefined ? 16 : opts.L;
        let g = opts.g === undefined ? 0 : opts.g;
        if (!FFT.isPowerOfTwo(N)) throw new RangeError('N debe ser potencia de 2');
        if (!(L > 0) || !Number.isFinite(L)) throw new RangeError('L debe ser > 0');
        if (!(g >= 0) || !Number.isFinite(g)) throw new RangeError('g debe ser finito y >= 0');

        const size = N * N;
        const dx = L / N;
        const dA = dx * dx;
        const dk = 2 * Math.PI / L;

        // Coordenadas centradas: x_i = (i - N/2)·dx; frecuencias FFT estándar.
        const x = new Float64Array(N);
        const kv = new Float64Array(N);
        for (let i = 0; i < N; i++) {
            x[i] = (i - N / 2) * dx;
            kv[i] = (i < N / 2 ? i : i - N) * dk;
        }
        const V = new Float64Array(size);
        const K2 = new Float64Array(size);
        const R2 = new Float64Array(size);
        for (let j = 0; j < N; j++) {
            for (let i = 0; i < N; i++) {
                const idx = j * N + i;
                R2[idx] = x[i] * x[i] + x[j] * x[j];
                V[idx] = 0.5 * R2[idx];
                K2[idx] = kv[i] * kv[i] + kv[j] * kv[j];
            }
        }

        const psiRe = new Float64Array(size);
        const psiIm = new Float64Array(size);
        const wRe = new Float64Array(size);   // espacio de trabajo (energía)
        const wIm = new Float64Array(size);
        const plan = FFT.createPlan2D(N);
        let kinCache = { key: '', re: null, im: null };
        const relaxOld = { re: null, im: null };

        const sim = {
            N, L, g, dx, x, V, K2, psiRe, psiIm,
            t: 0,
            _mu: null,   // estimación del potencial químico para el tiempo imaginario

            /** Cambia la interacción g ≥ 0 sin tocar ψ (un cambio brusco = «quench»). */
            setG(value) {
                if (!(value >= 0) || !Number.isFinite(value)) throw new RangeError('g debe ser finito y >= 0');
                g = value;
                sim.g = value;
                sim._mu = null;
            },

            /** Escribe |ψ|² en `out` (Float64Array de longitud N·N, índice = j·N + i). */
            density(out) {
                if (out.length !== size) throw new RangeError('tamaño de salida incorrecto');
                for (let i = 0; i < size; i++) out[i] = psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i];
                return out;
            },

            /** ∫|ψ|² dA */
            norm() {
                let s = 0;
                for (let i = 0; i < size; i++) s += psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i];
                return s * dA;
            },

            normalize() {
                const f = 1 / Math.sqrt(sim.norm());
                for (let i = 0; i < size; i++) { psiRe[i] *= f; psiIm[i] *= f; }
            },

            /** Gaussiana real ψ ∝ exp(-r²/(2σ²)), normalizada. */
            setGaussian(sigma) {
                const s = sigma === undefined ? 1 : sigma;
                for (let i = 0; i < size; i++) {
                    psiRe[i] = Math.exp(-R2[i] / (2 * s * s));
                    psiIm[i] = 0;
                }
                sim.normalize();
                sim.t = 0;
                sim._mu = null;
            },

            /** Copia una función de onda arbitraria (re, im de longitud N·N) y la normaliza. */
            setPsi(re, im) {
                if (re.length !== size || (im && im.length !== size)) throw new RangeError('tamaño de ψ incorrecto');
                for (let i = 0; i < size; i++) { psiRe[i] = re[i]; psiIm[i] = im ? im[i] : 0; }
                sim.normalize();
                sim.t = 0;
                sim._mu = null;
            },

            /** Patada de monopolo: ψ → ψ·exp(iα r²). Excita el modo de respiración. */
            applyBreathingKick(alpha) {
                for (let i = 0; i < size; i++) {
                    const c = Math.cos(alpha * R2[i]), s = Math.sin(alpha * R2[i]);
                    const re = psiRe[i], im = psiIm[i];
                    psiRe[i] = re * c - im * s;
                    psiIm[i] = re * s + im * c;
                }
            },

            _kinetic(dt, imaginary) {
                const key = (imaginary ? 'i' : 'r') + dt;
                if (kinCache.key !== key) {
                    const re = new Float64Array(size), im = new Float64Array(size);
                    for (let i = 0; i < size; i++) {
                        if (imaginary) { re[i] = Math.exp(-0.5 * K2[i] * dt); }
                        else { const ph = 0.5 * K2[i] * dt; re[i] = Math.cos(ph); im[i] = -Math.sin(ph); }
                    }
                    kinCache = { key, re, im };
                }
                FFT.transform2D(plan, psiRe, psiIm, false);
                const kr = kinCache.re, ki = kinCache.im;
                for (let i = 0; i < size; i++) {
                    const a = psiRe[i], b = psiIm[i];
                    psiRe[i] = a * kr[i] - b * ki[i];
                    psiIm[i] = a * ki[i] + b * kr[i];
                }
                FFT.transform2D(plan, psiRe, psiIm, true);
            },

            _potentialHalf(dt, imaginary, mu) {
                const h = 0.5 * dt;
                for (let i = 0; i < size; i++) {
                    const re = psiRe[i], im = psiIm[i];
                    if (imaginary) {
                        // Flujo exacto de ∂τψ = -(V + g|ψ|² - μ)ψ durante h. En tiempo imaginario
                        // |ψ|² SÍ cambia dentro del paso (en tiempo real no). Con W = V - μ,
                        // ρ' = -2Wρ - 2gρ² y 1/ρ cumple una ecuación lineal, de donde
                        //   ψ(h) = ψ(0) / sqrt( e^{2Wh} + gρ₀·(e^{2Wh} - 1)/W ).
                        const w = V[i] - mu;
                        const rho0 = re * re + im * im;
                        const e2 = Math.exp(2 * w * h);
                        const q = Math.abs(w) > 1e-14 ? Math.expm1(2 * w * h) / w : 2 * h;
                        const f = 1 / Math.sqrt(e2 + g * rho0 * q);
                        psiRe[i] = re * f; psiIm[i] = im * f;
                    } else {
                        const veff = V[i] + g * (re * re + im * im);
                        const c = Math.cos(veff * h), s = -Math.sin(veff * h);
                        psiRe[i] = re * c - im * s;
                        psiIm[i] = re * s + im * c;
                    }
                }
            },

            /** Un paso de tiempo real (Strang, unitario). */
            step(dt) {
                sim._potentialHalf(dt, false, 0);
                sim._kinetic(dt, false);
                sim._potentialHalf(dt, false, 0);
                sim.t += dt;
            },

            /**
             * Un paso de tiempo imaginario (Strang) con renormalización a ∫|ψ|² = 1.
             *
             * Se evoluciona el flujo desplazado ∂τψ = -(H(ψ) - μ)ψ con μ ≈ potencial
             * químico del estado: así la norma se mantiene ≈ 1 DENTRO del paso y la
             * interacción g|ψ|² ve la densidad correcta. Con normalizar solo al final
             * (o tras cada subpaso) el esquema deja un sesgo de PRIMER orden en dτ
             * sobre ψ; con el desplazamiento el estado fundamental exacto es punto fijo
             * del esquema simétrico y el sesgo es de segundo orden. μ se actualiza con
             * la norma que queda: ‖ψ‖ = e^{(μ_est - μ)dτ}.
             */
            stepImaginary(dtau) {
                if (sim._mu === null) sim._mu = sim.energies().mu;
                sim._potentialHalf(dtau, true, sim._mu);
                sim._kinetic(dtau, true);
                sim._potentialHalf(dtau, true, sim._mu);
                sim._mu -= Math.log(Math.sqrt(sim.norm())) / dtau;
                sim.normalize();
            },

            /**
             * Energías por partícula (dividiendo por la norma):
             *   kinetic = ∫ ½|∇ψ|²,  potential = ∫ V|ψ|²,  interaction = ∫ (g/2)|ψ|⁴,
             *   energy = suma de las tres,  mu = kinetic + potential + 2·interaction.
             */
            energies() {
                const n0 = sim.norm();
                wRe.set(psiRe); wIm.set(psiIm);
                FFT.transform2D(plan, wRe, wIm, false);
                let tk = 0;
                for (let i = 0; i < size; i++) tk += K2[i] * (wRe[i] * wRe[i] + wIm[i] * wIm[i]);
                const kinetic = 0.5 * tk * dA / size / n0;
                let pot = 0, int4 = 0;
                for (let i = 0; i < size; i++) {
                    const rho = psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i];
                    pot += V[i] * rho;
                    int4 += rho * rho;
                }
                const potential = pot * dA / n0;
                const interaction = 0.5 * g * int4 * dA / (n0 * n0);
                return {
                    kinetic, potential, interaction,
                    energy: kinetic + potential + interaction,
                    mu: kinetic + potential + 2 * interaction
                };
            },

            /** ⟨r²⟩ = ∫ r²|ψ|² / ∫|ψ|² */
            meanR2() {
                let s = 0;
                for (let i = 0; i < size; i++) s += R2[i] * (psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i]);
                return s * dA / sim.norm();
            },

            /**
             * Avanza `steps` pasos de tiempo imaginario y devuelve la velocidad de cambio de ψ,
             *   rate = ‖ψ_nuevo - ψ_viejo‖ / (steps·dτ),   converged = rate ≤ tol.
             * Sirve para relajar por tandas sin bloquear la interfaz.
             */
            relaxChunk(o) {
                const dtau = o.dtau === undefined ? 0.002 : o.dtau;
                const steps = o.steps === undefined ? 50 : o.steps;
                const tol = o.tol === undefined ? 1e-8 : o.tol;
                if (relaxOld.re === null) { relaxOld.re = new Float64Array(size); relaxOld.im = new Float64Array(size); }
                relaxOld.re.set(psiRe); relaxOld.im.set(psiIm);
                for (let k = 0; k < steps; k++) sim.stepImaginary(dtau);
                let d2 = 0;
                for (let i = 0; i < size; i++) {
                    const a = psiRe[i] - relaxOld.re[i], b = psiIm[i] - relaxOld.im[i];
                    d2 += a * a + b * b;
                }
                const rate = Math.sqrt(d2 * dA) / (steps * dtau);
                return { rate, converged: rate <= tol };
            },

            /**
             * Estado fundamental por tiempo imaginario con renormalización.
             * Criterio de parada sobre la FUNCIÓN DE ONDA, no sobre μ: μ es estacionario
             * en el estado fundamental (su error es de segundo orden en el error de ψ),
             * así que pararía con ψ todavía lejos. Se para cuando la velocidad de cambio
             * de ψ (ver relaxChunk) baja de `tol`.
             * Opciones: dtau (0.002), tol (1e-8), maxSteps (100000), checkEvery (50).
             */
            groundState(o) {
                o = o || {};
                const dtau = o.dtau === undefined ? 0.002 : o.dtau;
                const tol = o.tol === undefined ? 1e-8 : o.tol;
                const maxSteps = o.maxSteps === undefined ? 100000 : o.maxSteps;
                const every = o.checkEvery === undefined ? 50 : o.checkEvery;
                sim.normalize();
                let steps = 0, converged = false, rate = Infinity;
                while (steps < maxSteps) {
                    const r = sim.relaxChunk({ dtau, steps: every, tol });
                    steps += every; rate = r.rate;
                    if (r.converged) { converged = true; break; }
                }
                sim.t = 0;
                const e = sim.energies();
                return { steps, converged, rate, energy: e.energy, mu: e.mu };
            }
        };
        return sim;
    }

    return { createSimulation, thomasFermi };
}));
