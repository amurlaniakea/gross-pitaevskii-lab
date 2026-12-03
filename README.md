# gross-pitaevskii-lab

> «Tecnósfera al servicio de la Biósfera.» — «La Paz Es El Camino.»

Simulador dinámico de la **ecuación de Gross-Pitaevskii (GPE) en 2D**, en unidades adimensionales, con integración split-step por FFT y **cero dependencias**. Es el repositorio gemelo de [bose-einstein-lab](https://github.com/amurlaniakea/bose-einstein-lab), que se queda como visualización didáctica y no incluye la GPE.

> **Estado: Fase 2 (interfaz).** Núcleo numérico verificado (F1) e interfaz interactiva en ES/EN/FR. Todavía no hay vórtices (F3), expansión libre (F4) ni release (F5).

## 🚀 Demostración

👉 [https://amurlaniakea.github.io/gross-pitaevskii-lab/](https://amurlaniakea.github.io/gross-pitaevskii-lab/)

## 📐 Ecuación

En unidades adimensionales ($\hbar = m = \omega = 1$), con trampa armónica y norma unidad:

$$
i\,\frac{\partial \psi}{\partial t} = \left[ -\frac{1}{2}\nabla^2 + V(x,y) + g\,|\psi|^2 \right]\psi, \qquad V = \frac{1}{2}\left(x^2 + y^2\right), \qquad \int |\psi|^2 \, dA = 1
$$

## 🧮 Método (Fase 1)

- **Split-step Fourier de Strang**: medio paso de potencial en el espacio real, paso cinético completo en el espacio $k$ y medio paso de potencial. En tiempo real es unitario (conserva la norma hasta el error de redondeo), porque la parte local solo cambia la fase.
- **FFT radix-2 propia** (`js/fft.js`), 1D y 2D, sin dependencias. Malla $N \times N$ con $N$ potencia de 2 (p. ej. 64 o 128), contorno periódico y caja de lado $L$ mayor que el radio de Thomas-Fermi.
- **Tiempo imaginario** con renormalización para el estado fundamental. El paso se desplaza por el potencial químico $\mu$ dentro del paso y se resuelve de forma exacta el flujo local no lineal; con una normalización ingenua al final del paso el esquema dejaba un sesgo de primer orden en $d\tau$ sobre $\psi$ (se detectó con el virial y está cubierto por una prueba). El criterio de parada mide el cambio de $\psi$, no el de $\mu$, porque $\mu$ es estacionario en el estado fundamental y engaña.
- **API** (`js/gpe.js`): `createSimulation({N, L, g})`, `setGaussian`, `setG`, `groundState`, `relaxChunk`, `step`, `energies`, `meanR2`, `density`, `applyBreathingKick` y `thomasFermi(g)`.

## ✅ Qué se comprueba (y cómo)

Las pruebas de `tests/` ejecutan el código del proyecto y comparan con referencias analíticas independientes. Se comprobó, además, que fallan si se rompe la fórmula (signo de la fase cinética, interacción en tiempo real, factor de la energía cinética, fórmula de Thomas-Fermi, desplazamiento de $\mu$, signo de la FFT inversa, potencial de la trampa y el paso $dk$).

| Prueba | Referencia | Resultado medido |
|---|---|---|
| FFT | DFT directa, modo puro, separabilidad 2D, ida y vuelta, Parseval | error < 1e-11 |
| Energías de una gaussiana de ancho $\sigma$ | $T = 1/(2\sigma^2)$, $V = \sigma^2/2$, $E_{int} = g/(4\pi\sigma^2)$ | error < 1e-9 |
| $g = 0$, estado fundamental | $\psi = \pi^{-1/2} e^{-r^2/2}$, $E = 1$ | $\lvert E - 1 \rvert \sim 10^{-13}$, desviación máxima de $\psi$ ~ 1e-7 |
| $g > 0$, virial | $T + E_{int} = V$ y $\langle r^2 \rangle = E$ | residuo relativo ~ 4e-7, cae ×4 al partir $d\tau$ |
| Thomas-Fermi, $g = 1000$ | $\mu = \sqrt{g/\pi}$, $\langle r^2 \rangle = R^2/3$, $E = 2\mu/3$ | $\mu$ a 0.27 %, $\langle r^2 \rangle$ y $E$ a 0.65 %; el error baja al crecer $g$ |
| Norma en tiempo real | conservación | deriva ~ 4e-14 (tolerancia 1e-10) |
| Energía en tiempo real, $g > 0$ | conservación | deriva relativa ~ 3e-7 y ×4 menos al partir $dt$ |
| Modo de respiración, $g = 0$ y $g = 20$ | periodo $\pi$ (frecuencia $2\omega$) | error relativo del periodo ~ 1e-6 |

**Modo de respiración.** Tras una patada $\psi \to \psi\, e^{i\alpha r^2}$ se mide $\langle r^2 \rangle(t)$. Para una GPE 2D con interacción de contacto en trampa armónica oscila exactamente a $2\omega$ alrededor de $E$:

$$
\frac{d^2 \langle r^2 \rangle}{dt^2} = -4\,\langle r^2 \rangle + 4E
$$

Esta relación y la frecuencia universal $2\omega_0$ están en Pitaevskii y Rosch (referencias); la prueba comprueba, además, que el nivel de equilibrio es $E$.

**Límites honestos.** El modelo es de campo medio. Una interacción de contacto $\delta$ en 2D no está bien definida cuánticamente (divergencias logarítmicas, lo señalan Pitaevskii y Rosch); aquí $g$ es solo un parámetro adimensional de la GPE. Las pruebas de Thomas-Fermi son límites asintóticos: a $g = 1000$ quedan desviaciones del orden de décimas de porcentaje y el test las acota explícitamente. No se ha verificado nada con unidades físicas de átomos reales. Las fórmulas de Thomas-Fermi y del virial las deriva este repositorio y las contrasta numéricamente; no se atribuyen a una fuente primaria.

## 🖥️ Interfaz (Fase 2)

La página muestra la densidad $|\psi|^2$ en un canvas y tiene un panel izquierdo plegable (botón ☰; los plegables empiezan cerrados) con:

- **Interacción $g$** (0 a 200 en la malla de 64×64; 0 a 1000 en la de 128×128) y **velocidad** (pasos por tick).
- **Estado fundamental**: relaja $\psi$ en tiempo imaginario, por tandas, sin bloquear el navegador.
- **Reproducir / Pausar**: evolución en tiempo real. Si cambias $g$ con la nube formada y pulsas «Reproducir», haces un cambio brusco de la interacción y la nube respira.
- **Patada de respiración**: multiplica $\psi$ por $e^{i\alpha r^2}$ y deja que oscile.
- **Reiniciar**, selector de idioma (ES/EN/FR) y estadísticas en vivo (tiempo, norma, $E$, $\mu$, $\langle r^2 \rangle$).

La animación usa **paso fijo**: $\Delta t = 0.004$ y 60 ticks por segundo, independientes de la frecuencia de la pantalla (un planificador con acumulador, en `js/stepper.js`, comprobado con 30, 60, 75, 120, 144 y 240 Hz). Las ecuaciones van en MathML dentro de un plegable, con un aviso de cuáles usa este laboratorio y cuáles viven en bose-einstein-lab.

**Qué está probado y qué no.** La lógica de la interfaz (paso fijo, mapa de color, textos, estructura del HTML) tiene pruebas automáticas, y el arranque, el cambio de idioma, el cambio de malla y los botones se ejercitaron en un DOM simulado (jsdom). No se ha probado el renderizado en un navegador real, ni el diseño a 390 px.

## 🗺️ Hoja de ruta

1. **F1** núcleo (FFT, split-step, tiempo imaginario), pruebas y estándar de repo *(hecha)*.
2. **F2** interfaz (canvas, panel de control, ecuaciones, ES/EN/FR) *(hecha, pendiente de revisión visual)*.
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

## 📚 Referencias

- L. P. Pitaevskii y A. Rosch, «Breathing modes and hidden symmetry of trapped atoms in two dimensions», *Phys. Rev. A* **55**, R853 (1997). https://doi.org/10.1103/PhysRevA.55.R853 — arXiv:cond-mat/9608135. (Nota: la ficha de arXiv da la página como «R 835»; el DOI de APS apunta a R853.)

## ✏️ Cómo Citar

Aún no hay release ni DOI. Mientras tanto, usa el archivo `CITATION.cff`.

## 📄 Licencia

**GNU Affero General Public License v3.0 o posterior** (`AGPL-3.0-or-later`). Consulta [LICENSE](LICENSE).

## 📧 Contacto

- **Autor**: Pedro Sordo Martínez
- **e-mail**: amurlaniakea@gmail.com

---

© 2026 Pedro Sordo Martínez
