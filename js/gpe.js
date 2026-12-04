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
 *
 * Expansión libre: setTrap(false) apaga la trampa armónica en tiempo real; con la trampa apagada y
 * contacto 2D, ⟨r²⟩(t) = ⟨r²⟩₀ + ⟨r²⟩'₀·t + 2E·t² (E conservada). Interferencia: setTwoClouds.
 *
 * Vórtices (ħ/m = 1): la velocidad es v = ∇θ con ψ = √ρ·e^{iθ}, y como ψ es univaluada
 * la circulación ∮v·dl = 2π·n con n entero. Se detectan por enrollamiento de fase en cada
 * celda de la malla. Un agitador gaussiano giratorio V_stir(x,y,t) actúa solo en tiempo real.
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

    const TWO_PI = 2 * Math.PI;

    /** Diferencia de fase envuelta a (-π, π]. */
    function wrapPhase(d) { return d - TWO_PI * Math.round(d / TWO_PI); }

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
        const vExtra = new Float64Array(size);   // potencial del agitador en el instante actual
        let stir = null;                          // {amp, width, radius, omega, theta0}
        let trapOn = true;                        // trampa armónica encendida (solo afecta al tiempo real)
        let dxRe = null, dxIm = null, dyRe = null, dyIm = null;   // derivadas espectrales (perezosas)
        const kd = new Float64Array(N);           // k para derivar (sin el modo de Nyquist)
        for (let i = 0; i < N; i++) kd[i] = i === N / 2 ? 0 : kv[i];
        const gx = new Float64Array(N), gy = new Float64Array(N);

        const sim = {
            N, L, g, dx, x, V, K2, psiRe, psiIm,
            t: 0,
            trapOn: true,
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
                const h = 0.5 * dt, vt = trapOn ? 1 : 0;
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
                        const veff = vt * V[i] + vExtra[i] + g * (re * re + im * im);
                        const c = Math.cos(veff * h), s = -Math.sin(veff * h);
                        psiRe[i] = re * c - im * s;
                        psiIm[i] = re * s + im * c;
                    }
                }
            },

            /** Un paso de tiempo real (Strang, unitario). */
            step(dt) {
                if (stir) sim._fillStirrer(sim.t + 0.5 * dt);   // V_stir en el punto medio del paso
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
             *   stirrer = ∫ V_stir(t)|ψ|² (0 sin agitador),
             *   energy = suma de las cuatro,  mu = kinetic + potential + stirrer + 2·interaction.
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
                    pot += (trapOn ? V[i] : 0) * rho;
                    int4 += rho * rho;
                }
                const potential = pot * dA / n0;
                const interaction = 0.5 * g * int4 * dA / (n0 * n0);
                let stirrer = 0;
                if (stir) {
                    sim._fillStirrer(sim.t);
                    let st = 0;
                    for (let i = 0; i < size; i++) st += vExtra[i] * (psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i]);
                    stirrer = st * dA / n0;
                }
                return {
                    kinetic, potential, interaction, stirrer,
                    energy: kinetic + potential + interaction + stirrer,
                    mu: kinetic + potential + stirrer + 2 * interaction
                };
            },

            /** ⟨r²⟩ = ∫ r²|ψ|² / ∫|ψ|² */
            meanR2() {
                let s = 0;
                for (let i = 0; i < size; i++) s += R2[i] * (psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i]);
                return s * dA / sim.norm();
            },

            // ------------------------------------------------------------ trampa, expansión e interferencia
            /**
             * Enciende o apaga la trampa armónica V = ½r². Solo afecta al tiempo real y a la energía potencial;
             * el tiempo imaginario (estado fundamental) usa siempre la trampa.
             */
            setTrap(on) {
                trapOn = !!on;
                sim.trapOn = trapOn;
                sim._mu = null;
            },

            /**
             * Fracción de la norma en el marco exterior de la caja (|x| o |y| > L/2 - margin; margin = L/8 por
             * defecto). La caja es periódica: si esta fracción deja de ser despreciable, las imágenes interfieren
             * y el resultado ya no representa un condensado libre.
             */
            edgeFraction(margin) {
                const m = margin === undefined ? L / 8 : margin, lim = L / 2 - m;
                let edge = 0, total = 0;
                for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
                    const idx = j * N + i, rho = psiRe[idx] * psiRe[idx] + psiIm[idx] * psiIm[idx];
                    total += rho;
                    if (Math.abs(x[i]) > lim || Math.abs(x[j]) > lim) edge += rho;
                }
                return edge / total;
            },

            /**
             * Dos nubes gaussianas centradas en (±separation/2, 0), cada una ∝ exp(-r²/(2σ²)), con fase relativa
             * `phase`: ψ = G(x - x₀) + e^{i·phase}·G(x + x₀). Se normaliza. Para g = 0 y trampa apagada, en t las franjas
             * de la densidad tienen número de onda k = separation·t/(σ⁴ + t²) (solución exacta de la gaussiana libre).
             */
            setTwoClouds(o) {
                const sep = o && o.separation !== undefined ? o.separation : 6;
                const sigma = o && o.sigma !== undefined ? o.sigma : 0.8;
                const phase = o && o.phase !== undefined ? o.phase : 0;
                if (!(sep >= 0) || !(sigma > 0) || !Number.isFinite(phase)) throw new RangeError('parámetros de las dos nubes no válidos');
                const x0 = sep / 2, s2 = 2 * sigma * sigma, c = Math.cos(phase), sn = Math.sin(phase);
                for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
                    const y2 = x[j] * x[j];
                    const a = Math.exp(-((x[i] - x0) ** 2 + y2) / s2), b = Math.exp(-((x[i] + x0) ** 2 + y2) / s2);
                    psiRe[j * N + i] = a + b * c;
                    psiIm[j * N + i] = b * sn;
                }
                sim.normalize();
                sim.t = 0;
                sim._mu = null;
            },

            // ------------------------------------------------------------ agitador
            /**
             * Agitador gaussiano V_stir = amp·exp(-|r - r_c(t)|²/(2w²)) con r_c(t) = radius·(cos θ, sin θ),
             * θ = θ₀ + omega·t. Solo actúa en tiempo real (el tiempo imaginario lo ignora).
             * setStirrer(null) lo quita. amp ≥ 0, width > 0, radius ≥ 0.
             */
            setStirrer(o) {
                if (o === null || o === undefined || !(o.amp > 0)) { stir = null; vExtra.fill(0); return; }
                const width = o.width === undefined ? 0.5 : o.width;
                const radius = o.radius === undefined ? 2 : o.radius;
                if (!(width > 0) || !(radius >= 0) || !Number.isFinite(o.amp)) throw new RangeError('agitador no válido');
                stir = { amp: o.amp, width, radius, omega: o.omega || 0, theta0: o.theta0 || 0 };
                sim._fillStirrer(sim.t);
            },

            /** Centro del agitador en el instante t (o null si no hay agitador). */
            stirrerCenter(time) {
                if (!stir) return null;
                const th = stir.theta0 + stir.omega * (time === undefined ? sim.t : time);
                return { x: stir.radius * Math.cos(th), y: stir.radius * Math.sin(th), width: stir.width };
            },

            _fillStirrer(time) {
                const c = sim.stirrerCenter(time), w2 = 2 * stir.width * stir.width;
                for (let i = 0; i < N; i++) {
                    gx[i] = Math.exp(-((x[i] - c.x) ** 2) / w2);
                    gy[i] = Math.exp(-((x[i] - c.y) ** 2) / w2);
                }
                for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) vExtra[j * N + i] = stir.amp * gx[i] * gy[j];
            },

            // ------------------------------------------------------------ vórtices
            /**
             * Imprime un vórtice de carga entera `charge` en (x0, y0): ψ → ψ·f(d)·e^{i·charge·φ},
             * con f = (d/√(d²+ξ²))^|charge| para vaciar el núcleo (ξ = core, 0.5 por defecto). Renormaliza.
             */
            imprintVortex(x0, y0, charge, core) {
                if (!Number.isInteger(charge) || charge === 0) throw new RangeError('la carga debe ser un entero no nulo');
                const xi2 = (core === undefined ? 0.5 : core) ** 2, m = Math.abs(charge);
                for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
                    const ddx = x[i] - x0, ddy = x[j] - y0, d2 = ddx * ddx + ddy * ddy;
                    const f = Math.pow(d2 / (d2 + xi2), m / 2);
                    const ph = charge * Math.atan2(ddy, ddx), c = Math.cos(ph), sn = Math.sin(ph);
                    const idx = j * N + i, re = psiRe[idx], im = psiIm[idx];
                    psiRe[idx] = f * (re * c - im * sn);
                    psiIm[idx] = f * (re * sn + im * c);
                }
                sim.normalize();
                sim._mu = null;
            },

            /**
             * Enrollamiento de fase sobre el rectángulo de la malla de esquinas (i0,j0)–(i1,j1), recorrido
             * en sentido antihorario: Σ de diferencias de fase envueltas / 2π. Con la malla suficientemente
             * fina (salto de fase < π entre vecinos) es el entero n = Σ cargas encerradas. Se devuelve sin redondear.
             */
            windingRect(i0, j0, i1, j1) {
                if (!(i1 > i0 && j1 > j0 && i0 >= 0 && j0 >= 0 && i1 < N && j1 < N)) throw new RangeError('rectángulo no válido');
                const ph = (i, j) => Math.atan2(psiIm[j * N + i], psiRe[j * N + i]);
                let sum = 0, prev = ph(i0, j0), cur;
                for (let i = i0 + 1; i <= i1; i++) { cur = ph(i, j0); sum += wrapPhase(cur - prev); prev = cur; }
                for (let j = j0 + 1; j <= j1; j++) { cur = ph(i1, j); sum += wrapPhase(cur - prev); prev = cur; }
                for (let i = i1 - 1; i >= i0; i--) { cur = ph(i, j1); sum += wrapPhase(cur - prev); prev = cur; }
                for (let j = j1 - 1; j >= j0; j--) { cur = ph(i0, j); sum += wrapPhase(cur - prev); prev = cur; }
                return sum / TWO_PI;
            },

            /**
             * Detecta vórtices: celdas cuyo enrollamiento de fase no es 0. Devuelve [{x, y, charge}] con la posición
             * en el centro de la celda (precisión ±dx/2). Se ignoran las celdas donde el máximo de la densidad en el
             * entorno 6×6 es < minDensity·ρ_max (fase sin sentido en el vacío); minDensity = 0.1 por defecto.
             * Limitación: dentro de una celda la fase envuelta solo distingue con fiabilidad |carga| ≤ 1; una carga
             * ≥ 2 concentrada en una celda se subestima (usa windingRect sobre un rectángulo mayor para contarla).
             */
            findVortices(o) {
                const minDensity = o && o.minDensity !== undefined ? o.minDensity : 0.1;
                let rmax = 0;
                const rho = new Float64Array(size);
                for (let i = 0; i < size; i++) { rho[i] = psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i]; if (rho[i] > rmax) rmax = rho[i]; }
                const out = [];
                const ph = (i, j) => Math.atan2(psiIm[j * N + i], psiRe[j * N + i]);
                for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
                    const a = ph(i, j), b = ph(i + 1, j), c = ph(i + 1, j + 1), d = ph(i, j + 1);
                    const w = Math.round((wrapPhase(b - a) + wrapPhase(c - b) + wrapPhase(d - c) + wrapPhase(a - d)) / TWO_PI);
                    if (w === 0) continue;
                    let m = 0;
                    for (let jj = Math.max(j - 2, 0); jj <= Math.min(j + 3, N - 1); jj++)
                        for (let ii = Math.max(i - 2, 0); ii <= Math.min(i + 3, N - 1); ii++) if (rho[jj * N + ii] > m) m = rho[jj * N + ii];
                    if (m >= minDensity * rmax) out.push({ x: 0.5 * (x[i] + x[i + 1]), y: 0.5 * (x[j] + x[j + 1]), charge: w });
                }
                return out;
            },

            _derivatives() {
                if (dxRe === null) { dxRe = new Float64Array(size); dxIm = new Float64Array(size); dyRe = new Float64Array(size); dyIm = new Float64Array(size); }
                wRe.set(psiRe); wIm.set(psiIm);
                FFT.transform2D(plan, wRe, wIm, false);
                for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
                    const idx = j * N + i, re = wRe[idx], im = wIm[idx];
                    // ∂/∂x → i·kx·ψ̂ ; ∂/∂y → i·ky·ψ̂
                    dxRe[idx] = -kd[i] * im; dxIm[idx] = kd[i] * re;
                    dyRe[idx] = -kd[j] * im; dyIm[idx] = kd[j] * re;
                }
                FFT.transform2D(plan, dxRe, dxIm, true);
                FFT.transform2D(plan, dyRe, dyIm, true);
            },

            /** Campo de velocidad v = Im(ψ*∇ψ)/|ψ|² (ħ/m = 1) en vxOut, vyOut; 0 donde |ψ|² es despreciable. */
            velocity(vxOut, vyOut) {
                sim._derivatives();
                let rmax = 0;
                for (let i = 0; i < size; i++) { const r = psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i]; if (r > rmax) rmax = r; }
                const floor = 1e-10 * rmax;
                for (let i = 0; i < size; i++) {
                    const rho = psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i];
                    if (rho <= floor) { vxOut[i] = 0; vyOut[i] = 0; continue; }
                    vxOut[i] = (psiRe[i] * dxIm[i] - psiIm[i] * dxRe[i]) / rho;
                    vyOut[i] = (psiRe[i] * dyIm[i] - psiIm[i] * dyRe[i]) / rho;
                }
            },

            /** ⟨L_z⟩ por partícula = ∫ Im[ψ*(x ∂yψ - y ∂xψ)] / ∫|ψ|²  (ħ = 1). */
            angularMomentum() {
                sim._derivatives();
                let s = 0;
                for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
                    const idx = j * N + i;
                    const aRe = x[i] * dyRe[idx] - x[j] * dxRe[idx], aIm = x[i] * dyIm[idx] - x[j] * dxIm[idx];
                    s += psiRe[idx] * aIm - psiIm[idx] * aRe;
                }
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
