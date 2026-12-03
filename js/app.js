/*
SPDX-FileCopyrightText: 2026 Pedro Sordo Martínez <amurlaniakea@gmail.com>
SPDX-License-Identifier: AGPL-3.0-or-later
*/
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.GPEApp = api;
    if (typeof document !== 'undefined') api.init(document);
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    const i18n = {
        es: {
            docTitle: 'Laboratorio de Gross-Pitaevskii 2D',
            mainTitle: 'Laboratorio de Gross-Pitaevskii 2D',
            statusTitle: 'Estado del proyecto: Fase 1',
            statusText: 'El núcleo numérico ya existe (FFT propia, integrador split-step y estado fundamental por tiempo imaginario) y se verifica con pruebas de física ejecutables con node --test. La interfaz interactiva llegará en la Fase 2.',
            scopeTitle: 'Alcance',
            scopeText: 'Este laboratorio resolverá la ecuación de Gross-Pitaevskii en 2D en unidades adimensionales (ħ = m = ω = 1). Es el repositorio gemelo de bose-einstein-lab, que se queda como visualización didáctica.',
            siblingLink: 'Ver bose-einstein-lab'
        },
        en: {
            docTitle: '2D Gross-Pitaevskii Lab',
            mainTitle: '2D Gross-Pitaevskii Lab',
            statusTitle: 'Project status: Phase 1',
            statusText: 'The numerical core already exists (own FFT, split-step integrator and ground state by imaginary-time propagation) and is checked by physics tests runnable with node --test. The interactive interface will arrive in Phase 2.',
            scopeTitle: 'Scope',
            scopeText: 'This lab will solve the 2D Gross-Pitaevskii equation in dimensionless units (ħ = m = ω = 1). It is the twin repository of bose-einstein-lab, which stays as a didactic visualisation.',
            siblingLink: 'See bose-einstein-lab'
        },
        fr: {
            docTitle: 'Laboratoire de Gross-Pitaevskii 2D',
            mainTitle: 'Laboratoire de Gross-Pitaevskii 2D',
            statusTitle: 'État du projet : Phase 1',
            statusText: 'Le noyau numérique existe déjà (FFT propre, intégrateur split-step et état fondamental par propagation en temps imaginaire) et il est vérifié par des tests de physique exécutables avec node --test. L’interface interactive arrivera en Phase 2.',
            scopeTitle: 'Portée',
            scopeText: 'Ce laboratoire résoudra l’équation de Gross-Pitaevskii 2D en unités sans dimension (ħ = m = ω = 1). C’est le dépôt jumeau de bose-einstein-lab, qui reste une visualisation didactique.',
            siblingLink: 'Voir bose-einstein-lab'
        }
    };

    function applyLang(doc, lang) {
        const strings = i18n[lang] || i18n.es;
        doc.documentElement.lang = lang in i18n ? lang : 'es';
        doc.title = strings.docTitle;
        doc.querySelectorAll('[data-i18n]').forEach(function (el) {
            const key = el.getAttribute('data-i18n');
            if (strings[key] !== undefined) el.textContent = strings[key];
        });
    }

    function init(doc) {
        const select = doc.getElementById('langSelect');
        const nav = (typeof navigator !== 'undefined' && navigator.language || 'es').slice(0, 2);
        let lang = nav in i18n ? nav : 'es';
        if (select) {
            select.value = lang;
            select.addEventListener('change', function (e) { applyLang(doc, e.target.value); });
        }
        applyLang(doc, lang);
    }

    return { i18n, applyLang, init };
}));
