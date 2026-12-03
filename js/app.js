/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
(function (root, factory) {
    const isNode = typeof module === 'object' && module.exports;
    const api = factory(isNode ? require('./gpe.js') : root.GPE, isNode ? require('./stepper.js') : root.Stepper);
    if (isNode) module.exports = api;
    else root.GPEApp = api;
    if (typeof document !== 'undefined' && typeof window !== 'undefined') api.init(document, window);
}(typeof self !== 'undefined' ? self : this, function (GPE, Stepper) {
    'use strict';

    // ---------------------------------------------------------------- textos ES / EN / FR
    const i18n = {
        es: {
            docTitle: 'Laboratorio de Gross-Pitaevskii 2D',
            mainTitle: 'Laboratorio de Gross-Pitaevskii 2D',
            toggleSidebar: 'Mostrar u ocultar el panel',
            canvasLabel: 'Densidad de probabilidad |ψ|² del condensado en el plano x-y',
            lblG: 'Interacción g',
            lblGrid: 'Malla',
            lblSpeed: 'Velocidad (pasos por tick)',
            btnGround: 'Estado fundamental',
            btnPlay: 'Reproducir',
            btnPause: 'Pausar',
            btnKick: 'Patada de respiración',
            btnReset: 'Reiniciar',
            statT: 't',
            statNorm: 'Norma',
            statE: 'E por partícula',
            statMu: 'μ',
            statR2: '⟨r²⟩',
            statusIdle: 'En reposo. Pulsa «Reproducir» o «Patada de respiración».',
            statusRelaxing: 'Relajando al estado fundamental (tiempo imaginario)… velocidad de cambio de ψ: {rate}',
            statusConverged: 'Estado fundamental alcanzado para g = {g}.',
            statusRunning: 'Evolucionando en tiempo real (paso fijo, 60 ticks por segundo).',
            hintText: 'El color muestra la densidad |ψ|² (más claro = más densidad). Con g = 0 el estado fundamental es una gaussiana; al subir g la repulsión ensancha la nube. Si cambias g con la nube ya formada y pulsas «Reproducir», verás cómo respira.',
            sumData: '📊 Panel de Datos',
            txtData: 'Unidades adimensionales: ħ = m = ω = 1 (longitudes en unidades del oscilador y tiempos en 1/ω). g es la interacción de campo medio de la ecuación, sin unidades de átomos reales. Malla periódica de 64×64 (caja de lado 16, g hasta 200) o de 128×128 (caja de lado 20, g hasta 1000). Paso temporal fijo Δt = 0,004 y 60 ticks por segundo, independientes de la frecuencia de la pantalla.',
            sumTheory: '🔬 Explicaciones',
            txtTheory: 'La función de onda ψ describe todos los átomos del condensado en el mismo estado (aproximación de campo medio). «Estado fundamental» relaja ψ en tiempo imaginario hasta el mínimo de energía. «Reproducir» evoluciona en tiempo real con el método split-step de Fourier. «Patada de respiración» comprime y expande la nube: el radio cuadrático medio ⟨r²⟩ oscila con periodo π (frecuencia 2ω). Ese resultado exacto para una interacción de contacto en 2D lo publicaron Pitaevskii y Rosch (Phys. Rev. A 55, R853, 1997) y las pruebas de este repositorio lo comprueban numéricamente. Para g grande el perfil se acerca al de Thomas-Fermi.',
            lblEq: '📐 Ecuaciones de este laboratorio',
            eqNameGpe: 'Ecuación de Gross-Pitaevskii 2D',
            eqNameTrap: 'Trampa armónica y normalización',
            eqNameEn: 'Energía por partícula',
            eqNameSplit: 'Paso split-step de Strang (tiempo real)',
            eqNameTf: 'Límite de Thomas-Fermi (g grande)',
            eqNameBr: 'Modo de respiración (frecuencia 2ω)',
            eqScope: 'Este laboratorio usa las ecuaciones de la lista de arriba. NO usa las ecuaciones térmicas de bose-einstein-lab (longitud de onda de De Broglie, fracción condensada N₀/N = 1 − (T/T_c)², velocidades de Maxwell-Boltzmann 2D), que viven en ese repositorio. Los vórtices cuantizados llegarán en la Fase 3 de este proyecto.',
            siblingLink: 'Ver bose-einstein-lab'
        },
        en: {
            docTitle: '2D Gross-Pitaevskii Lab',
            mainTitle: '2D Gross-Pitaevskii Lab',
            toggleSidebar: 'Show or hide the panel',
            canvasLabel: 'Probability density |ψ|² of the condensate in the x-y plane',
            lblG: 'Interaction g',
            lblGrid: 'Grid',
            lblSpeed: 'Speed (steps per tick)',
            btnGround: 'Ground state',
            btnPlay: 'Play',
            btnPause: 'Pause',
            btnKick: 'Breathing kick',
            btnReset: 'Reset',
            statT: 't',
            statNorm: 'Norm',
            statE: 'E per particle',
            statMu: 'μ',
            statR2: '⟨r²⟩',
            statusIdle: 'Idle. Press “Play” or “Breathing kick”.',
            statusRelaxing: 'Relaxing to the ground state (imaginary time)… rate of change of ψ: {rate}',
            statusConverged: 'Ground state reached for g = {g}.',
            statusRunning: 'Evolving in real time (fixed step, 60 ticks per second).',
            hintText: 'Colour shows the density |ψ|² (lighter = denser). With g = 0 the ground state is a Gaussian; raising g, repulsion widens the cloud. If you change g once the cloud has formed and press “Play”, you will see it breathe.',
            sumData: '📊 Data panel',
            txtData: 'Dimensionless units: ħ = m = ω = 1 (lengths in oscillator units, times in 1/ω). g is the mean-field interaction of the equation, with no real-atom units. Periodic grid of 64×64 (box side 16, g up to 200) or 128×128 (box side 20, g up to 1000). Fixed time step Δt = 0.004 and 60 ticks per second, independent of the screen refresh rate.',
            sumTheory: '🔬 Explanations',
            txtTheory: 'The wave function ψ describes all atoms of the condensate in the same state (mean-field approximation). “Ground state” relaxes ψ in imaginary time down to the energy minimum. “Play” evolves in real time with the split-step Fourier method. “Breathing kick” compresses and expands the cloud: the mean square radius ⟨r²⟩ oscillates with period π (frequency 2ω). This exact result for a contact interaction in 2D was published by Pitaevskii and Rosch (Phys. Rev. A 55, R853, 1997) and this repository’s tests check it numerically. For large g the profile approaches the Thomas-Fermi one.',
            lblEq: '📐 Equations of this lab',
            eqNameGpe: '2D Gross-Pitaevskii equation',
            eqNameTrap: 'Harmonic trap and normalisation',
            eqNameEn: 'Energy per particle',
            eqNameSplit: 'Strang split-step (real time)',
            eqNameTf: 'Thomas-Fermi limit (large g)',
            eqNameBr: 'Breathing mode (frequency 2ω)',
            eqScope: 'This lab uses the equations listed above. It does NOT use the thermal equations of bose-einstein-lab (de Broglie wavelength, condensed fraction N₀/N = 1 − (T/T_c)², 2D Maxwell-Boltzmann speeds), which live in that repository. Quantised vortices will arrive in Phase 3 of this project.',
            siblingLink: 'See bose-einstein-lab'
        },
        fr: {
            docTitle: 'Laboratoire de Gross-Pitaevskii 2D',
            mainTitle: 'Laboratoire de Gross-Pitaevskii 2D',
            toggleSidebar: 'Afficher ou masquer le panneau',
            canvasLabel: 'Densité de probabilité |ψ|² du condensat dans le plan x-y',
            lblG: 'Interaction g',
            lblGrid: 'Maillage',
            lblSpeed: 'Vitesse (pas par tick)',
            btnGround: 'État fondamental',
            btnPlay: 'Lecture',
            btnPause: 'Pause',
            btnKick: 'Impulsion de respiration',
            btnReset: 'Réinitialiser',
            statT: 't',
            statNorm: 'Norme',
            statE: 'E par particule',
            statMu: 'μ',
            statR2: '⟨r²⟩',
            statusIdle: 'Au repos. Appuyez sur « Lecture » ou « Impulsion de respiration ».',
            statusRelaxing: 'Relaxation vers l’état fondamental (temps imaginaire)… vitesse de variation de ψ : {rate}',
            statusConverged: 'État fondamental atteint pour g = {g}.',
            statusRunning: 'Évolution en temps réel (pas fixe, 60 ticks par seconde).',
            hintText: 'La couleur montre la densité |ψ|² (plus clair = plus dense). Avec g = 0, l’état fondamental est une gaussienne ; en augmentant g, la répulsion élargit le nuage. Si vous changez g une fois le nuage formé et appuyez sur « Lecture », vous le verrez respirer.',
            sumData: '📊 Panneau de données',
            txtData: 'Unités sans dimension : ħ = m = ω = 1 (longueurs en unités de l’oscillateur, temps en 1/ω). g est l’interaction de champ moyen de l’équation, sans unités d’atomes réels. Maillage périodique de 64×64 (boîte de côté 16, g jusqu’à 200) ou de 128×128 (boîte de côté 20, g jusqu’à 1000). Pas de temps fixe Δt = 0,004 et 60 ticks par seconde, indépendants de la fréquence de l’écran.',
            sumTheory: '🔬 Explications',
            txtTheory: 'La fonction d’onde ψ décrit tous les atomes du condensat dans le même état (approximation de champ moyen). « État fondamental » relaxe ψ en temps imaginaire jusqu’au minimum d’énergie. « Lecture » évolue en temps réel avec la méthode split-step de Fourier. « Impulsion de respiration » comprime puis dilate le nuage : le rayon quadratique moyen ⟨r²⟩ oscille avec la période π (fréquence 2ω). Ce résultat exact pour une interaction de contact en 2D a été publié par Pitaevskii et Rosch (Phys. Rev. A 55, R853, 1997) et les tests de ce dépôt le vérifient numériquement. Pour g grand, le profil se rapproche de celui de Thomas-Fermi.',
            lblEq: '📐 Équations de ce laboratoire',
            eqNameGpe: 'Équation de Gross-Pitaevskii 2D',
            eqNameTrap: 'Piège harmonique et normalisation',
            eqNameEn: 'Énergie par particule',
            eqNameSplit: 'Pas split-step de Strang (temps réel)',
            eqNameTf: 'Limite de Thomas-Fermi (g grand)',
            eqNameBr: 'Mode de respiration (fréquence 2ω)',
            eqScope: 'Ce laboratoire utilise les équations listées ci-dessus. Il n’utilise PAS les équations thermiques de bose-einstein-lab (longueur d’onde de De Broglie, fraction condensée N₀/N = 1 − (T/T_c)², vitesses de Maxwell-Boltzmann 2D), qui se trouvent dans ce dépôt. Les vortex quantifiés arriveront en Phase 3 de ce projet.',
            siblingLink: 'Voir bose-einstein-lab'
        }
    };

    // ---------------------------------------------------------------- utilidades puras
    /** Mapa de color: t ∈ [0,1] → [r,g,b]. Azul noche → verde → blanco. */
    function colorFor(t) {
        const x = t < 0 ? 0 : t > 1 ? 1 : t;
        const stops = [[2, 6, 23], [34, 197, 94], [255, 255, 255]];
        const pos = x * 2, k = pos >= 2 ? 1 : Math.floor(pos), f = pos - k;
        const a = stops[k], b = stops[k + 1];
        return [Math.round(a[0] + (b[0] - a[0]) * f), Math.round(a[1] + (b[1] - a[1]) * f), Math.round(a[2] + (b[2] - a[2]) * f)];
    }

    /** Configuración por tamaño de malla (caja y g máxima que la malla resuelve bien). */
    const GRIDS = {
        64: { L: 16, gMax: 200, relaxSteps: 25 },
        128: { L: 20, gMax: 1000, relaxSteps: 10 }
    };
    const DT = 0.004;           // paso temporal fijo del modelo
    const TICKS_PER_SECOND = 60;
    const KICK_ALPHA = 0.1;

    function translate(lang, key, vars) {
        const dict = i18n[lang] || i18n.es;
        let s = dict[key] !== undefined ? dict[key] : i18n.es[key];
        if (s === undefined) return key;
        if (vars) for (const k of Object.keys(vars)) s = s.split('{' + k + '}').join(String(vars[k]));
        return s;
    }

    function applyLang(doc, lang) {
        const l = lang in i18n ? lang : 'es';
        doc.documentElement.lang = l;
        doc.title = i18n[l].docTitle;
        doc.querySelectorAll('[data-i18n]').forEach(function (el) {
            const key = el.getAttribute('data-i18n');
            if (i18n[l][key] !== undefined) el.textContent = i18n[l][key];
        });
        return l;
    }

    // ---------------------------------------------------------------- interfaz
    function init(doc, win) {
        const $ = (id) => doc.getElementById(id);
        const canvas = $('simCanvas');
        const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
        const nav = (win.navigator && win.navigator.language || 'es').slice(0, 2);
        let lang = nav in i18n ? nav : 'es';
        let sim = null, N = 64, mode = 'idle', running = false, relaxInfo = null;
        let scaleMax = 1, dirty = true, tickCount = 0, convergedFor = null;
        let density = null, off = null, offCtx = null, img = null;
        const stepper = Stepper.createFixedStepper(TICKS_PER_SECOND, 5, 250);
        const t = (key, vars) => translate(lang, key, vars);
        const fmt = (x, d) => Number.isFinite(x) ? x.toFixed(d) : '–';

        function setupGrid(n, g) {
            N = n;
            sim = GPE.createSimulation({ N, L: GRIDS[N].L, g });
            sim.setGaussian(1.5);
            density = new Float64Array(N * N);
            off = doc.createElement('canvas');
            off.width = N; off.height = N;
            offCtx = off.getContext ? off.getContext('2d') : null;
            img = offCtx && offCtx.createImageData ? offCtx.createImageData(N, N) : null;
            const slider = $('gSlider');
            slider.max = String(GRIDS[N].gMax);
            if (Number(slider.value) > GRIDS[N].gMax) slider.value = String(GRIDS[N].gMax);
            convergedFor = null;
            relax();
        }

        function relax() {
            running = false; mode = 'relaxing'; relaxInfo = null; convergedFor = null;
            updateButtons(); refreshScale(); dirty = true;
        }

        function refreshScale() {
            sim.density(density);
            let m = 0;
            for (let i = 0; i < density.length; i++) if (density[i] > m) m = density[i];
            scaleMax = m > 0 ? m : 1;
        }

        function updateStatus() {
            const el = $('status');
            if (!el) return;
            if (mode === 'relaxing') el.textContent = t('statusRelaxing', { rate: relaxInfo ? relaxInfo.rate.toExponential(1) : '…' });
            else if (running) el.textContent = t('statusRunning');
            else if (convergedFor !== null) el.textContent = t('statusConverged', { g: convergedFor });
            else el.textContent = t('statusIdle');
        }

        function updateButtons() {
            const b = $('btnPlay');
            if (b) b.textContent = running ? t('btnPause') : t('btnPlay');
            updateStatus();
        }

        function updateStats() {
            const e = sim.energies();
            $('statT').textContent = fmt(sim.t, 2);
            $('statNorm').textContent = fmt(sim.norm(), 6);
            $('statE').textContent = fmt(e.energy, 4);
            $('statMu').textContent = fmt(e.mu, 4);
            $('statR2').textContent = fmt(sim.meanR2(), 4);
        }

        function tick() {
            tickCount++;
            if (mode === 'relaxing') {
                relaxInfo = sim.relaxChunk({ dtau: DT, steps: GRIDS[N].relaxSteps, tol: 1e-6 });
                if (relaxInfo.converged) { mode = 'idle'; convergedFor = sim.g; refreshScale(); updateStats(); }
                dirty = true; updateStatus();
            } else if (running) {
                const steps = Number($('speedSlider').value) || 1;
                for (let k = 0; k < steps; k++) sim.step(DT);
                dirty = true;
            }
            if (dirty && tickCount % 6 === 0) updateStats();
        }

        function draw() {
            if (!ctx || !offCtx || !img) { dirty = false; return; }
            sim.density(density);
            const d = img.data;
            for (let j = 0; j < N; j++) {
                const row = N - 1 - j;   // +y hacia arriba
                for (let i = 0; i < N; i++) {
                    const c = colorFor(density[j * N + i] / scaleMax);
                    const p = (row * N + i) * 4;
                    d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255;
                }
            }
            offCtx.putImageData(img, 0, 0);
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
            dirty = false;
        }

        function frame(now) {
            const n = stepper.advance(now);
            for (let k = 0; k < n; k++) tick();
            if (dirty) draw();
            win.requestAnimationFrame(frame);
        }

        function setLang(l) {
            lang = applyLang(doc, l);
            const sel = $('langSelect'); if (sel) sel.value = lang;
            if (canvas) canvas.setAttribute('aria-label', t('canvasLabel'));
            const tg = $('toggleSidebar'); if (tg) { tg.setAttribute('title', t('toggleSidebar')); tg.setAttribute('aria-label', t('toggleSidebar')); }
            updateButtons();
        }

        // ---- eventos
        $('langSelect').addEventListener('change', (e) => setLang(e.target.value));
        $('toggleSidebar').addEventListener('click', () => {
            const layout = $('layout');
            const collapsed = layout.classList.toggle('collapsed');
            $('toggleSidebar').setAttribute('aria-expanded', String(!collapsed));
        });
        $('gSlider').addEventListener('input', (e) => {
            const g = Number(e.target.value);
            $('gVal').textContent = String(g);
            sim.setG(g); convergedFor = null; updateStatus(); updateStats();
        });
        $('gridSelect').addEventListener('change', (e) => setupGrid(Number(e.target.value), Number($('gSlider').value)));
        $('speedSlider').addEventListener('input', (e) => { $('speedVal').textContent = e.target.value; });
        $('btnGround').addEventListener('click', () => relax());
        $('btnPlay').addEventListener('click', () => {
            if (mode === 'relaxing') mode = 'idle';
            running = !running; updateButtons();
        });
        $('btnKick').addEventListener('click', () => {
            if (mode === 'relaxing') mode = 'idle';
            sim.applyBreathingKick(KICK_ALPHA);
            running = true; convergedFor = null; dirty = true; updateButtons();
        });
        $('btnReset').addEventListener('click', () => {
            sim.setGaussian(1.5); running = false; mode = 'idle'; convergedFor = null;
            refreshScale(); dirty = true; updateStats(); updateButtons();
        });

        setLang(lang);
        setupGrid(64, Number($('gSlider').value));
        $('gVal').textContent = $('gSlider').value;
        updateStats();
        win.requestAnimationFrame(frame);
        return { get sim() { return sim; }, tick, draw, setLang, setupGrid };
    }

    return { i18n, GRIDS, DT, TICKS_PER_SECOND, colorFor, translate, applyLang, init };
}));
