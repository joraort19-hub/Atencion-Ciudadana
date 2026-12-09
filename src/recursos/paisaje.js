// CREADO POR JOSE RAUL ORTEGA VALLE, TODA AUTORIA DESDE CERO PERTENECE A SU PERSONA
/* Atención Ciudadana — fondo decorativo con sol,
   mar y el acantilado de La Quebrada de Acapulco, sobre la textura de patrón del manual
   de identidad gráfica (el emblema de Acapulco lo pone css/identidad.css).

   El fondo es solo decoración y está hecho para no estorbar:
   - vive detrás de todo, no recibe clics ni foco y los lectores de pantalla lo ignoran;
   - si la persona pidió «reducir movimiento» en su equipo, se queda quieto;
   - se detiene cuando la pestaña no está a la vista;
   - si algo falla aquí, el resto del sistema sigue igual;

   Lo que hace:
   - el sol va de un lado al otro de la bahía según la hora (sale del mar a las 6 por la
     izquierda y se mete a las 20 por la derecha), siempre pegado al horizonte para que
     nunca quede detrás del texto; si una tarjeta le estorba, se hace a un lado;
   - a la derecha, La Quebrada: baja desde la esquina superior derecha hasta casi el centro,
     con la grieta de mar, el mirador en lo alto y, de vez en cuando, un clavadista que se
     lanza al agua; por la tarde el sol se pone junto a las rocas;
   - dos lanchas de pescadores: uno con caña y otro lanzando la atarraya. */


  const SVG = "http://www.w3.org/2000/svg";
  // Quieto si la persona pidió «reducir movimiento» o si el equipo es modesto (propuesta 16).
  const quieto = () => document.documentElement.classList.contains("equipo-modesto") || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function nodo(nombre, atributos) {
    const elemento = document.createElementNS(SVG, nombre);
    Object.keys(atributos || {}).forEach((clave) => elemento.setAttribute(clave, atributos[clave]));
    return elemento;
  }

  /** Una franja de olas: se dibuja dos veces a lo ancho para poder deslizarla sin costura. */
  function ola(clase, altura, amplitud, periodo) {
    const svg = nodo("svg", { class: "ola " + clase, viewBox: "0 0 2400 100", preserveAspectRatio: "none" });
    let trazo = "M0 " + altura;
    for (let x = 0; x < 2400; x += periodo) {
      trazo += " Q" + (x + periodo / 4) + " " + (altura - amplitud) + " " + (x + periodo / 2) + " " + altura;
      trazo += " Q" + (x + (3 * periodo) / 4) + " " + (altura + amplitud) + " " + (x + periodo) + " " + altura;
    }
    svg.appendChild(nodo("path", { d: trazo + " L2400 100 L0 100 Z" }));
    return svg;
  }

  /** La Quebrada, vista desde la bahía. Ocupa la mitad derecha del fondo: la roca baja desde la
      esquina superior derecha hasta casi el centro, con la grieta de mar abierta en medio.
      La roca se estira al tamaño de cada pantalla (viewBox 1000 × 1000, la línea del agua es el
      borde de abajo); el mirador, el altar, las palmas y el clavadista van aparte, sin
      deformarse, sujetos a puntos de la cresta (en % del recuadro). */
  const ROCA =
    '<svg class="q-roca-svg" viewBox="0 0 1000 1000" preserveAspectRatio="none" focusable="false">' +
    // Cerro de atrás, entre bruma: asoma sobre la cresta
    '<path class="q-lejos" d="M680 352 L704 300 L762 250 L800 182 L880 120 L940 48 L1000 0 V1000 H680 Z"/>' +
    // Sombra honda de la grieta
    '<path class="q-grieta" d="M590 470 L654 372 L654 1000 L590 1000 Z"/>' +
    // Macizo de la derecha, desde la esquina
    '<path class="q-roca" d="M1000 22 L960 62 L900 152 L860 210 L780 214 L740 280 L700 330 L660 380 L646 420 L634 500 L644 600 L630 700 L640 800 L628 900 L640 1000 H1000 Z"/>' +
    '<path class="q-luz" d="M780 214 L740 280 L700 330 L722 356 L770 300 L816 244 Z"/>' +
    '<path class="q-luz" d="M660 380 L646 420 L634 500 L644 600 L630 700 L640 800 L628 900 L640 1000 L670 1000 L660 900 L674 800 L662 700 L676 600 L666 500 L678 420 Z"/>' +
    '<path class="q-cara" d="M1000 290 L910 352 L870 480 L908 610 L868 770 L904 1000 H1000 Z"/>' +
    '<path class="q-cara" d="M900 152 L960 62 L1000 22 V120 L940 170 Z"/>' +
    '<path class="q-veta" d="M692 462 L842 432 M684 562 L880 522 M690 682 L938 642 M682 822 L962 782 M724 342 L860 302 M884 204 L992 164"/>' +
    // Acantilado del clavadista: baja hasta casi el centro
    '<path class="q-roca" d="M0 1000 V986 L60 930 L140 850 L220 770 L300 690 L380 620 L440 566 L500 506 L540 482 L560 472 L596 470 L604 520 L596 600 L608 700 L596 800 L606 900 L598 1000 Z"/>' +
    '<path class="q-luz" d="M0 986 L60 930 L140 850 L220 770 L300 690 L380 620 L440 566 L500 506 L540 482 L560 472 L548 520 L480 562 L420 622 L340 692 L260 772 L180 852 L100 932 L40 1000 H0 Z"/>' +
    '<path class="q-cara" d="M596 470 L604 520 L596 600 L608 700 L596 800 L606 900 L598 1000 L560 1000 L572 900 L560 800 L574 700 L562 600 L570 520 Z"/>' +
    '<path class="q-veta" d="M200 862 L420 802 M330 762 L540 702 M420 662 L560 622 M480 584 L580 562 M120 942 L360 902"/>' +
    // Monte sobre las crestas
    '<path class="q-monte" d="M372 626 Q380 602 404 604 Q412 582 436 586 Q446 562 470 564 Q480 542 500 546 Q512 522 534 526 Q548 502 566 506 L560 476 L500 508 L440 568 L380 622 Z"/>' +
    '<path class="q-monte" d="M776 218 Q788 198 812 200 Q826 186 848 192 L860 212 Z M898 156 Q910 134 932 138 Q944 114 964 118 L960 64 Z"/>' +
    // Agua de la grieta y espuma al pie
    '<path class="q-agua" d="M588 972 Q600 964 612 970 Q626 976 640 968 Q650 964 656 970 V1000 H588 Z"/>' +
    '<path class="q-espuma" d="M560 992 Q590 970 620 984 Q646 968 684 992 Z"/>' +
    '<path class="q-espuma q-espuma-lenta" d="M0 994 Q100 980 200 992 Q300 978 400 990 Q480 980 556 992 M690 992 Q790 978 880 990 Q940 982 1000 988"/>' +
    "</svg>";

  const MIRADOR =
    '<svg viewBox="0 0 76 64" focusable="false">' +
    '<path class="q-muro" d="M6 26 H70 V64 H6 Z"/><path class="q-muro-sombra" d="M58 26 H70 V64 H58 Z"/>' +
    '<path class="q-muro" d="M18 4 H62 V28 H18 Z"/><path class="q-muro-sombra" d="M52 4 H62 V28 H52 Z"/>' +
    '<path class="q-techo" d="M14 2 H66 V7 H14 Z M2 24 H74 V29 H2 Z"/>' +
    '<path class="q-ventana" d="M12 36 h8 v9 h-8 Z M26 36 h8 v9 h-8 Z M40 36 h8 v9 h-8 Z M24 12 h7 v8 h-7 Z M37 12 h7 v8 h-7 Z"/>' +
    '<path class="q-baranda" d="M4 50 H72 M4 55 H72"/>' +
    "</svg>";
  // Palmera de cocotero: tronco curvo con anillos, copa de pencas con su nervio y cocos. Es más alta
  // que el clavadista y su copa se mece despacio (cada una a su ritmo).
  const PALMA =
    '<svg viewBox="0 0 60 100" focusable="false">' +
    '<g class="q-palma-copa">' +
    // Pencas de atrás, más oscuras: dan profundidad a la copa
    '<path class="q-palma-hoja atras" d="M35 29 C33 16 30 6 21 0 C28 8 32 17 36.4 29 Z"/>' +
    '<path class="q-palma-hoja atras" d="M35 29 C40 16 46 8 57 5 C47 12 41 19 36.2 30 Z"/>' +
    '<path class="q-palma-hoja atras" d="M35 29 C28 16 17 10 5 12 C16 15 27 21 35 30.5 Z"/>' +
    "</g>" +
    '<path class="q-palma-tronco" d="M25 100 C24 78 27 52 33 30 L37.4 31 C32.4 53 30.6 78 31.4 100 Z"/>' +
    '<path class="q-palma-luz" d="M30.2 98 C29.6 78 31.4 56 35.6 34"/>' +
    '<path class="q-palma-anillo" d="M25.3 92 h5.8 M25.2 84 h5.6 M25.5 76 h5.4 M26.1 68 h5.2 M27 60 h5 M28.2 52 h4.8 M29.6 44 h4.6 M31.2 37 h4.4"/>' +
    '<g class="q-palma-copa">' +
    '<path class="q-palma-hoja" d="M35 29 C25 22 12 22 1 35 C13 27 24 28 35 31.5 Z"/>' +
    '<path class="q-palma-hoja" d="M35 29 C45 18 54 16 60 21 C52 20 44 24 36 30.5 Z"/>' +
    '<path class="q-palma-hoja" d="M35 29 C46 24 56 28 59 41 C52 31 44 29 35 31.5 Z"/>' +
    '<path class="q-palma-hoja" d="M35 30 C28 34 22 42 20 53 C25 43 30 37 36 31.5 Z"/>' +
    '<path class="q-palma-nervio" d="M35 30 C25 25 14 25 3 33.5 M35.6 29.8 C44.5 21 53 18 59 21.5 M35.4 30.4 C45 27 54 30 58.4 39.5 M35.4 31 C28.6 35.4 23.4 43 20.8 51.5"/>' +
    '<circle class="q-palma-coco" cx="33.4" cy="32" r="2.1"/><circle class="q-palma-coco" cx="37.2" cy="32.4" r="2.1"/><circle class="q-palma-coco" cx="35.2" cy="34.8" r="2"/>' +
    "</g></svg>";
  // La cueva al pie de la roca, a la derecha de donde cae el clavadista y justo debajo del hotel del
  // mirador: boca de roca, fondo que se hunde en lo oscuro, estalactitas, el mar que entra y su espuma.
  const CUEVA =
    '<svg viewBox="0 0 100 72" focusable="false">' +
    '<defs>' +
    '<radialGradient id="ac-cueva-fondo" cx="52%" cy="78%" r="70%"><stop offset="0" class="cueva-f0"/><stop offset="0.45" class="cueva-f1"/><stop offset="1" class="cueva-f2"/></radialGradient>' +
    '<linearGradient id="ac-cueva-agua" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="cueva-a0"/><stop offset="1" class="cueva-a1"/></linearGradient>' +
    "</defs>" +
    // Hueco en sombra alrededor de la boca (roca más oscura), irregular como la piedra
    '<path class="q-cueva-sombra" d="M2 72 C3 52 10 33 24 20 C36 9 55 4 70 11 C85 18 95 36 98 57 L99 72 Z"/>' +
    // La boca: un fondo que se hunde en lo oscuro
    '<path class="q-cueva-boca" fill="url(#ac-cueva-fondo)" d="M8 72 C9 53 17 35 29 25 C40 16 56 13 68 19 C80 26 88 41 90 59 L91 72 Z"/>' +
    '<path class="q-cueva-hondo" d="M23 72 C24 57 31 44 41 37 C50 31 62 31 70 38 C77 45 80 57 80 72 Z"/>' +
    '<path class="q-cueva-hondo2" d="M38 72 C39 63 43 55 50 52 C57 49 63 53 65 60 L66 72 Z"/>' +
    // Estalactitas: oscuras, apenas se adivinan colgando del techo
    '<path class="q-cueva-roca" d="M29.5 26 C30.6 30 31.6 33.4 32.6 36 C33.2 31.8 33.8 27.6 35 24 Z M43.6 18 C44.8 22.6 45.8 27 46.4 30.4 C47.4 25.8 48.2 21 49.6 17 Z M58.4 16.6 C59.4 20.4 60.2 23.4 60.8 26 C61.6 22.6 62.6 19.6 63.8 17.6 Z M71.4 23.4 C72 26.8 72.6 29.6 73 31.4 C73.8 28.8 74.8 26.4 76.2 25 Z"/>' +
    // Filo de luz en el borde de arriba
    '<path class="q-cueva-filo" d="M5 64 C6 47 14 31 27 21 C38 12 54 8 67 13.5"/>' +
    '<path class="q-cueva-agua" fill="url(#ac-cueva-agua)" d="M8 65 Q28 61.5 50 64 Q70 66.8 91 63.4 L91 72 H8 Z"/>' +
    '<path class="q-cueva-brillo" d="M17 67.6 Q27 65.8 37 67.6 M55 68.6 Q66 66.8 78 68.4 M44 70.4 Q50 69.4 56 70.4"/>' +
    '<path class="q-espuma q-cueva-espuma" d="M1 72 Q12 67 25 70.4 Q38 66.4 52 70.8 Q66 66.8 80 70.2 Q90 67.4 99 72 Z"/>' +
    "</svg>";
  const ALTAR = '<svg viewBox="0 0 12 16" focusable="false"><path class="q-altar" d="M0 2 H12 V16 H0 Z"/><circle class="q-vela" cx="6" cy="9" r="2.4"/></svg>';
  // El clavadista. Tres capas para la trayectoria (a lo ancho, a lo alto y el giro) y cuatro
  // posturas que se relevan: de pie con las antorchas al pecho, el saludo con los brazos en alto,
  // el vuelo del ángel con los brazos abiertos y la entrada al agua con los brazos juntos.
  // Silueta con proporciones de nadador (cabeza, cuello, hombros anchos, cintura, traje de baño).
  // De noche lleva una antorcha en cada mano, como en los clavados nocturnos de La Quebrada: la
  // llama tiene tres capas que titilan, chispas que suben y un halo; durante la caída la llama
  // se mantiene hacia arriba (gira al revés del cuerpo) y se estira, y deja una estela de luz.
  // Todo se mueve con CSS (paisaje.css). Los pies quedan en y = 0.

  /** Una antorcha en la mano (x, y), inclinada «a» grados. La llama compensa esa inclinación. */
  function antorcha(x, y, a) {
    return '<g class="cl-antorcha" transform="translate(' + x + ' ' + y + ') rotate(' + a + ')">' +
      '<path class="cl-mango" d="M0 0.9 L0 -2.9"/><path class="cl-cuenco" d="M-0.75 -2.6 L0.75 -2.6 L0.55 -3.3 L-0.55 -3.3 Z"/>' +
      '<g transform="translate(0 -3.2) rotate(' + -a + ')"><g class="fuego-giro">' +
      '<circle class="fuego-halo" cx="0" cy="-1.9" r="6.2"/>' +
      '<g class="fuego-baile">' +
      '<path class="fuego-exterior" d="M0 0.3 C-1.6 0.1 -1.9 -1.6 -1.1 -3.1 C-0.8 -2.3 -0.4 -2.1 -0.2 -2.6 C-0.2 -3.8 0.4 -4.9 1.1 -5.6 C0.9 -4.2 1.9 -3.1 1.6 -1.5 C1.4 -0.4 0.9 0.3 0 0.3 Z"/>' +
      '<path class="fuego-medio" d="M0 0.2 C-1 0.1 -1.2 -1 -0.7 -2 C-0.4 -1.5 -0.1 -1.5 0 -1.8 C0.1 -2.7 0.5 -3.4 0.9 -3.8 C0.8 -2.8 1.3 -2 1.1 -1 C0.9 -0.3 0.6 0.2 0 0.2 Z"/>' +
      '<path class="fuego-nucleo" d="M0 0.1 C-0.5 0 -0.6 -0.6 -0.3 -1.1 C-0.1 -0.8 0 -0.9 0.1 -1.2 C0.2 -1.7 0.4 -2 0.6 -2.2 C0.5 -1.6 0.8 -1.1 0.6 -0.5 C0.5 -0.1 0.3 0.1 0 0.1 Z"/>' +
      '</g>' +
      '<g class="chispas"><circle cx="-0.5" cy="-3" r="0.22"/><circle cx="0.6" cy="-3.6" r="0.18"/><circle cx="0.1" cy="-4.2" r="0.15"/></g>' +
      '</g></g></g>';
  }
  const PIERNAS_ABIERTAS =
    '<path class="cl-pierna" d="M-1.85 -11.1 C-2.15 -8.6 -2 -6.9 -1.75 -5.9 C-1.6 -4.3 -1.75 -2.2 -1.7 -0.9 L-2.55 -0.1 L-0.75 -0.1 L-0.8 -0.9 C-0.65 -2.4 -0.55 -4.3 -0.62 -5.9 C-0.45 -7.4 -0.2 -9.3 -0.05 -11.1 Z"/>' +
    '<path class="cl-pierna" d="M1.85 -11.1 C2.15 -8.6 2 -6.9 1.75 -5.9 C1.6 -4.3 1.75 -2.2 1.7 -0.9 L2.55 -0.1 L0.75 -0.1 L0.8 -0.9 C0.65 -2.4 0.55 -4.3 0.62 -5.9 C0.45 -7.4 0.2 -9.3 0.05 -11.1 Z"/>';
  const PIERNAS_JUNTAS =
    '<path class="cl-pierna" d="M-1.9 -11.1 C-2 -8.4 -1.6 -6.5 -1.35 -5.6 C-1.15 -3.8 -1.05 -2 -0.75 -0.4 L-0.25 1.2 L0 1 L0.25 1.2 L0.75 -0.4 C1.05 -2 1.15 -3.8 1.35 -5.6 C1.6 -6.5 2 -8.4 1.9 -11.1 Z"/>' +
    '<path class="cl-linea" d="M0 -9.6 V0.6"/>';
  /** Brazo de hombro (hx, hy) a mano (mx, my) pasando por el codo (cx, cy). */
  const brazo = (hx, hy, cx, cy, mx, my) =>
    '<path class="cl-brazo" d="M' + hx + ' ' + hy + ' Q' + cx + ' ' + cy + ' ' + mx + ' ' + my + '"/><circle class="cl-mano" cx="' + mx + '" cy="' + my + '" r="0.62"/>';
  const CUERPO =
    '<path class="cl-torso" d="M-0.62 -20.7 C-0.9 -20.2 -1.7 -19.9 -2.75 -19.5 C-3.05 -18.4 -2.75 -16.9 -2.25 -15.6 C-1.95 -14.7 -1.75 -13.8 -1.85 -12.9 L-1.95 -11 L1.95 -11 L1.85 -12.9 C1.75 -13.8 1.95 -14.7 2.25 -15.6 C2.75 -16.9 3.05 -18.4 2.75 -19.5 C1.7 -19.9 0.9 -20.2 0.62 -20.7 Z"/>' +
    '<path class="cl-luz" d="M1.2 -19.3 C2.2 -18.6 2.3 -17 1.9 -15.7 C1.6 -14.9 1.4 -14 1.4 -13.2 L1.85 -13.2 C1.8 -14.1 2 -14.9 2.3 -15.7 C2.75 -17.1 2.85 -18.6 2.6 -19.4 Z"/>' +
    '<path class="cl-traje" d="M-1.95 -13 L1.95 -13 L2.05 -10.6 C1 -10.2 0.5 -10 0 -9.4 C-0.5 -10 -1 -10.2 -2.05 -10.6 Z"/>' +
    '<circle class="cl-cabeza" cx="0" cy="-22.55" r="1.6"/>' +
    '<path class="cl-cabello" d="M-1.62 -22.75 C-1.65 -24 -0.9 -24.3 0 -24.3 C1.05 -24.3 1.7 -23.8 1.58 -22.6 C1.1 -23.2 0.2 -23.4 -0.6 -23.2 C-1 -23.1 -1.4 -22.95 -1.62 -22.75 Z"/>';
  const CLAVADISTA_SVG =
    '<svg viewBox="-12 -34 24 35.5" focusable="false"><g class="clavadista">' + CUERPO +
    // De pie: antorchas a la altura del pecho, apuntando arriba.
    '<g class="cl-pose cl-pie">' + PIERNAS_ABIERTAS + brazo(-2.5, -19.2, -4.7, -16.3, -4.4, -13.3) + brazo(2.5, -19.2, 4.7, -16.3, 4.4, -13.3) +
      antorcha(-4.4, -13.3, -14) + antorcha(4.4, -13.3, 14) + '</g>' +
    // El saludo: brazos en alto, en V.
    '<g class="cl-pose cl-saludo">' + PIERNAS_ABIERTAS + brazo(-2.5, -19.4, -4.6, -22.4, -5.7, -26.4) + brazo(2.5, -19.4, 4.6, -22.4, 5.7, -26.4) +
      antorcha(-5.7, -26.4, -22) + antorcha(5.7, -26.4, 22) + '</g>' +
    // El vuelo del ángel: brazos abiertos, piernas juntas.
    '<g class="cl-pose cl-vuelo">' + PIERNAS_JUNTAS + brazo(-2.6, -19.3, -5.8, -20.4, -9, -19.4) + brazo(2.6, -19.3, 5.8, -20.4, 9, -19.4) +
      antorcha(-9, -19.4, -78) + antorcha(9, -19.4, 78) + '</g>' +
    // La entrada: brazos juntos sobre la cabeza.
    '<g class="cl-pose cl-entrada">' + PIERNAS_JUNTAS + brazo(-2.4, -19.5, -1.9, -23.6, -0.75, -27.2) + brazo(2.4, -19.5, 1.9, -23.6, 0.75, -27.2) +
      antorcha(-0.75, -27.2, -6) + antorcha(0.75, -27.2, 6) + '</g>' +
    "</g></svg>";
  const trayecto = (clase, retraso) => '<div class="' + clase + '"' + (retraso ? ' style="--retraso:' + retraso + 's"' : "") + '><div class="cl-x"><div class="cl-y">' + CLAVADISTA_SVG + "</div></div></div>";
  // Dos copias que van detrás del clavadista y solo muestran el halo de las antorchas: la estela de fuego.
  const CLAVADISTA = trayecto("cl-eco cl-eco-2", 0.26) + trayecto("cl-eco cl-eco-1", 0.13) + trayecto("cl-principal", 0);
  // Gradientes del fuego y de los faroles (se usan en todo el paisaje).
  const DEFINICIONES =
    '<svg class="paisaje-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>' +
    '<radialGradient id="ac-halo-fuego"><stop offset="0" stop-color="#ffd27a" stop-opacity="0.85"/><stop offset="0.35" stop-color="#ff9a3c" stop-opacity="0.38"/><stop offset="1" stop-color="#ff7a1f" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="ac-llama" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff5a1f"/><stop offset="0.55" stop-color="#ff8f2b"/><stop offset="1" stop-color="#ffb347" stop-opacity="0.9"/></linearGradient>' +
    '<linearGradient id="ac-llama-medio" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffb02e"/><stop offset="1" stop-color="#ffe27a"/></linearGradient>' +
    '<radialGradient id="ac-halo-farol"><stop offset="0" stop-color="#fff0c2" stop-opacity="0.95"/><stop offset="0.22" stop-color="#ffc56b" stop-opacity="0.45"/><stop offset="1" stop-color="#ffa94d" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="ac-vidrio-farol" cx="0.5" cy="0.6"><stop offset="0" stop-color="#fff4c9"/><stop offset="0.6" stop-color="#ffcf6e"/><stop offset="1" stop-color="#e88a2e"/></radialGradient>' +
    "</defs></svg>";
  // El chapuzón: una onda que se abre sobre el agua y cinco gotas que saltan.
  const CHAPUZON =
    '<svg viewBox="0 0 40 26" focusable="false">' +
    '<ellipse class="q-onda" cx="20" cy="21" rx="11" ry="3.4"/><ellipse class="q-chapuzon" cx="20" cy="21" rx="6.5" ry="2.2"/>' +
    '<ellipse class="q-brillo" cx="20" cy="21" rx="14" ry="4.5"/>' +
    '<g class="q-gotas"><circle cx="13" cy="14" r="1.5"/><circle cx="17" cy="8" r="1.7"/><circle cx="21" cy="5" r="1.9"/><circle cx="25" cy="9" r="1.6"/><circle cx="29" cy="15" r="1.4"/></g>' +
    "</svg>";

  /** Las piezas sobre la roca: [clase, dibujo, x %, y % de la cresta, ancho % del recuadro, retraso del
      vaivén, escala]. Las palmeras van en grupos, como crecen de verdad: en la cumbre del clavadista un
      grupo de tres que se abre hacia la bahía (deja libre al clavadista) y una sola más abajo; en la otra
      roca, una pareja en «V» sobre la grieta y dos que asoman detrás del hotel del mirador. Cada una con
      su altura y su inclinación; la base de cada palmera queda justo sobre la cresta. */
  const PIEZAS = [
    // Detrás del hotel del mirador
    ["q-pieza-palma", PALMA, 88.6, 17.2, 5.6, -1.7, 1.18],
    ["q-pieza-palma espejo", PALMA, 76, 24.7, 5, -4.2, 1.02],
    ["q-pieza-mirador", MIRADOR, 82, 21.2, 10],
    // Pareja en «V» sobre la grieta
    ["q-pieza-palma espejo", PALMA, 68.2, 35.3, 5.8, -0.9, 1.16],
    ["q-pieza-palma", PALMA, 71.4, 31.3, 4.4, -3.1, 0.9],
    // Cumbre del clavadista: una sola abajo y un grupo de tres
    ["q-pieza-palma espejo palma-lejana", PALMA, 33.5, 65.9, 4.2, -5.6, 0.84],
    ["q-pieza-palma espejo palma-lejana", PALMA, 44.6, 56, 4, -2.4, 0.86],
    ["q-pieza-palma", PALMA, 48.2, 52.4, 4.6, -4.9, 0.96],
    ["q-pieza-palma espejo", PALMA, 50.8, 50.1, 6.2, -0.4, 1.24],
    ["q-pieza-altar", ALTAR, 55, 47.65, 1.5],
    ["q-pieza-clavadista", CLAVADISTA, 58.6, 47.08, 4.4],
    ["q-pieza-cueva", CUEVA, 82, 99.4, 12.5],
    ["q-pieza-chapuzon", CHAPUZON, 62.2, 98.2, 5],
  ];

  function quebradaNueva() {
    const caja = document.createElement("div");
    caja.className = "paisaje-quebrada";
    caja.innerHTML = ROCA;
    PIEZAS.forEach((p) => {
      const pieza = document.createElement("div");
      pieza.className = "q-pieza " + p[0];
      pieza.style.left = p[2] + "%";
      pieza.style.top = p[3] + "%";
      pieza.style.width = p[4] + "%";
      if (p[5] != null) pieza.style.setProperty("--retraso", p[5] + "s");
      if (p[6] != null) pieza.style.setProperty("--escala", String(p[6]));
      pieza.innerHTML = p[1];
      caja.appendChild(pieza);
    });
    return caja;
  }

  /** Farol de pesca colgado de un poste en la popa (gancho en x, y). De día se ve apagado;
      de noche alumbra: halo, vidrio encendido, una llamita que titila y se mece con la lancha. */
  function farol(x, y, alto) {
    const g = nodo("g", { class: "farol" });
    g.appendChild(nodo("path", { class: "farol-poste", d: "M" + (x - 6) + " 39.8 V" + (y - 1) + " H" + x + " V" + y }));
    const colgado = nodo("g", { class: "farol-colgado", transform: "translate(" + x + " " + y + ") scale(1.5)" });
    const vaiven = nodo("g", { class: "farol-vaiven" });
    vaiven.appendChild(nodo("circle", { class: "farol-halo", cx: 0, cy: 5.2, r: alto }));
    vaiven.appendChild(nodo("path", { class: "farol-asa", d: "M-1.2 1.7 Q0 -0.5 1.2 1.7" }));
    vaiven.appendChild(nodo("path", { class: "farol-metal", d: "M-1.25 1.6 H1.25 L2.05 2.7 H-2.05 Z" }));
    vaiven.appendChild(nodo("rect", { class: "farol-vidrio", x: -1.75, y: 2.7, width: 3.5, height: 4.6, rx: 0.9 }));
    vaiven.appendChild(nodo("ellipse", { class: "farol-llama", cx: 0, cy: 5.3, rx: 0.62, ry: 1.25 }));
    vaiven.appendChild(nodo("path", { class: "farol-marco", d: "M-1.75 4.1 H1.75 M-0.6 2.7 V7.3 M0.6 2.7 V7.3" }));
    vaiven.appendChild(nodo("path", { class: "farol-metal", d: "M-2.1 7.3 H2.1 L1.7 8.3 H-1.7 Z" }));
    colgado.appendChild(vaiven);
    g.appendChild(colgado);
    return g;
  }

  /** Reflejo del farol sobre el agua, delante de la ola: rayitas que titilan (solo de noche). */
  function reflejoFarol(clase, x) {
    const svg = nodo("svg", { class: "farol-agua " + clase, viewBox: "0 0 100 60" });
    svg.appendChild(nodo("ellipse", { class: "farol-mancha", cx: x + 2, cy: 54.5, rx: 26, ry: 5 }));
    [[52.6, 22], [55.2, 15], [57.8, 9], [60.2, 5]].forEach((r, i) => svg.appendChild(nodo("path", { class: "farol-raya raya-" + i, d: "M" + (x + 2 - r[1] / 2) + " " + r[0] + " H" + (x + 2 + r[1] / 2) })));
    return svg;
  }

  /** Lancha de pescadores (panga) con motor fuera de borda. «red»: el pescador lanza la
      atarraya; si no, pesca con caña. La línea del agua queda en y = 50 de 60. */
  function lancha(clase, red) {
    const svg = nodo("svg", { class: "lancha " + clase, viewBox: "0 0 100 60" });
    svg.appendChild(farol(red ? 22 : 20, red ? 10 : 13, 27));
    svg.appendChild(nodo("path", { class: "lancha-motor", d: "M3 31 H11 V41 H3 Z M7 41 V54" }));
    svg.appendChild(nodo("path", { class: "lancha-casco", d: "M6 40 L96 37 L88 53 L15 53 Z" }));
    svg.appendChild(nodo("path", { class: "lancha-franja", d: "M9 44 L93 41.5 L91.5 45 L11 47.5 Z" }));
    if (red) {
      svg.appendChild(nodo("path", { class: "pescador", d: "M56 39 L58.5 29 L61 39 M58.5 29 V19 M58.5 22 L68 12 M58.5 22 L69 17" }));
      svg.appendChild(nodo("circle", { class: "pescador-cabeza", cx: 58.5, cy: 15.4, r: 3.1 }));
      svg.appendChild(nodo("path", { class: "pescador-sombrero", d: "M52 13 H65 M54.5 13 Q58.5 6 62.5 13 Z" }));
      svg.appendChild(nodo("path", { class: "atarraya", d: "M69 13 Q76 -2 98 4 Q90 22 69 13 Z M69 13 L88 2 M69 13 L94 12 M69 13 L80 -1" }));
    } else {
      svg.appendChild(nodo("path", { class: "pescador", d: "M38 39 V27 M38 30 L50 26 M38 39 L46 39" }));
      svg.appendChild(nodo("circle", { class: "pescador-cabeza", cx: 38, cy: 23.3, r: 3.1 }));
      svg.appendChild(nodo("path", { class: "pescador-sombrero", d: "M31.5 21 H44.5 M34 21 Q38 14 42 21 Z" }));
      const cana = nodo("g", { class: "cana" });
      cana.appendChild(nodo("path", { class: "cana-vara", d: "M48 27 L88 4" }));
      cana.appendChild(nodo("path", { class: "cana-sedal", d: "M88 4 Q95 22 93 51" }));
      svg.appendChild(cana);
    }
    return svg;
  }

  /** Nube suave: tres lóbulos sobre una base plana. */
  function nube(clase) {
    return '<svg class="nube ' + clase + '" viewBox="0 0 220 70" focusable="false"><path d="M18 58 C4 58 2 40 18 37 C16 20 40 14 52 26 C60 6 96 4 106 24 C116 12 140 14 146 30 C162 22 184 30 182 44 C200 44 206 58 190 58 Z"/></svg>';
  }
  /** Gaviota: dos alas que aletean. */
  const GAVIOTA = '<svg class="gaviota" viewBox="0 0 24 10" focusable="false"><path class="ala" d="M1 6 Q6 1 12 6 Q18 1 23 6"/></svg>';
  /** Cerros de la bahía en el horizonte, con las luces de la ciudad (de noche). */
  function cerros() {
    let luces = "";
    let semilla = 7;
    const azar = () => (semilla = (semilla * 9301 + 49297) % 233280) / 233280;
    const cresta = (x) => 34 - 16 * Math.exp(-Math.pow((x - 210) / 120, 2)) - 22 * Math.exp(-Math.pow((x - 520) / 160, 2)) - 12 * Math.exp(-Math.pow((x - 820) / 110, 2));
    let trazo = "M0 60 L0 " + cresta(0).toFixed(1);
    for (let x = 10; x <= 1000; x += 10) trazo += " L" + x + " " + cresta(x).toFixed(1);
    trazo += " L1000 60 Z";
    for (let i = 0; i < 70; i++) {
      const x = 8 + azar() * 984;
      const y = cresta(x) + 3 + azar() * (54 - cresta(x));
      luces += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (0.9 + azar() * 1.1).toFixed(2) + '" class="luz-' + (i % 3) + '"/>';
    }
    return '<svg class="paisaje-cerros" viewBox="0 0 1000 60" preserveAspectRatio="none" focusable="false"><path class="cerro" d="' + trazo + '"/><g class="luces">' + luces + "</g></svg>";
  }

  function construir() {
    const fondo = document.createElement("div");
    fondo.className = "paisaje";
    fondo.setAttribute("aria-hidden", "true");

    const sol = document.createElement("div");
    sol.className = "paisaje-sol";
    // Estrellas para la noche: posiciones fijas, repartidas sin amontonarse.
    const estrellas = document.createElement("div");
    estrellas.className = "paisaje-estrellas";
    [[6, 18], [13, 52], [21, 9], [29, 37], [36, 66], [44, 14], [52, 44], [59, 25], [67, 60], [74, 8], [81, 33], [88, 55], [94, 20], [17, 78], [63, 82], [40, 90]].forEach((par) => {
      const punto = document.createElement("i");
      punto.style.left = par[0] + "%";
      punto.style.top = par[1] + "%";
      estrellas.appendChild(punto);
    });
    fondo.appendChild(estrellas);
    // El cielo: resplandor del horizonte (y auroras suaves en el tema «Cristal»), nubes, gaviotas y estrella fugaz.
    fondo.insertAdjacentHTML("afterbegin", '<div class="paisaje-cielo"><i class="aurora a1"></i><i class="aurora a2"></i><i class="aurora a3"></i></div>');
    const nubes = document.createElement("div");
    nubes.className = "paisaje-nubes";
    nubes.innerHTML = nube("n1") + nube("n2") + nube("n3");
    fondo.appendChild(nubes);
    const aves = document.createElement("div");
    aves.className = "paisaje-aves";
    aves.innerHTML = '<div class="bandada">' + GAVIOTA + GAVIOTA + GAVIOTA + "</div>";
    fondo.appendChild(aves);
    fondo.insertAdjacentHTML("beforeend", '<i class="paisaje-fugaz"></i>');
    const mar = document.createElement("div");
    mar.className = "paisaje-mar";
    const reflejo = document.createElement("div");
    reflejo.className = "paisaje-reflejo";
    for (let i = 0; i < 4; i += 1) reflejo.appendChild(document.createElement("span"));

    const quebrada = quebradaNueva(); // va entre el cielo y el mar: delante del sol, detrás de las olas
    // Dos lanchas de pescadores, quietas en su lugar de pesca.
    const lanchas = [
      { svg: lancha("lancha-lejos", false), agua: reflejoFarol("lancha-lejos", 20), ancho: 68, linea: 0.31, lugar: 0.13, vaiven: 1.6, fase: 1.2 },
      { svg: lancha("lancha-cerca", true), agua: reflejoFarol("lancha-cerca", 22), ancho: 104, linea: 0.55, lugar: 0.31, vaiven: 2.8, fase: 3.3 },
    ];
    mar.appendChild(reflejo);
    // De atrás hacia adelante. Cada lancha queda detrás de la ola siguiente: el casco se moja.
    // El reflejo de su farol va delante de esa ola, sobre el agua.
    mar.appendChild(ola("ola-lejos", 22, 7, 300));
    mar.appendChild(lanchas[0].svg);
    mar.appendChild(ola("ola-media", 42, 10, 400));
    mar.appendChild(lanchas[0].agua);
    mar.appendChild(lanchas[1].svg);
    mar.appendChild(ola("ola-cerca", 66, 12, 600));
    mar.appendChild(lanchas[1].agua);
    fondo.insertAdjacentHTML("afterbegin", DEFINICIONES);
    fondo.appendChild(sol);
    fondo.insertAdjacentHTML("beforeend", cerros());
    fondo.appendChild(quebrada);
    fondo.appendChild(mar);
    document.body.insertBefore(fondo, document.body.firstChild);

    let ancho = 0;
    let alto = 0;
    let altoMar = 0;
    let anchoQuebrada = 0;
    let visible = true;
    let arriba = false; // escena de portada en celular o tableta vertical
    let anterior = 0;
    let cuadro = null;

    /** En ventanilla el fondo ocupa el área de la ficha; en las demás pantallas, toda la ventana. */
    function medir() {
      const area = document.getElementById("ficha-marco");
      let izquierda = 0;
      let nuevoAncho = window.innerWidth;
      if (area && document.getElementById("mesa")) {
        const caja = area.getBoundingClientRect();
        const enColumna = caja.width > 0 && caja.width < window.innerWidth - 40 && !document.getElementById("mesa").hidden;
        if (enColumna) {
          izquierda = caja.left;
          nuevoAncho = caja.width;
        } else if (window.innerWidth <= 900) {
          nuevoAncho = 0; // en pantallas chicas la búsqueda ocupa todo: no hay dónde mostrarlo
        }
      }
      const panel = document.getElementById("panel");
      if (panel && !panel.hidden) nuevoAncho = 0; // el panel de administración lo tapa: no se anima en balde
      if (document.body.classList.contains("con-contenido")) nuevoAncho = 0; // pantalla espejo con una ficha: la ficha manda
      const columna = document.querySelector(".publico");
      // La columna de la vista ciudadana ocupa todo lo ancho (celular o tableta en vertical).
      const tapado = Boolean(columna) && window.innerWidth - columna.getBoundingClientRect().width < 120;
      const enPortada = Boolean(document.querySelector(".publico.en-portada"));
      if (tapado && !enPortada) nuevoAncho = 0; // la charla ocupa todo: no se anima en balde
      visible = nuevoAncho >= 280;
      // En la portada de esas pantallas la bahía se asoma arriba, como foto de portada.
      arriba = visible && tapado && enPortada;
      document.documentElement.classList.toggle("escena-arriba", arriba);
      fondo.classList.toggle("en-celular", arriba);
      const barra = arriba ? document.querySelector(".barra") : null;
      fondo.style.top = barra ? barra.getBoundingClientRect().bottom.toFixed(0) + "px" : "";
      fondo.style.display = visible ? "" : "none";
      if (!visible) return;
      fondo.style.left = izquierda + "px";
      fondo.style.width = nuevoAncho + "px";
      ancho = nuevoAncho;
      alto = fondo.clientHeight;
      altoMar = mar.clientHeight;
      // La Quebrada ocupa el hueco libre a la derecha de lo que hay en pantalla (la columna de la
      // vista ciudadana o la tarjeta de la ventanilla), para que el clavadista quede a la vista.
      const marcoFondo = fondo.getBoundingClientRect();
      let derecha = 0;
      document.querySelectorAll(".publico, #ficha-lugar > *").forEach((el) => {
        const c = el.getBoundingClientRect();
        if (c.width > 0 && c.height > alto * 0.3) derecha = Math.max(derecha, c.right - marcoFondo.left);
      });
      // Las lanchas pescan en el hueco de la izquierda (si lo hay), para que se vean sus faroles.
      let bordeIzq = ancho;
      document.querySelectorAll(".publico, #ficha-lugar > *").forEach((el) => {
        const c = el.getBoundingClientRect();
        if (c.width > 0 && c.height > alto * 0.3) bordeIzq = Math.min(bordeIzq, c.left - marcoFondo.left);
      });
      const huecoIzq = bordeIzq < ancho && bordeIzq > 220 ? bordeIzq : 0;
      lanchas[0].lugarPx = huecoIzq ? huecoIzq * 0.3 : null;
      lanchas[1].lugarPx = huecoIzq ? huecoIzq * 0.7 : null;
      const libre = ancho - derecha;
      const deseado = derecha > 0 ? Math.max(libre * 1.5, Math.min(ancho * 0.36, 320)) : ancho * 0.52;
      quebrada.style.width = (arriba ? Math.max(110, Math.min(ancho * 0.3, 230)) : Math.min(ancho * 0.6, Math.max(240, deseado))).toFixed(0) + "px";
      const rocas = quebrada.getBoundingClientRect();
      anchoQuebrada = rocas.width;
      // Lo que recorre el clavadista: del borde de la cumbre al agua de la grieta.
      quebrada.style.setProperty("--salto", (rocas.width * 0.035).toFixed(1) + "px");
      quebrada.style.setProperty("--caida", (rocas.height * 0.52).toFixed(1) + "px");
      colocarSol();
      if (quieto()) dibujar(0);
    }

    // Lo que puede tapar al sol: la columna de la vista ciudadana y las tarjetas de las pantallas.
    const ESTORBOS = ".publico, .acceso, .entrada-tarjeta, .espejo-reposo, .quiosco-portada > div, #ficha-lugar > *";
    const RADIO_SOL = 70;
    const AIRE = 10; // separación mínima entre el sol y una tarjeta

    /** Las tarjetas que hay sobre el fondo: bordes a lo ancho (dentro del fondo) y hasta dónde bajan. */
    function tarjetas(marco) {
      const cajas = [];
      document.querySelectorAll(ESTORBOS).forEach((elemento) => {
        const caja = elemento.getBoundingClientRect();
        if (caja.width === 0 || caja.height === 0 || getComputedStyle(elemento).visibility === "hidden") return;
        const izq = caja.left - marco.left;
        const der = caja.right - marco.left;
        if (der > 0 && izq < ancho) cajas.push({ izq: izq, der: der, bajo: caja.bottom });
      });
      return cajas;
    }

    /** Hasta dónde baja lo que hay encima de un sol de ese radio puesto en x (o null si no hay nada). */
    function techo(cajas, x, radio) {
      let bajo = null;
      cajas.forEach((c) => {
        if (c.izq < x + radio + AIRE && c.der > x - radio - AIRE && (bajo == null || c.bajo > bajo)) bajo = c.bajo;
      });
      return bajo;
    }

    /** El hueco libre a un lado de las tarjetas que llegan hasta el mar; de preferencia, el del
        lado del día. Si el hueco es angosto, el sol se achica para caber (hasta un 60 %). */
    function hueco(cajas, tramo) {
      let bordeIzq = ancho;
      let bordeDer = 0;
      cajas.forEach((c) => {
        bordeIzq = Math.min(bordeIzq, c.izq);
        bordeDer = Math.max(bordeDer, c.der);
      });
      const libreIzq = Math.max(0, bordeIzq);
      const fin = ancho - anchoQuebrada * 0.95; // el hueco de la derecha termina donde empiezan las rocas
      const libreDer = Math.max(0, fin - bordeDer);
      const escala = (libre) => Math.min(1, (libre - AIRE * 2) / (RADIO_SOL * 2));
      const cabe = (libre) => escala(libre) >= 0.6;
      const aLaIzquierda = { x: libreIzq / 2, escala: escala(libreIzq) };
      const aLaDerecha = { x: fin - libreDer / 2, escala: escala(libreDer) };
      if (tramo < 0.5 && cabe(libreIzq)) return aLaIzquierda;
      if (tramo >= 0.5 && cabe(libreDer)) return aLaDerecha;
      if (cabe(libreIzq)) return aLaIzquierda;
      if (cabe(libreDer)) return aLaDerecha;
      return null; // no hay hueco (una ficha abierta ocupa todo): el sol se queda detrás
    }

    /** El sol sale del mar a las 6:00 por la izquierda y se mete a las 20:00 por la derecha.
        Va siempre bajo, rozando el horizonte, y nunca detrás del texto: si tiene una tarjeta
        encima, baja; si la tarjeta llega hasta el mar, se pasa al hueco de al lado. */
    function colocarSol() {
      if (!visible) return;
      const ahora = new Date();
      const hora = ahora.getHours() + ahora.getMinutes() / 60;
      // De noche (tema oscuro) lo que cruza es la luna: sale a las 20:00 y se mete a las 6:00.
      const tema = document.documentElement.dataset.tema;
      const esLuna = (tema === "oscuro" || tema === "gala") && (hora >= 20 || hora < 6);
      // En «Atardecer» el sol siempre se está poniendo junto a La Quebrada.
      const tramo = tema === "atardecer" ? 0.93 : esLuna ? ((hora + 4) % 24) / 10 : Math.max(0, Math.min(1, (hora - 6) / 14));
      const horizonte = altoMar * 0.8;
      const marco = fondo.getBoundingClientRect();
      // Lo más abajo que puede llegar una tarjeta sin tocar a un sol de ese radio al ras del mar.
      const tope = (radio) => marco.bottom - horizonte - radio - AIRE;
      let subida = Math.sin(Math.PI * tramo) * Math.min(alto * 0.09, 64);
      let x = ancho * (0.14 + 0.72 * tramo);
      // Por la tarde se acerca a La Quebrada y se queda asomándose junto a las rocas.
      const junto = ancho - anchoQuebrada - RADIO_SOL * 0.25;
      if (anchoQuebrada > 0 && x > junto) x = Math.max(ancho * 0.14, junto);
      let escala = 1;
      if (arriba) {
        // Escena de portada: el sol (o la luna) se asoma a un lado del emblema, un poco más chico.
        escala = 0.62;
        if (Math.abs(x - ancho / 2) < 90) x = ancho / 2 - 120;
        x = Math.max(RADIO_SOL * escala + 8, x);
        subida = Math.min(subida, alto * 0.12);
        sol.style.transform = "translate3d(" + x.toFixed(1) + "px," + (-(horizonte + subida - RADIO_SOL)).toFixed(1) + "px,0) scale(" + escala + ")";
        reflejo.style.transform = "translate3d(" + x.toFixed(1) + "px,0,0)";
        fondo.classList.toggle("sol-tras-quebrada", x > ancho - anchoQuebrada * 0.9);
        fondo.classList.toggle("sol-bajo", subida < 24);
        return;
      }
      const cajas = tarjetas(marco);
      let encima = techo(cajas, x, RADIO_SOL);
      if (encima != null && encima > tope(RADIO_SOL)) {
        const lugar = hueco(cajas.filter((c) => c.bajo > tope(RADIO_SOL)), tramo);
        if (lugar) {
          x = lugar.x;
          escala = lugar.escala;
          encima = techo(cajas, x, RADIO_SOL * escala);
        }
      }
      if (encima != null) subida = Math.max(0, Math.min(subida, tope(RADIO_SOL * escala) - encima));
      sol.style.transform =
        "translate3d(" + x.toFixed(1) + "px," + (-(horizonte + subida - RADIO_SOL)).toFixed(1) + "px,0) scale(" + escala.toFixed(3) + ")";
      reflejo.style.transform = "translate3d(" + x.toFixed(1) + "px,0,0)";
      // Detrás de las rocas de La Quebrada el sol no se refleja en el agua de enfrente.
      fondo.classList.toggle("sol-tras-quebrada", anchoQuebrada > 0 && x > ancho - anchoQuebrada * 0.9);
      fondo.classList.toggle("sol-bajo", subida < 24);
    }

    function dibujar(t) {
      lanchas.forEach((l) => {
        const s = t / 1000;
        const x = (l.lugarPx ?? ancho * l.lugar) + Math.sin(s * 0.08 + l.fase) * 10;
        const sube = Math.sin(s * 1.05 + l.fase) * l.vaiven;
        const giro = Math.sin(s * 0.8 + l.fase * 1.3) * 2.6;
        const y = -(altoMar * (1 - l.linea) - l.ancho * 0.14) + sube;
        l.svg.style.transform = "translate3d(" + (x - l.ancho / 2).toFixed(1) + "px," + y.toFixed(1) + "px,0) rotate(" + giro.toFixed(2) + "deg)";
        l.agua.style.transform = "translate3d(" + (x - l.ancho / 2).toFixed(1) + "px," + y.toFixed(1) + "px,0)";
      });
    }

    function paso(t) {
      cuadro = null;
      if (!anterior) anterior = t;
      const dt = Math.min(0.05, (t - anterior) / 1000);
      if (visible && dt >= 0.03) {
        anterior = t;
        dibujar(t);
      }
      andar();
    }

    function andar() {
      if (cuadro == null && !document.hidden && visible && !quieto()) cuadro = requestAnimationFrame(paso);
    }

    function parar() {
      if (cuadro != null) cancelAnimationFrame(cuadro);
      cuadro = null;
      anterior = 0;
    }

    window.addEventListener("resize", medir, { passive: true });
    document.addEventListener("visibilitychange", () => (document.hidden ? parar() : andar()));
    if (window.matchMedia) {
      const preferencia = window.matchMedia("(prefers-reduced-motion: reduce)");
      const alCambiar = () => {
        fondo.classList.toggle("quieto", quieto());
        parar();
        medir();
        andar();
      };
      if (preferencia.addEventListener) preferencia.addEventListener("change", alCambiar);
    }
    if (window.ResizeObserver) {
      // Se mide en el cuadro siguiente: medir dentro del aviso cambia tamaños y Safari lo reporta como
      // «ResizeObserver loop completed with undelivered notifications».
      let pendiente = 0;
      const observador = new ResizeObserver(() => {
        if (pendiente) return;
        pendiente = requestAnimationFrame(() => {
          pendiente = 0;
          medir();
          andar();
        });
      });
      observador.observe(document.body);
      const area = document.getElementById("ficha-marco");
      if (area) observador.observe(area);
    }
    if (window.MutationObserver) {
      // Cuando se entra o se sale (inicio de sesión, panel), el espacio disponible cambia.
      const alMostrar = new MutationObserver(() => {
        medir();
        andar();
      });
      ["mesa", "panel"].forEach((id) => {
        const elemento = document.getElementById(id);
        if (elemento) alMostrar.observe(elemento, { attributes: true, attributeFilter: ["hidden"] });
      });
      alMostrar.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }
    // El sol se recoloca con el reloj y cuando cambia lo que hay en pantalla (se abre una
    // ficha, aparece la tarjeta para entrar). Son unas cuantas medidas cada pocos segundos.
    setInterval(() => {
      if (!document.hidden) colocarSol();
    }, 4000);
    document.addEventListener("ac:contexto", () => setTimeout(() => { medir(); andar(); }, 40));
    // Profundidad: las capas se recorren un poco con el ratón (solo con ratón, y no si se pidió menos movimiento).
    if (window.matchMedia && window.matchMedia("(pointer: fine)").matches) {
      let pendiente = null;
      window.addEventListener("pointermove", (e) => {
        if (pendiente != null || quieto()) return;
        pendiente = requestAnimationFrame(() => {
          pendiente = null;
          fondo.style.setProperty("--px", (e.clientX / window.innerWidth - 0.5).toFixed(3));
          fondo.style.setProperty("--py", (e.clientY / window.innerHeight - 0.5).toFixed(3));
        });
      }, { passive: true });
    }
    document.addEventListener("ac:tema", () => {
      medir();
      andar();
    });

    fondo.classList.toggle("quieto", quieto());
    medir();
    dibujar(0);
    requestAnimationFrame(() => fondo.classList.add("listo"));
    andar();
  }

  /** Pone el fondo una sola vez. Es decoración: si algo falla, se quita y nada más cambia. */
  export function ponerPaisaje() {
    if (document.querySelector(".paisaje")) return;
    try {
      construir();
    } catch (error) {
      const roto = document.querySelector(".paisaje");
      if (roto) roto.remove();
    }
  }
