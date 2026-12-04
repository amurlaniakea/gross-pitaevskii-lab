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
            hintText: 'El color muestra la densidad |ψ|² (más claro = más denso). Prueba: imprime un vórtice y mira cómo orbita; activa el agitador con Ω > 0 y observa cómo nuclea vórtices; cambia a la vista de Fase para ver el ciclo completo de colores alrededor de cada vórtice. Si cambias g con la nube ya formada y pulsas «Reproducir», verás cómo respira. Con «Liberar trampa» la nube se expande libremente; «Dos condensados» suelta dos nubes y verás franjas de interferencia cuyo desplazamiento depende de la fase relativa (la malla 128 tiene más caja, así que las franjas duran más).',
            sumData: '📊 Panel de Datos',
            txtData: 'Unidades adimensionales: ħ = m = ω = 1 (longitudes en unidades del oscilador y tiempos en 1/ω). g es la interacción de campo medio de la ecuación, sin unidades de átomos reales. Malla periódica de 64×64 (caja de lado 16, g hasta 200) o de 128×128 (caja de lado 20, g hasta 1000). Paso temporal fijo Δt = 0,004 y 60 ticks por segundo, independientes de la frecuencia de la pantalla. El agitador es una gaussiana de anchura 0,8 que solo actúa en tiempo real. Los vórtices se detectan por celda con precisión de ±0,5 celdas; una carga ±2 dentro de una sola celda se subestima. Durante la interferencia el contador cuenta puntos nodales de ψ (pares vórtice–antivórtice), que existen también en ondas lineales. La expansión libre y las franjas solo valen mientras la nube no llegue al borde de la caja periódica (la fracción de norma en el borde se muestra en las estadísticas).',
            sumTheory: '🔬 Explicaciones',
            txtTheory: 'La función de onda ψ describe todos los átomos del condensado en el mismo estado (aproximación de campo medio). «Estado fundamental» relaja ψ en tiempo imaginario hasta el mínimo de energía. «Reproducir» evoluciona en tiempo real con el método split-step de Fourier. «Patada de respiración» comprime y expande la nube: ⟨r²⟩ oscila con periodo π (frecuencia 2ω), resultado exacto para una interacción de contacto en 2D publicado por Pitaevskii y Rosch (Phys. Rev. A 55, R853, 1997) y comprobado numéricamente por las pruebas de este repositorio. Un vórtice es un punto donde ψ = 0 y la fase gira 2πn a su alrededor, de modo que la circulación de v = ∇θ está cuantizada (ħ/m = 1). Se detecta sumando los saltos de fase en cada celda. Agitar un condensado con un haz láser para formar vórtices lo realizó el experimento de Madison, Chevy, Wohlleben y Dalibard (Phys. Rev. Lett. 84, 806, 2000); esta simulación es 2D de campo medio y no lo reproduce. En ella, con Ω > 0 aparecen vórtices de carga positiva y ⟨L_z⟩ crece; con Ω < 0 ocurre la imagen especular; un vórtice impreso gira alrededor del centro en el sentido de su circulación (observado en este código, no atribuido a una fuente). Al apagar la trampa, con interacción de contacto en 2D, ⟨r²⟩(t) = ⟨r²⟩₀ + 2E·t² si parte del reposo (E conservada): se deduce de la misma identidad con ω = 0 y se comprueba numéricamente aquí (no se atribuye a una fuente). Dos nubes gaussianas libres (g = 0) interfieren con franjas de número de onda k = d·t/(σ⁴+t²), solución exacta de la gaussiana libre; la fase relativa las desplaza.',
            lblEq: '📐 Ecuaciones de este laboratorio',
            eqNameGpe: 'Ecuación de Gross-Pitaevskii 2D',
            eqNameTrap: 'Trampa armónica y normalización',
            eqNameEn: 'Energía por partícula',
            eqNameSplit: 'Paso split-step de Strang (tiempo real)',
            eqNameTf: 'Límite de Thomas-Fermi (g grande)',
            eqNameBr: 'Modo de respiración (frecuencia 2ω)',
            eqScope: 'Este laboratorio usa las ecuaciones de la lista de arriba. NO usa las ecuaciones térmicas de bose-einstein-lab (longitud de onda de De Broglie, fracción condensada N₀/N = 1 − (T/T_c)², velocidades de Maxwell-Boltzmann 2D), que viven en ese repositorio.',
            lblView: 'Vista',
            optViewDensity: 'Densidad |ψ|²',
            optViewPhase: 'Fase arg ψ (brillo = densidad)',
            lblMarkVortices: 'Marcar vórtices (rojo +, azul −)',
            lblCharge: 'Carga del vórtice a imprimir',
            btnImprint: 'Imprimir vórtice (clic en el lienzo)',
            statusImprint: 'Haz clic en el lienzo para imprimir un vórtice de carga {q}.',
            lblStirrer: 'Agitador giratorio (solo en tiempo real)',
            lblStirAmp: 'Amplitud',
            lblStirRadius: 'Radio de la órbita',
            lblStirOmega: 'Velocidad angular Ω',
            statVort: 'Vórtices (carga neta)',
            statLz: '⟨L_z⟩',
            eqNameVel: 'Velocidad y circulación cuantizada',
            eqNameWind: 'Detección: enrollamiento de fase por celda',
            eqNameStir: 'Agitador gaussiano giratorio',
            eqNameRot: 'Sistema rotante (cantidad conservada)',
            btnTrapOff: 'Liberar trampa',
            btnTrapOn: 'Reponer trampa',
            btnTwo: 'Dos condensados (se sueltan)',
            lblSep: 'Separación',
            lblPhase: 'Fase relativa',
            lblProfile: 'Perfil de densidad en y = 0',
            statEdge: 'Norma en el borde',
            statusEdge: 'La nube llega al borde de la caja periódica: las imágenes interfieren y el resultado ya no es físico.',
            eqNameExp: 'Expansión libre desde el reposo (contacto 2D, trampa apagada)',
            eqNameFringe: 'Franjas de dos nubes gaussianas libres (g = 0)',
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
            hintText: 'Colour shows the density |ψ|² (lighter = denser). Try this: imprint a vortex and watch it orbit; switch the stirrer on with Ω > 0 and watch it nucleate vortices; change to the Phase view to see the full colour cycle around each vortex. If you change g once the cloud has formed and press “Play”, you will see it breathe. With “Release trap” the cloud expands freely; “Two condensates” releases two clouds and you will see interference fringes whose shift depends on the relative phase (the 128 grid has a bigger box, so the fringes last longer).',
            sumData: '📊 Data panel',
            txtData: 'Dimensionless units: ħ = m = ω = 1 (lengths in oscillator units, times in 1/ω). g is the mean-field interaction of the equation, with no real-atom units. Periodic grid of 64×64 (box side 16, g up to 200) or 128×128 (box side 20, g up to 1000). Fixed time step Δt = 0.004 and 60 ticks per second, independent of the screen refresh rate. The stirrer is a Gaussian of width 0.8 acting in real time only. Vortices are detected per cell with ±0.5-cell precision; a charge ±2 inside a single cell is underestimated. During interference the counter counts nodal points of ψ (vortex–antivortex pairs), which also exist in linear waves. Free expansion and fringes are only valid while the cloud does not reach the edge of the periodic box (the fraction of norm at the edge is shown in the statistics).',
            sumTheory: '🔬 Explanations',
            txtTheory: 'The wave function ψ describes all atoms of the condensate in the same state (mean-field approximation). “Ground state” relaxes ψ in imaginary time down to the energy minimum. “Play” evolves in real time with the split-step Fourier method. “Breathing kick” compresses and expands the cloud: ⟨r²⟩ oscillates with period π (frequency 2ω), an exact result for a contact interaction in 2D published by Pitaevskii and Rosch (Phys. Rev. A 55, R853, 1997) and checked numerically by this repository’s tests. A vortex is a point where ψ = 0 and the phase winds by 2πn around it, so the circulation of v = ∇θ is quantised (ħ/m = 1). It is detected by summing the phase jumps around each cell. Stirring a condensate with a laser beam to form vortices was done in the experiment of Madison, Chevy, Wohlleben and Dalibard (Phys. Rev. Lett. 84, 806, 2000); this simulation is 2D mean-field and does not reproduce it. Here, with Ω > 0 positive-charge vortices appear and ⟨L_z⟩ grows; with Ω < 0 you get the mirror image; an imprinted vortex circles the trap centre in the sense of its circulation (observed in this code, not attributed to a source). When the trap is switched off, with a 2D contact interaction, ⟨r²⟩(t) = ⟨r²⟩₀ + 2E·t² if it starts from rest (E conserved): it follows from the same identity with ω = 0 and is checked numerically here (not attributed to a source). Two free Gaussian clouds (g = 0) interfere with fringes of wavenumber k = d·t/(σ⁴+t²), the exact free-Gaussian solution; the relative phase shifts them.',
            lblEq: '📐 Equations of this lab',
            eqNameGpe: '2D Gross-Pitaevskii equation',
            eqNameTrap: 'Harmonic trap and normalisation',
            eqNameEn: 'Energy per particle',
            eqNameSplit: 'Strang split-step (real time)',
            eqNameTf: 'Thomas-Fermi limit (large g)',
            eqNameBr: 'Breathing mode (frequency 2ω)',
            eqScope: 'This lab uses the equations listed above. It does NOT use the thermal equations of bose-einstein-lab (de Broglie wavelength, condensed fraction N₀/N = 1 − (T/T_c)², 2D Maxwell-Boltzmann speeds), which live in that repository.',
            lblView: 'View',
            optViewDensity: 'Density |ψ|²',
            optViewPhase: 'Phase arg ψ (brightness = density)',
            lblMarkVortices: 'Mark vortices (red +, blue −)',
            lblCharge: 'Charge of the vortex to imprint',
            btnImprint: 'Imprint vortex (click on the canvas)',
            statusImprint: 'Click on the canvas to imprint a vortex of charge {q}.',
            lblStirrer: 'Rotating stirrer (real time only)',
            lblStirAmp: 'Amplitude',
            lblStirRadius: 'Orbit radius',
            lblStirOmega: 'Angular velocity Ω',
            statVort: 'Vortices (net charge)',
            statLz: '⟨L_z⟩',
            eqNameVel: 'Velocity and quantised circulation',
            eqNameWind: 'Detection: phase winding per cell',
            eqNameStir: 'Rotating Gaussian stirrer',
            eqNameRot: 'Rotating frame (conserved quantity)',
            btnTrapOff: 'Release trap',
            btnTrapOn: 'Restore trap',
            btnTwo: 'Two condensates (released)',
            lblSep: 'Separation',
            lblPhase: 'Relative phase',
            lblProfile: 'Density profile at y = 0',
            statEdge: 'Norm at the edge',
            statusEdge: 'The cloud reaches the edge of the periodic box: images interfere and the result is no longer physical.',
            eqNameExp: 'Free expansion from rest (2D contact, trap off)',
            eqNameFringe: 'Fringes of two free Gaussian clouds (g = 0)',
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
            hintText: 'La couleur montre la densité |ψ|² (plus clair = plus dense). Essayez : imprimez un vortex et regardez-le orbiter ; activez l’agitateur avec Ω > 0 et observez la nucléation de vortex ; passez à la vue Phase pour voir le cycle complet de couleurs autour de chaque vortex. Si vous changez g une fois le nuage formé et appuyez sur « Lecture », vous le verrez respirer. Avec « Libérer le piège » le nuage s’étend librement ; « Deux condensats » relâche deux nuages et vous verrez des franges d’interférence dont le décalage dépend de la phase relative (le maillage 128 a une boîte plus grande, les franges durent donc plus longtemps).',
            sumData: '📊 Panneau de données',
            txtData: 'Unités sans dimension : ħ = m = ω = 1 (longueurs en unités de l’oscillateur, temps en 1/ω). g est l’interaction de champ moyen de l’équation, sans unités d’atomes réels. Maillage périodique de 64×64 (boîte de côté 16, g jusqu’à 200) ou de 128×128 (boîte de côté 20, g jusqu’à 1000). Pas de temps fixe Δt = 0,004 et 60 ticks par seconde, indépendants de la fréquence de l’écran. L’agitateur est une gaussienne de largeur 0,8 qui n’agit qu’en temps réel. Les vortex sont détectés par cellule avec une précision de ±0,5 cellule ; une charge ±2 dans une seule cellule est sous-estimée. Pendant l’interférence le compteur compte des points nodaux de ψ (paires vortex–antivortex), qui existent aussi dans les ondes linéaires. L’expansion libre et les franges ne valent que tant que le nuage n’atteint pas le bord de la boîte périodique (la fraction de norme au bord est affichée dans les statistiques).',
            sumTheory: '🔬 Explications',
            txtTheory: 'La fonction d’onde ψ décrit tous les atomes du condensat dans le même état (approximation de champ moyen). « État fondamental » relaxe ψ en temps imaginaire jusqu’au minimum d’énergie. « Lecture » évolue en temps réel avec la méthode split-step de Fourier. « Impulsion de respiration » comprime puis dilate le nuage : ⟨r²⟩ oscille avec la période π (fréquence 2ω), résultat exact pour une interaction de contact en 2D publié par Pitaevskii et Rosch (Phys. Rev. A 55, R853, 1997) et vérifié numériquement par les tests de ce dépôt. Un vortex est un point où ψ = 0 et où la phase tourne de 2πn autour de lui, de sorte que la circulation de v = ∇θ est quantifiée (ħ/m = 1). On le détecte en sommant les sauts de phase autour de chaque cellule. Agiter un condensat avec un faisceau laser pour former des vortex a été réalisé dans l’expérience de Madison, Chevy, Wohlleben et Dalibard (Phys. Rev. Lett. 84, 806, 2000) ; cette simulation est 2D en champ moyen et ne la reproduit pas. Ici, avec Ω > 0 apparaissent des vortex de charge positive et ⟨L_z⟩ croît ; avec Ω < 0 on obtient l’image miroir ; un vortex imprimé tourne autour du centre dans le sens de sa circulation (observé dans ce code, non attribué à une source). Quand le piège est éteint, avec une interaction de contact en 2D, ⟨r²⟩(t) = ⟨r²⟩₀ + 2E·t² si l’on part du repos (E conservée) : cela découle de la même identité avec ω = 0 et est vérifié numériquement ici (non attribué à une source). Deux nuages gaussiens libres (g = 0) interfèrent avec des franges de nombre d’onde k = d·t/(σ⁴+t²), solution exacte de la gaussienne libre ; la phase relative les décale.',
            lblEq: '📐 Équations de ce laboratoire',
            eqNameGpe: 'Équation de Gross-Pitaevskii 2D',
            eqNameTrap: 'Piège harmonique et normalisation',
            eqNameEn: 'Énergie par particule',
            eqNameSplit: 'Pas split-step de Strang (temps réel)',
            eqNameTf: 'Limite de Thomas-Fermi (g grand)',
            eqNameBr: 'Mode de respiration (fréquence 2ω)',
            eqScope: 'Ce laboratoire utilise les équations listées ci-dessus. Il n’utilise PAS les équations thermiques de bose-einstein-lab (longueur d’onde de De Broglie, fraction condensée N₀/N = 1 − (T/T_c)², vitesses de Maxwell-Boltzmann 2D), qui se trouvent dans ce dépôt.',
            lblView: 'Vue',
            optViewDensity: 'Densité |ψ|²',
            optViewPhase: 'Phase arg ψ (luminosité = densité)',
            lblMarkVortices: 'Marquer les vortex (rouge +, bleu −)',
            lblCharge: 'Charge du vortex à imprimer',
            btnImprint: 'Imprimer un vortex (clic sur le canevas)',
            statusImprint: 'Cliquez sur le canevas pour imprimer un vortex de charge {q}.',
            lblStirrer: 'Agitateur tournant (temps réel seulement)',
            lblStirAmp: 'Amplitude',
            lblStirRadius: 'Rayon de l’orbite',
            lblStirOmega: 'Vitesse angulaire Ω',
            statVort: 'Vortex (charge nette)',
            statLz: '⟨L_z⟩',
            eqNameVel: 'Vitesse et circulation quantifiée',
            eqNameWind: 'Détection : enroulement de phase par cellule',
            eqNameStir: 'Agitateur gaussien tournant',
            eqNameRot: 'Référentiel tournant (quantité conservée)',
            btnTrapOff: 'Libérer le piège',
            btnTrapOn: 'Rétablir le piège',
            btnTwo: 'Deux condensats (relâchés)',
            lblSep: 'Séparation',
            lblPhase: 'Phase relative',
            lblProfile: 'Profil de densité en y = 0',
            statEdge: 'Norme au bord',
            statusEdge: 'Le nuage atteint le bord de la boîte périodique : les images interfèrent et le résultat n’est plus physique.',
            eqNameExp: 'Expansion libre depuis le repos (contact 2D, piège éteint)',
            eqNameFringe: 'Franges de deux nuages gaussiens libres (g = 0)',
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

    /** Color de fase: matiz = arg ψ (ciclo completo en 2π), saturación 1, valor = brillo ∈ [0,1]. */
    function phaseColor(theta, brightness) {
        const v = brightness < 0 ? 0 : brightness > 1 ? 1 : brightness;
        const h = (((theta / (2 * Math.PI)) % 1) + 1) % 1 * 6;
        const k = Math.floor(h), f = h - k;
        const p = 0, q = 1 - f, r = f;   // saturación 1
        const rgb = [[1, r, p], [q, 1, p], [p, 1, r], [p, q, 1], [r, p, 1], [1, p, q]][k % 6];
        return [Math.round(rgb[0] * v * 255), Math.round(rgb[1] * v * 255), Math.round(rgb[2] * v * 255)];
    }

    /**
     * Posición en el lienzo (px, py) del punto (x, y) del plano. La muestra (i, j) está en x_i = (i - N/2)·dx
     * (y_j igual) y el lienzo la dibuja como un píxel de malla centrado medio píxel de malla más allá en x
     * (porque x_i marca el borde izquierdo de su celda) y medio píxel menos en y (por el giro vertical).
     */
    function gridToPixel(x, y, N, L, W, H) {
        return { px: (x / L + 0.5 + 0.5 / N) * W, py: (0.5 - y / L - 0.5 / N) * H };
    }

    /** Inversa de gridToPixel. */
    function pixelToGrid(px, py, N, L, W, H) {
        return { x: (px / W - 0.5 - 0.5 / N) * L, y: (0.5 - 0.5 / N - py / H) * L };
    }

    /** Configuración por tamaño de malla (caja y g máxima que la malla resuelve bien). */
    const GRIDS = {
        64: { L: 16, gMax: 200, relaxSteps: 25 },
        128: { L: 20, gMax: 1000, relaxSteps: 10 }
    };
    const DT = 0.004;           // paso temporal fijo del modelo
    const TICKS_PER_SECOND = 60;
    const KICK_ALPHA = 0.1;
    const STIR_WIDTH = 0.8;      // anchura (σ) del agitador gaussiano
    const TWO_SIGMA = 0.8;       // anchura (σ) de cada nube en «Dos condensados»
    const EDGE_WARN = 1e-3;      // fracción de norma en el borde a partir de la cual se avisa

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
        let view = 'density', showVortices = true, imprintArmed = false, vortices = [], edgeFrac = 0;
        const pcanvas = $('profileCanvas');
        const pctx = pcanvas && pcanvas.getContext ? pcanvas.getContext('2d') : null;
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
            convergedFor = null; vortices = [];
            applyStirrer();
            relax();
        }

        function relax() {
            running = false; mode = 'relaxing'; relaxInfo = null; convergedFor = null; imprintArmed = false;
            sim.setTrap(true);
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
            if (imprintArmed) el.textContent = t('statusImprint', { q: ($('chargeSelect').value > 0 ? '+' : '') + $('chargeSelect').value });
            else if (mode === 'relaxing') el.textContent = t('statusRelaxing', { rate: relaxInfo ? relaxInfo.rate.toExponential(1) : '…' });
            else if (running) el.textContent = t('statusRunning');
            else if (convergedFor !== null) el.textContent = t('statusConverged', { g: convergedFor });
            else el.textContent = t('statusIdle');
            if (edgeFrac > EDGE_WARN && !imprintArmed) el.textContent += ' ⚠ ' + t('statusEdge');
        }

        function updateButtons() {
            const b = $('btnPlay');
            if (b) b.textContent = running ? t('btnPause') : t('btnPlay');
            const bt = $('btnTrap');
            if (bt && sim) bt.textContent = sim.trapOn ? t('btnTrapOff') : t('btnTrapOn');
            updateStatus();
        }

        function updateStats() {
            const e = sim.energies();
            $('statT').textContent = fmt(sim.t, 2);
            $('statNorm').textContent = fmt(sim.norm(), 6);
            $('statE').textContent = fmt(e.energy, 4);
            $('statMu').textContent = fmt(e.mu, 4);
            $('statR2').textContent = fmt(sim.meanR2(), 4);
            vortices = sim.findVortices();
            const net = vortices.reduce((a, q) => a + q.charge, 0);
            $('statVort').textContent = vortices.length + ' (' + (net > 0 ? '+' : '') + net + ')';
            $('statLz').textContent = fmt(sim.angularMomentum(), 3);
            edgeFrac = sim.edgeFraction();
            $('statEdge').textContent = (edgeFrac * 100).toFixed(3) + ' %';
            updateStatus();
        }

        /** Aplica los controles del agitador a la simulación, conservando el ángulo actual para evitar saltos. */
        function applyStirrer() {
            if (!sim) return;
            if (!$('chkStir').checked || !(Number($('stirAmp').value) > 0)) { sim.setStirrer(null); return; }
            const amp = Number($('stirAmp').value), radius = Number($('stirRadius').value), omega = Number($('stirOmega').value);
            const c = sim.stirrerCenter();
            const angle = c && (c.x !== 0 || c.y !== 0) ? Math.atan2(c.y, c.x) : 0;
            sim.setStirrer({ amp, width: STIR_WIDTH, radius, omega, theta0: angle - omega * sim.t });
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
                if (showVortices && tickCount % 2 === 0) vortices = sim.findVortices();
                dirty = true;
            }
            if (dirty && tickCount % 6 === 0) updateStats();
        }

        function draw() {
            if (!ctx || !offCtx || !img) { dirty = false; return; }
            sim.density(density);
            const d = img.data, phase = view === 'phase';
            for (let j = 0; j < N; j++) {
                const row = N - 1 - j;   // +y hacia arriba
                for (let i = 0; i < N; i++) {
                    const idx = j * N + i;
                    const c = phase
                        ? phaseColor(Math.atan2(sim.psiIm[idx], sim.psiRe[idx]), Math.sqrt(Math.min(1, density[idx] / scaleMax)))
                        : colorFor(density[idx] / scaleMax);
                    const p = (row * N + i) * 4;
                    d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2]; d[p + 3] = 255;
                }
            }
            offCtx.putImageData(img, 0, 0);
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
            drawOverlay();
            drawProfile();
            dirty = false;
        }

        function drawProfile() {
            if (!pctx) return;
            const W = pcanvas.width, H = pcanvas.height, row = N / 2;   // fila y = 0
            pctx.fillStyle = '#000'; pctx.fillRect(0, 0, W, H);
            let m = 0;
            for (let i = 0; i < N; i++) if (density[row * N + i] > m) m = density[row * N + i];
            if (!(m > 0)) return;
            pctx.beginPath();
            for (let i = 0; i < N; i++) {
                const px = gridToPixel(sim.x[i], 0, N, sim.L, W, H).px, py = H - 6 - density[row * N + i] / m * (H - 14);
                if (i === 0) pctx.moveTo(px, py); else pctx.lineTo(px, py);
            }
            pctx.lineWidth = 1.5; pctx.strokeStyle = '#22c55e'; pctx.stroke();
        }

        function drawOverlay() {
            const W = canvas.width, H = canvas.height, TAU = 2 * Math.PI;
            if (showVortices) {
                ctx.lineWidth = 2;
                for (const v of vortices) {
                    const p = gridToPixel(v.x, v.y, N, sim.L, W, H);
                    ctx.beginPath(); ctx.arc(p.px, p.py, 7, 0, TAU);
                    ctx.strokeStyle = v.charge > 0 ? '#ef4444' : '#38bdf8';
                    ctx.stroke();
                }
            }
            const c = sim.stirrerCenter();
            if (c) {
                const p = gridToPixel(c.x, c.y, N, sim.L, W, H);
                ctx.beginPath(); ctx.arc(p.px, p.py, 2 * c.width * W / sim.L, 0, TAU);
                ctx.lineWidth = 1.5; ctx.strokeStyle = '#fbbf24';
                if (ctx.setLineDash) ctx.setLineDash([4, 4]);
                ctx.stroke();
                if (ctx.setLineDash) ctx.setLineDash([]);
            }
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
            sim.setGaussian(1.5); sim.setTrap(true); running = false; mode = 'idle'; convergedFor = null;
            refreshScale(); dirty = true; updateStats(); updateButtons();
        });
        $('viewSelect').addEventListener('change', (e) => { view = e.target.value === 'phase' ? 'phase' : 'density'; dirty = true; });
        $('chkVortices').addEventListener('change', (e) => { showVortices = e.target.checked; if (showVortices) vortices = sim.findVortices(); dirty = true; });
        $('btnImprint').addEventListener('click', () => { imprintArmed = !imprintArmed; updateStatus(); });
        $('chargeSelect').addEventListener('change', () => updateStatus());
        canvas.addEventListener('click', (e) => {
            if (!imprintArmed) return;
            const r = canvas.getBoundingClientRect();
            if (!(r.width > 0 && r.height > 0)) return;
            const q = pixelToGrid((e.clientX - r.left) / r.width * canvas.width, (e.clientY - r.top) / r.height * canvas.height, N, sim.L, canvas.width, canvas.height);
            sim.imprintVortex(q.x, q.y, Number($('chargeSelect').value) || 1, 0.5);
            imprintArmed = false;
            if (mode === 'relaxing') mode = 'idle';
            running = true; convergedFor = null; dirty = true;
            updateStats(); updateButtons();
        });
        $('btnTrap').addEventListener('click', () => {
            if (mode === 'relaxing') mode = 'idle';
            sim.setTrap(!sim.trapOn); dirty = true; updateStats(); updateButtons();
        });
        $('sepSlider').addEventListener('input', (e) => { $('sepVal').textContent = e.target.value; });
        $('phaseSlider').addEventListener('input', (e) => { $('phaseVal').textContent = e.target.value; });
        $('btnTwo').addEventListener('click', () => {
            sim.setTwoClouds({ separation: Number($('sepSlider').value), sigma: TWO_SIGMA, phase: Number($('phaseSlider').value) * Math.PI / 180 });
            sim.setTrap(false);
            mode = 'idle'; running = true; convergedFor = null; imprintArmed = false;
            refreshScale(); dirty = true; updateStats(); updateButtons();
        });
        $('chkStir').addEventListener('change', () => { applyStirrer(); dirty = true; });
        for (const [id, lab] of [['stirAmp', 'stirAmpVal'], ['stirRadius', 'stirRadiusVal'], ['stirOmega', 'stirOmegaVal']]) {
            $(id).addEventListener('input', (e) => { $(lab).textContent = e.target.value; applyStirrer(); dirty = true; });
        }

        setLang(lang);
        setupGrid(64, Number($('gSlider').value));
        $('gVal').textContent = $('gSlider').value;
        updateStats();
        win.requestAnimationFrame(frame);
        return { get sim() { return sim; }, tick, draw, setLang, setupGrid };
    }

    return { i18n, GRIDS, DT, TICKS_PER_SECOND, STIR_WIDTH, TWO_SIGMA, EDGE_WARN, colorFor, phaseColor, gridToPixel, pixelToGrid, translate, applyLang, init };
}));
