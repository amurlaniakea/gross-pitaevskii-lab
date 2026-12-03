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
    assert.ok(mathCount >= 7, `fórmulas MathML: ${mathCount}`);
    assert.match(html, /data-i18n="eqScope"/);
    assert.match(html, /viewport/);
});

test('index.html: carga los scripts en orden y existen todos los ids que usa app.js', () => {
    const order = ['js/fft.js', 'js/gpe.js', 'js/stepper.js', 'js/app.js'].map((s) => html.indexOf(`src="${s}"`));
    assert.ok(order.every((p) => p > 0) && order.every((p, i) => i === 0 || p > order[i - 1]), `orden de scripts: ${order}`);
    const ids = new Set([...appSrc.matchAll(/\$\('([A-Za-z0-9_]+)'\)/g)].map((m) => m[1]));
    assert.ok(ids.size >= 10);
    for (const id of ids) assert.match(html, new RegExp(`id="${id}"`), `falta id="${id}" en index.html`);
});
