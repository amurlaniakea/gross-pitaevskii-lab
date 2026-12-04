# gross-pitaevskii-lab

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24829789.svg)](https://doi.org/10.5281/zenodo.24829789)

> «Tecnósfera al servicio de la Biósfera.» — «La Paz Es El Camino.»

Simulador dinámico de la **ecuación de Gross-Pitaevskii (GPE) en 2D**, en unidades adimensionales, con integración split-step por FFT y **cero dependencias**. Es el repositorio gemelo de [bose-einstein-lab](https://github.com/amurlaniakea/bose-einstein-lab), que se queda como visualización didáctica y no incluye la GPE.

> **Estado: versión 0.1.0 (Fases 1 a 4 completas).** Núcleo numérico verificado, interfaz interactiva, vórtices cuantizados con agitador y expansión libre con interferencia de dos condensados, en ES/EN/FR. Archivado en Zenodo con DOI [10.5281/zenodo.24829789](https://doi.org/10.5281/zenodo.24829789).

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
- **API** (`js/gpe.js`): `createSimulation({N, L, g})`, `setGaussian`, `setG`, `groundState`, `relaxChunk`, `step`, `energies`, `meanR2`, `density`, `applyBreathingKick`, `thomasFermi(g)` y, desde la Fase 3, `imprintVortex`, `findVortices`, `windingRect`, `velocity`, `angularMomentum`, `setStirrer`, `stirrerCenter` y, desde la Fase 4, `setTrap`, `setTwoClouds` y `edgeFraction`.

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
- **Reiniciar**, selector de idioma (ES/EN/FR) y estadísticas en vivo (tiempo, norma, $E$, $\mu$, $\langle r^2 \rangle$, número de vórtices con su carga neta y $\langle L_z \rangle$).
- **Liberar trampa** (expansión libre), **dos condensados** (separación y fase relativa) y perfil de densidad en $y = 0$, con aviso cuando la nube llega al borde de la caja.
- **Vista** de densidad o de fase, marcado de vórtices (rojo $+$, azul $-$), **imprimir vórtice** de carga $\pm 1$ con un clic en el lienzo y **agitador giratorio** (amplitud, radio de la órbita y $\Omega$).

La animación usa **paso fijo**: $\Delta t = 0.004$ y 60 ticks por segundo, independientes de la frecuencia de la pantalla (un planificador con acumulador, en `js/stepper.js`, comprobado con 30, 60, 75, 120, 144 y 240 Hz). Las ecuaciones van en MathML dentro de un plegable, con un aviso de cuáles usa este laboratorio y cuáles viven en bose-einstein-lab.

**Qué está probado y qué no.** La lógica de la interfaz (paso fijo, mapas de color y de fase, conversión lienzo-plano, textos, estructura del HTML) tiene pruebas automáticas, y el arranque, los idiomas, el cambio de malla, imprimir vórtices, la vista de fase y el agitador se ejercitaron en un DOM simulado (jsdom). El renderizado lo ha revisado el autor a mano en un navegador; no hay pruebas automáticas de renderizado ni del diseño móvil.

## 🌀 Vórtices (Fase 3)

Con $\hbar/m = 1$ la velocidad es $v = \nabla\theta$ (con $\psi = \sqrt{\rho}\,e^{i\theta}$) y, como $\psi$ es univaluada, la circulación está cuantizada:

$$
\oint \mathbf{v}\cdot d\mathbf{l} = 2\pi n, \qquad n \in \mathbb{Z}
$$

- **Detección** por enrollamiento de fase: en cada celda de la malla se suman las cuatro diferencias de fase envueltas a $(-\pi, \pi]$ y el resultado dividido por $2\pi$ es la carga $n$ de la celda. `windingRect` hace lo mismo sobre un rectángulo grande y da la suma de las cargas encerradas. **Límite:** dentro de una sola celda la fase envuelta solo distingue con fiabilidad $\lvert n \rvert \le 1$; una carga $\pm 2$ concentrada en una celda se subestima (hay una prueba que lo documenta), y la posición tiene una precisión de $\pm 0.5$ celdas.
- **Impresión** de un vórtice de carga entera en un punto: `imprintVortex(x0, y0, carga)`. En la interfaz, botón «Imprimir vórtice» y clic en el lienzo.
- **Agitador**: obstáculo gaussiano $V_{stir} = A\,e^{-\lvert \mathbf{r} - \mathbf{r}_c(t) \rvert^2 / (2w^2)}$ que orbita a radio $R$ y velocidad angular $\Omega$. Se evalúa en el punto medio de cada paso. Solo actúa en tiempo real.
- **Momento angular** $\langle L_z \rangle$ y campo de velocidad por derivadas espectrales (`angularMomentum`, `velocity`).
- **Vista de fase** en la interfaz: matiz $= \arg\psi$, brillo $=$ densidad; los vórtices son los puntos donde se recorre el ciclo completo de colores.

### Qué se comprueba

| Prueba | Referencia | Resultado medido |
|---|---|---|
| Estados $\psi = (x+iy)^n e^{-r^2/2}$ | autoestados del oscilador 2D: $L_z = n$, $E = 1 + \lvert n \rvert$ | error < 1e-9 |
| Circulación | $r\,v_\theta = n$ a cualquier radio | error < 1e-4 |
| Enrollamiento | suma de cargas encerradas (par $++ \to 2$, par $+- \to 0$) | exacto |
| Vórtice estacionario, $g = 50$ (tiempo imaginario con $L_z = 1$) | $L_z = 1$, $v_\theta = 1/r$, virial | $L_z = 1.000000$, virial ~ 4e-6 |
| Vórtice impreso fuera del centro, carga $\pm 1$ | persiste, conserva su carga, sentido de giro | 1 vórtice durante todo el intervalo medido |
| Agitador giratorio | en el sistema rotante se conserva $J = E - \Omega \langle L_z \rangle$ | deriva ~ 2e-6 con $E$ variando un 14 % |
| Agitar con $\Omega > 0$ y $\Omega < 0$ | imagen especular exacta; sin agitar no hay vórtices | $L_z$ opuestos a 1e-8 |

La conservación de $J$ es la prueba más exigente del integrador con potencial dependiente del tiempo: $E$ y $L_z$ cambian, pero la combinación $E - \Omega L_z$ no, y exige evaluar el agitador en el punto medio del paso (evaluarlo al inicio hace fallar la prueba). Se comprobó además que las pruebas de vórtices fallan si se rompe la fórmula (10 mutaciones: enrollamiento sin envolver la fase, signos de $L_z$, de la velocidad, de la derivada y de la fase impresa, agitador al inicio del paso, energía del agitador, sentido de giro, núcleo sin vaciar y umbral de densidad).

**Qué NO se afirma.** No se da un umbral crítico de nucleación: con un obstáculo de amplitud comparable a $\mu$ el agitado no es limpio (aparecen y desaparecen pares de forma transitoria) y la prueba solo exige lo robusto (con $\Omega = \pm 0.8$ aparecen al menos 4 vórtices de carga unitaria, la carga neta y $L_z$ tienen el signo de $\Omega$ y la imagen especular es exacta). Que un vórtice impreso gire en el sentido de su circulación es una **observación de este código**, no se atribuye a una fuente. Esta simulación es 2D de campo medio y no reproduce el experimento de agitado de Madison et al. (referencias), que es 3D.

## 🌊 Expansión libre e interferencia (Fase 4)

La **trampa se puede apagar** (`setTrap`) y la nube se expande libremente. Con interacción de contacto en 2D y partiendo del reposo se cumple

$$
\langle r^2 \rangle (t) = \langle r^2 \rangle_0 + 2E\,t^2
$$

con $E = T + E_{int}$ conservada. Se deduce de la misma identidad de Pitaevskii y Rosch con $\omega = 0$; **no se atribuye a una fuente**, se comprueba numéricamente aquí.

Con **dos condensados** (`setTwoClouds`) se preparan dos nubes gaussianas $\propto e^{-r^2/(2\sigma^2)}$ separadas una distancia $d$ y con fase relativa $\varphi$. Para $g = 0$ la solución libre es exacta y las franjas de la densidad tienen número de onda

$$
k = \frac{d\,t}{\sigma^4 + t^2}, \qquad \rho \propto 1 + \cos(kx + \varphi)
$$

Además:

- **Fracción de borde** (`edgeFraction`): la caja es periódica; cuando la nube llega al borde, sus imágenes interfieren y el resultado deja de ser físico. La interfaz avisa con ⚠ cuando la fracción de norma en el marco exterior supera 0.1 %.
- **Perfil de densidad** en $y = 0$ bajo el lienzo, para ver las franjas.

### Qué se comprueba

| Prueba | Referencia | Resultado medido |
|---|---|---|
| Ley de expansión, $g = 0$ y $g = 50$ | $\langle r^2 \rangle_0 + 2E t^2$ | error relativo < 1e-5 con la nube lejos del borde |
| Gaussiana libre, $g = 0$ | $\langle r^2 \rangle = \sigma^2 + t^2/\sigma^2$ | error < 1e-6 |
| Conservación en la expansión | $E$ y norma | deriva de $E$ ~ 1e-6, norma a 1e-12 |
| Dos nubes frente a la solución exacta (gaussianas libres) | densidad punto a punto | $t = 1$: error ~ 7e-10 del máximo; $t = 2$: ~ 1e-4 en la región central |
| Franjas | periodo $2\pi/k$ | error del periodo ~ 0.15 % |
| Fase relativa | máximo central en $-\varphi/k$; $\varphi = \pi$ da $\rho(0) = 0$ | desplazamiento a ~ 0.02; $\rho(0) \sim 10^{-29}$ |
| Aviso de borde | con $g = 200$ y $t = 2$ la ley deja de cumplirse | 18 % de norma en el borde y error 1.6 % |

La referencia exacta (gaussiana libre $f(u,t) = e^{-u^2/(2(\sigma^2 + it))}/\sqrt{1 + it/\sigma^2}$) está escrita en el propio test, independiente del código del proyecto. Se comprobó que las pruebas fallan si se rompe la física (6 mutaciones: trampa siempre encendida en tiempo real, energía potencial que ignora la trampa, signo de la fase relativa, separación duplicada y dos formas de `edgeFraction`; una de ellas sobrevivió al principio y se cerró con una prueba de una nube pegada al borde en $y$).

**Límites honestos.** La caja periódica limita el tiempo útil: con la malla de 64×64 (lado 16) las nubes llegan al borde en $t \approx 2$ a $3$; la malla de 128×128 (lado 20) da más margen. Las franjas solo tienen fórmula cerrada para $g = 0$; con $g > 0$ la interferencia se ve en la interfaz pero **no hay referencia analítica ni prueba cuantitativa**. Durante la interferencia el contador de vórtices cuenta puntos nodales de $\psi$ (pares vórtice-antivórtice), que existen también en ondas lineales.

## 🗺️ Hoja de ruta

1. **F1** núcleo (FFT, split-step, tiempo imaginario), pruebas y estándar de repo *(hecha)*.
2. **F2** interfaz (canvas, panel de control, ecuaciones, ES/EN/FR) *(hecha)*.
3. **F3** vórtices cuantizados *(hecha)*.
4. **F4** expansión libre e interferencia de dos condensados *(hecha)*.
5. **F5** release v0.1.0, DOI y enlace desde bose-einstein-lab *(hecha)*.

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
- K. W. Madison, F. Chevy, W. Wohlleben y J. Dalibard, «Vortex formation in a stirred Bose-Einstein condensate», *Phys. Rev. Lett.* **84**, 806 (2000). https://doi.org/10.1103/PhysRevLett.84.806 — arXiv:cond-mat/9912015. Verificado: agitando con un láser enfocado un condensado de ⁸⁷Rb se forma un vórtice por encima de una frecuencia crítica, y la circulación está cuantizada en $nh/m$.

## ✏️ Cómo Citar

Si utilizas este software o material didáctico, cítalo con el archivo `CITATION.cff` incluido o con esta referencia (versión 0.1.0, archivada en Zenodo):

```text
Sordo Martínez, P. (2026). gross-pitaevskii-lab (Versión 0.1.0). Repositorio de código abierto. https://doi.org/10.5281/zenodo.24829789
```

BibTeX:

```bibtex
@software{sordo_martinez_gross_pitaevskii_lab_2026,
  author  = {Sordo Martínez, Pedro},
  title   = {gross-pitaevskii-lab},
  version = {0.1.0},
  year    = {2026},
  doi     = {10.5281/zenodo.24829789},
  url     = {https://doi.org/10.5281/zenodo.24829789}
}
```

El DOI de arriba corresponde a la versión 0.1.0; el registro de Zenodo la enlaza con su release de GitHub.

## 📄 Licencia

**GNU Affero General Public License v3.0 o posterior** (`AGPL-3.0-or-later`). Consulta [LICENSE](LICENSE).

## 📧 Contacto

- **Autor**: Pedro Sordo Martínez
- **e-mail**: amurlaniakea@gmail.com

---

© 2026 Pedro Sordo Martínez
