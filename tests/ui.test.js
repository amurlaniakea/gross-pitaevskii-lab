/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
// Interfaz: lógica pura (paso fijo, mapa de color, textos) y estructura de index.html.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const Stepper = require('../js/stepper.js');
const App = require('../js/app.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const appSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'app.js'), 'utf8');

function totalTicks(frameHz, seconds, maxTicks) {
    const st = Stepper.createFixedStepper(60, maxTicks === undefined ? 5 : maxTicks, 250);
    let total = 0;
    for (let k = 0; k < frameHz * seconds; k++) total += st.advance(k * 1000 / frameHz);
    return total;
}

test('paso fijo: 60 ticks por segundo con cualquier frecuencia de pantalla', () => {
    for (const hz of [30, 60, 75, 120, 144, 240]) {
        const n = totalTicks(hz, 10, 5);
        assert.ok(Math.abs(n - 600) <= 3, `${hz} Hz → ${n} ticks en 10 s (se esperaban ≈ 600)`);
    }
});

test('paso fijo: una pausa larga (pestaña oculta) no provoca una ráfaga de ticks', () => {
    const st = Stepper.createFixedStepper(60, 5, 250);
    st.advance(0);
    assert.ok(st.advance(60000) <= 5, 'ráfaga tras una pausa de 60 s');
    assert.strictEqual(st.advance(60000 + 1), 0, 'el acumulador debe quedar vacío');
});

test('paso fijo: si el equipo va lento se descartan ticks en vez de acumular deuda', () => {
    const st = Stepper.createFixedStepper(60, 3, 1000);
    st.advance(0);
    assert.strictEqual(st.advance(500), 3);   // 30 ticks de retraso → solo 3
    assert.strictEqual(st.advance(516.7), 1); // y vuelve a ritmo normal
});

test('mapa de color: extremos, saturación y brillo creciente', () => {
    assert.deepStrictEqual(App.colorFor(0), [2, 6, 23]);
    assert.deepStrictEqual(App.colorFor(1), [255, 255, 255]);
    assert.deepStrictEqual(App.colorFor(-5), App.colorFor(0));
    assert.deepStrictEqual(App.colorFor(9), App.colorFor(1));
    let prev = -1;
    for (let k = 0; k <= 100; k++) {
        const [r, g, b] = App.colorFor(k / 100);
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        assert.ok(lum >= prev - 1e-9, `luminosidad no monótona en t=${k / 100}`);
        prev = lum;
    }
});

test('mapa de fase: ciclo completo de colores, periodicidad 2π y brillo 0 = negro', () => {
    assert.deepStrictEqual(App.phaseColor(0, 1), [255, 0, 0]);
    assert.deepStrictEqual(App.phaseColor(2 * Math.PI / 3, 1), [0, 255, 0]);
    assert.deepStrictEqual(App.phaseColor(4 * Math.PI / 3, 1), [0, 0, 255]);
    for (const th of [-3, -0.4, 0.9, 2.5]) {
        assert.deepStrictEqual(App.phaseColor(th, 0.7), App.phaseColor(th + 2 * Math.PI, 0.7), `θ=${th}`);
        assert.deepStrictEqual(App.phaseColor(th, 0), [0, 0, 0]);
    }
    // continuidad: fases próximas dan colores próximos (sin saltos en el ciclo)
    for (let k = 0; k < 360; k++) {
        const a = App.phaseColor(k * Math.PI / 180, 1), b = App.phaseColor((k + 1) * Math.PI / 180, 1);
        assert.ok(Math.max(...a.map((v, i) => Math.abs(v - b[i]))) <= 6, `salto de color en ${k}°`);
    }
});

test('lienzo ↔ plano: gridToPixel y pixelToGrid son inversas y coinciden con el centro del píxel que se dibuja', () => {
    const W = 512, H = 512;
    for (const [N, L] of [[64, 16], [128, 20]]) {
        const dx = L / N;
        for (const [i, j] of [[0, 0], [5, 40], [N / 2, N / 2], [N - 1, N - 1]]) {
            const x = (i - N / 2) * dx, y = (j - N / 2) * dx;
            const p = App.gridToPixel(x, y, N, L, W, H);
            // la muestra (i, j) se dibuja en la fila N-1-j (el eje y va hacia arriba)
            assert.ok(Math.abs(p.px - (i + 0.5) / N * W) < 1e-9, `px (N=${N}, i=${i})`);
            assert.ok(Math.abs(p.py - (N - 1 - j + 0.5) / N * H) < 1e-9, `py (N=${N}, j=${j})`);
            const q = App.pixelToGrid(p.px, p.py, N, L, W, H);
            assert.ok(Math.abs(q.x - x) < 1e-9 && Math.abs(q.y - y) < 1e-9, 'ida y vuelta');
        }
    }
});

test('configuración de mallas: la caja es mayor que el radio de Thomas-Fermi para g máxima', () => {
    const GPE = require('../js/gpe.js');
    for (const [n, cfg] of Object.entries(App.GRIDS)) {
        assert.ok(Number.isInteger(Math.log2(Number(n))), `${n} no es potencia de 2`);
        const R = GPE.thomasFermi(cfg.gMax).radius;
        assert.ok(cfg.L / 2 > 1.25 * R, `malla ${n}: L/2 = ${cfg.L / 2} no deja margen sobre R_TF = ${R}`);
    }
});

test('translate: sustituye variables y recurre al español si falta una clave', () => {
    assert.match(App.translate('en', 'statusConverged', { g: 7 }), /g = 7/);
    assert.match(App.translate('fr', 'statusRelaxing', { rate: '1e-3' }), /1e-3/);
    assert.strictEqual(App.translate('es', 'claveInexistente'), 'claveInexistente');
});

test('app.js: toda clave usada con t(...) existe en ES, EN y FR', () => {
    const used = new Set([...appSrc.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)].map((m) => m[1]));
    assert.ok(used.size >= 5);
    for (const lang of ['es', 'en', 'fr']) for (const k of used) assert.ok(k in App.i18n[lang], `${lang}: falta ${k}`);
});

test('i18n: ninguna clave del diccionario queda sin usar', () => {
    const inHtml = new Set([...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]));
    const inJs = new Set([...appSrc.matchAll(/\bt\('([A-Za-z0-9_]+)'/g)].map((m) => m[1]));
    for (const k of Object.keys(App.i18n.es)) {
        if (k === 'docTitle') continue;   // se usa como document.title
        assert.ok(inHtml.has(k) || inJs.has(k), `clave sin usar: ${k}`);
    }
});

test('index.html: panel plegable, plegables cerrados, ecuaciones en MathML y aviso de alcance', () => {
    assert.match(html, /id="toggleSidebar"/);
    assert.match(html, /<aside class="sidebar" id="sidebar">/);
    const details = [...html.matchAll(/<details\b[^>]*>/g)].map((m) => m[0]);
    assert.ok(details.length >= 3);
    for (const d of details) assert.doesNotMatch(d, /\bopen\b/, `plegable abierto por defecto: ${d}`);
    assert.match(html, /<details id="panelEq">/);
    const mathCount = (html.match(/<math /g) || []).length;
    assert.ok(mathCount >= 11, `fórmulas MathML: ${mathCount}`);
    assert.match(html, /data-i18n="eqScope"/);
    assert.match(html, /viewport/);
});

test('index.html: controles de F3 (vista, vórtices, imprimir, agitador) con ids únicos', () => {
    for (const id of ['viewSelect', 'chkVortices', 'chargeSelect', 'btnImprint', 'chkStir', 'stirAmp', 'stirRadius', 'stirOmega', 'statVort', 'statLz']) {
        assert.strictEqual((html.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, `id="${id}"`);
    }
    const all = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    assert.strictEqual(new Set(all).size, all.length, 'ids duplicados en index.html');
    assert.match(html, /<option value="phase" data-i18n="optViewPhase">/);
});

test('index.html: carga los scripts en orden y existen todos los ids que usa app.js', () => {
    const order = ['js/fft.js', 'js/gpe.js', 'js/stepper.js', 'js/app.js'].map((s) => html.indexOf(`src="${s}"`));
    assert.ok(order.every((p) => p > 0) && order.every((p, i) => i === 0 || p > order[i - 1]), `orden de scripts: ${order}`);
    const ids = new Set([...appSrc.matchAll(/\$\('([A-Za-z0-9_]+)'\)/g)].map((m) => m[1]));
    assert.ok(ids.size >= 10);
    for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `falta id="${id}" en index.html`);
});
