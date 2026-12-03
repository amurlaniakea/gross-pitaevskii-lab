# gross-pitaevskii-lab

> «Tecnósfera al servicio de la Biósfera.» — «La Paz Es El Camino.»

Simulador dinámico de la **ecuación de Gross-Pitaevskii (GPE) en 2D**, en unidades adimensionales, con integración split-step por FFT y **cero dependencias**. Es el repositorio gemelo de [bose-einstein-lab](https://github.com/amurlaniakea/bose-einstein-lab), que se queda como visualización didáctica y no incluye la GPE.

> **Estado: Fase 1 en curso.** Todavía no hay interfaz interactiva; la página publicada es solo un marcador de estado.

## 🚀 Demostración

👉 [https://amurlaniakea.github.io/gross-pitaevskii-lab/](https://amurlaniakea.github.io/gross-pitaevskii-lab/)

## 📐 Ecuación

En unidades adimensionales ($\hbar = m = \omega = 1$), con trampa armónica y norma unidad:

$$
i\,\frac{\partial \psi}{\partial t} = \left[ -\frac{1}{2}\nabla^2 + V(x,y) + g\,|\psi|^2 \right]\psi, \qquad V = \frac{1}{2}\left(x^2 + y^2\right), \qquad \int |\psi|^2 \, dA = 1
$$

## 🗺️ Hoja de ruta

1. **F1** núcleo (FFT, split-step, tiempo imaginario), pruebas y estándar de repo.
2. **F2** interfaz (canvas, panel de control, ecuaciones, ES/EN/FR).
3. **F3** vórtices cuantizados.
4. **F4** expansión libre e interferencia de dos condensados.
5. **F5** release v0.1.0, DOI y enlace desde bose-einstein-lab.

## 📦 Ejecutarlo en local

**Opción A: descargar un ZIP (sin Git).** En la página del repositorio, pulsa *Code → Download ZIP*, descomprime y abre `index.html` en el navegador.

**Opción B: clonar con Git.**

```bash
git clone https://github.com/amurlaniakea/gross-pitaevskii-lab.git
cd gross-pitaevskii-lab
```

Sírvelo en local (Python 3):

```bash
python3 -m http.server 8000
# abre http://localhost:8000
```

**Pruebas** (requieren Node.js 20 o superior):

```bash
node --test tests/*.test.js
```

## ✏️ Cómo Citar

Aún no hay release ni DOI. Mientras tanto, usa el archivo `CITATION.cff`.

## 📄 Licencia

**GNU Affero General Public License v3.0 o posterior** (`AGPL-3.0-or-later`). Consulta [LICENSE](LICENSE).

## 📧 Contacto

- **Autor**: Pedro Sordo Martínez
- **e-mail**: amurlaniakea@gmail.com

---

© 2026 Pedro Sordo Martínez
