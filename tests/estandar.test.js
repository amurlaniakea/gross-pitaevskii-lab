/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
// Pruebas del estándar de repo (no de física): leen los archivos reales del proyecto.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { i18n } = require('../js/app.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function listFiles(dir, out) {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        if (e.name === '.git' || e.name === 'node_modules') continue;
        const rel = path.join(dir, e.name);
        if (e.isDirectory()) listFiles(rel, out); else out.push(rel);
    }
    return out;
}

test('i18n: ES, EN y FR tienen las mismas claves y ninguna cadena vacía', () => {
    const base = Object.keys(i18n.es).sort();
    for (const lang of ['en', 'fr']) assert.deepStrictEqual(Object.keys(i18n[lang]).sort(), base, `claves distintas en ${lang}`);
    for (const lang of Object.keys(i18n))
        for (const [k, v] of Object.entries(i18n[lang])) assert.ok(typeof v === 'string' && v.trim(), `${lang}.${k} vacía`);
});

test('index.html: cada data-i18n existe en el diccionario y hay selector ES/EN/FR', () => {
    const html = read('index.html');
    const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(keys.length > 0);
    for (const k of keys) assert.ok(k in i18n.es, `falta la clave ${k}`);
    for (const l of ['es', 'en', 'fr']) assert.match(html, new RegExp(`<option value="${l}">`));
    assert.match(html, /<span class="mago">MagoPredator<\/span> <span class="spain">SPAIN<\/span>/);
});

test('cabecera SPDX con copyright «Pedro Sordo Martínez» en cada archivo de código', () => {
    const files = listFiles('.', []).filter((f) => /\.(js|css|html|yml)$/.test(f));
    assert.ok(files.length >= 5);
    for (const f of files) {
        const head = read(f).slice(0, 400);
        assert.match(head, /SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail\.com>/, `${f}: copyright`);
        assert.match(head, /SPDX-License-Identifier: AGPL-3\.0-or-later/, `${f}: licencia`);
    }
});

test('LICENSE es la AGPL-3.0 completa y .nojekyll existe', () => {
    assert.match(read('LICENSE'), /GNU AFFERO GENERAL PUBLIC LICENSE/);
    assert.ok(fs.existsSync(path.join(ROOT, '.nojekyll')));
});

test('CITATION.cff: claves obligatorias, sin duplicados y URLs completas', () => {
    const cff = read('CITATION.cff');
    const top = [...cff.matchAll(/^([a-z-]+):/gm)].map((m) => m[1]);
    assert.strictEqual(new Set(top).size, top.length, 'claves duplicadas');
    for (const k of ['cff-version', 'message', 'authors', 'title', 'license']) assert.ok(top.includes(k), `falta ${k}`);
    assert.match(cff, /license: "AGPL-3\.0-or-later"/);
    for (const [, url] of cff.matchAll(/"(https?:\/\/[^"]+)"/g)) {
        const u = new URL(url);
        assert.ok(u.pathname.length > 1, `URL truncada al dominio: ${url}`);
    }
});

test('README: URLs con ruta, copyright con tilde, BibTeX sin {\\\'i}', () => {
    const md = read('README.md');
    assert.match(md, /© 2026 Pedro Sordo Martínez/);
    assert.doesNotMatch(md, /\{\\'i\}/);
    for (const [, url] of md.matchAll(/\]\((https?:\/\/[^)]+)\)/g)) assert.ok(new URL(url).pathname.length > 1, `URL truncada: ${url}`);
});

test('CI: tres jobs test (Node 20 y 22) → build → deploy, permisos solo en deploy', () => {
    const y = read('.github/workflows/pages.yml');
    const jobs = y.slice(y.indexOf('\njobs:'));
    assert.deepStrictEqual([...jobs.matchAll(/^  ([a-z]+):$/gm)].map((m) => m[1]), ['test', 'build', 'deploy']);
    assert.match(y, /node-version: \[20, 22\]/);
    assert.match(y, /node --test tests\/\*\.test\.js/);
    assert.match(y, /needs: test/);
    assert.match(y, /needs: build/);
    const head = y.slice(0, y.indexOf('\njobs:'));
    assert.match(head, /permissions:\n  contents: read/);
    assert.doesNotMatch(head, /pages: write|id-token/);
    const deploy = jobs.slice(jobs.indexOf('\n  deploy:'));
    assert.match(deploy, /pages: write/);
    assert.match(deploy, /id-token: write/);
    assert.match(deploy, /name: github-pages/);
    assert.doesNotMatch(jobs.slice(0, jobs.indexOf('\n  deploy:')), /pages: write|id-token/);
});

test('versión: CITATION.cff y package.json coinciden, es semver y la fecha de la release es ISO válida', () => {
    const cff = read('CITATION.cff');
    const pkg = JSON.parse(read('package.json'));
    const v = cff.match(/^version: "([^"]+)"$/m);
    assert.ok(v, 'falta version en CITATION.cff');
    assert.match(v[1], /^\d+\.\d+\.\d+$/);
    assert.strictEqual(pkg.version, v[1], 'package.json y CITATION.cff deben tener la misma versión');
    const d = cff.match(/^date-released: (\d{4}-\d{2}-\d{2})$/m);
    assert.ok(d, 'falta date-released (AAAA-MM-DD) sin comillas en CITATION.cff');
    assert.strictEqual(new Date(d[1] + 'T00:00:00Z').toISOString().slice(0, 10), d[1], 'fecha inexistente');
    assert.match(read('README.md'), new RegExp(`Versión ${v[1].replace(/\./g, '\\.')}`), 'el README debe citar la versión');
});

test('DOI: el mismo DOI de Zenodo en CITATION.cff, insignia, referencia y BibTeX, con URLs completas', () => {
    const cff = read('CITATION.cff'), md = read('README.md');
    const m = cff.match(/^doi: "(10\.5281\/zenodo\.\d+)"$/m);
    assert.ok(m, 'falta doi en CITATION.cff');
    const doi = m[1], esc = doi.replace(/[.\/]/g, '\\$&');
    assert.match(md, new RegExp('\\]\\(https://doi\\.org/' + esc + '\\)'), 'enlace del DOI en el README');
    assert.match(md, new RegExp('\\(https://zenodo\\.org/badge/DOI/' + esc + '\\.svg\\)'), 'insignia del DOI');
    assert.match(md, new RegExp('Repositorio de código abierto\\. https://doi\\.org/' + esc), 'referencia en texto');
    assert.match(md, new RegExp('doi\\s*=\\s*\\{' + esc + '\\}'), 'BibTeX: doi');
    assert.match(md, new RegExp('url\\s*=\\s*\\{https://doi\\.org/' + esc + '\\}'), 'BibTeX: url');
    assert.match(md, /author\s*=\s*\{Sordo Martínez, Pedro\}/, 'BibTeX con «Martínez» en UTF-8');
    assert.doesNotMatch(md, /añad(e|irá) tras publicar la release/, 'texto de «DOI pendiente» sin retirar');
    // solo los DOI de Zenodo (el README cita además DOI de artículos, que son otros)
    const urls = [...md.matchAll(/https:\/\/doi\.org\/10\.5281\/zenodo\.\d+/g)].map((x) => x[0]);
    assert.ok(urls.length >= 4 && urls.every((u) => u === 'https://doi.org/' + doi), 'URLs de Zenodo incoherentes: ' + urls);
});
