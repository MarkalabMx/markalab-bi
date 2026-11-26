/**
 * SOLO SERVIDOR. Nada de este archivo viaja al navegador.
 *
 * Aquí vive lo que produce y clasifica el corte: el origen de los datos y la
 * derivación de cada combinación de tienda y modelo. El navegador recibe el
 * resultado ya calculado por /api/corte, con sesión.
 */

import {
  COLECCIONES, CADENAS, ESTADOS, SUCURSALES,
  type Cadena, type Coleccion, type Estado, type Modelo, type Sucursal,
  cadenaPorId, estadoPorId, modelosDe,
} from "@/lib/catalog";
import { PARAMS, CORTE, clasificar, type Combo, type Dataset, type SemanaSerie } from "@/lib/engine";

/* ------------------------------------------------------------------ *
 * Aleatoriedad determinista
 * ------------------------------------------------------------------ */

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semilla fija: la demostración es idéntica en cada apertura. */
const SEMILLA = 20261118;

/* ------------------------------------------------------------------ *
 * Generación
 * ------------------------------------------------------------------ */

/** Multiplicador estacional por semana del año, centrado en el cierre de año. */
function estacional(semana: number, fuerza: number) {
  const base =
    1 +
    0.1 * Math.sin((semana / 52) * Math.PI * 2 - 1.2) +
    (semana >= 44 ? (semana - 43) * 0.085 : 0) +
    (semana >= 18 && semana <= 20 ? 0.22 : 0);
  return 1 + (base - 1) * fuerza;
}

/** Afinidad de una colección con un estado y una cadena. */
function afinidad(col: Coleccion, est: Estado, cad: Cadena) {
  let a = 1;
  if (col.segmento === "Alta gama") a *= Math.pow(est.poder, 2.4);
  else if (col.segmento === "Premium") a *= Math.pow(est.poder, 1.5);
  else if (col.segmento === "Medio") a *= Math.pow(est.poder, 0.6);
  else a *= Math.pow(est.poder, 0.2);

  if (col.segmento === "Alta gama" && cad.id === "SAN") a *= 0.18;
  if (col.segmento === "Alta gama" && cad.id === "PDH") a *= 1.75;
  if (col.segmento === "Acceso" && cad.id === "PDH") a *= 0.55;
  if (col.segmento === "Acceso" && cad.id === "SAN") a *= 1.3;
  if (col.id === "TSU") a *= 0.85 + est.turismo * 0.45;
  if (col.id === "CTL" && cad.id === "LIV") a *= 1.2;
  return a;
}

/**
 * Qué modelos tiene surtidos cada sucursal.
 *
 * Primero decide qué colecciones entran por formato y plaza, y después qué
 * referencias de cada colección. Una tienda chica no trae los cuatro modelos
 * de Tsuyosa: trae los que más rotan.
 */
function surtido(suc: Sucursal, rnd: () => number): { col: Coleccion; mod: Modelo }[] {
  const cad = cadenaPorId(suc.cadenaId);
  const est = estadoPorId(suc.estadoId);
  const cols = COLECCIONES.filter((col) => {
    if (col.id === "TCZ") return cad.id === "PDH" && est.poder > 1.15;
    if (col.id === "SAT") return cad.id === "PDH" || (cad.id === "LIV" && suc.fuerza > 1.2);
    if (col.segmento === "Alta gama" && cad.id === "SAN") return false;
    if (col.segmento === "Alta gama") return suc.fuerza > 0.75 || rnd() < 0.3;
    return rnd() > 0.06;
  });

  const salida: { col: Coleccion; mod: Modelo }[] = [];
  for (const col of cols) {
    const mods = modelosDe(col.id);
    const cuantos =
      col.segmento === "Alta gama"
        ? Math.max(1, Math.round(mods.length * Math.min(1, suc.fuerza * 0.62)))
        : Math.max(1, Math.round(mods.length * Math.min(1, 0.45 + suc.fuerza * 0.45)));
    for (const mod of mods.slice(0, cuantos)) salida.push({ col, mod });
  }
  return salida;
}

/**
 * Cuánto creció cada colección contra el año pasado.
 *
 * El rango es el del canal departamental de verdad, no el de una
 * presentación: la categoría crece alrededor de tres puntos al año y lo que
 * se mueve es el mix. Una colección puede caer ocho puntos mientras otra
 * sube catorce, y el agregado apenas se despega del tres por ciento. Un BI
 * que pinta crecimientos de veinte puntos no se le cree a un director que
 * lleva quince años en el ramo.
 *
 * Determinista por id: la misma colección crece lo mismo en cada apertura.
 */
const DERIVAS = new Map<string, number>();
function derivaColeccion(id: string): number {
  const hay = DERIVAS.get(id);
  if (hay !== undefined) return hay;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const v = 0.9 + mulberry32(SEMILLA + h)() * 0.22;
  DERIVAS.set(id, v);
  return v;
}

export function generar(): Dataset {
  const factorAnual = new Map<string, number>();
  const rnd = mulberry32(SEMILLA);
  const combos: Combo[] = [];

  for (const suc of SUCURSALES) {
    const cad = cadenaPorId(suc.cadenaId);
    const est = estadoPorId(suc.estadoId);
    const nueva = suc.apertura > 0;

    for (const { col, mod } of surtido(suc, rnd)) {
      const af = afinidad(col, est, cad);
      // El peso reparte la velocidad de la colección entre sus modelos. El
      // factor compensa que una tienda rara vez trae el surtido completo, sin
      // inflar el total nacional: la colección entera sigue valiendo lo mismo.
      const base =
        col.velocidad * mod.peso * 1.1 * suc.fuerza * af * (0.78 + rnd() * 0.44);
      const precio = Math.round(col.precio * mod.precioRel);
      const costo = Math.round(precio * (1 - col.margen));

      // Historia semanal
      const hist: number[] = [];
      for (let i = 0; i < PARAMS.historia; i++) {
        const semana = CORTE.semana - (PARAMS.historia - 1 - i);
        if (nueva && semana < suc.apertura) {
          hist.push(0);
          continue;
        }
        const e = estacional(semana, col.estacionalidad - 1);
        hist.push(Math.max(0, base * e * (0.72 + rnd() * 0.58)));
      }

      // Promedio de la ventana, sin contar semanas previas a la apertura
      const ventana = hist.slice(-PARAMS.ventana);
      const validas = nueva
        ? ventana.filter((_, i) => CORTE.semana - (PARAMS.ventana - 1 - i) >= suc.apertura)
        : ventana;
      const so = validas.length
        ? validas.reduce((a, b) => a + b, 0) / validas.length
        : 0;

      // El año pasado. El crecimiento tiene dos capas: una deriva propia de
      // la colección y el ruido de cada tienda. Así hay colecciones que caen
      // completas y otras que vuelan, que es como se comporta el negocio de
      // verdad: un promedio nacional sano esconde la colección que se está
      // muriendo, y esa es justamente la lectura que importa.
      const crecimiento = derivaColeccion(col.id) * (0.85 + rnd() * 0.3);
      factorAnual.set(`${suc.clave}|${mod.sku}`, suc.apertura > 0 ? 0 : crecimiento);
      const soAnt = 0; // se calcula abajo, cuando las situaciones ya se aplicaron

      // Inventario: semanas de cobertura objetivo por cadena, con dispersión
      const objetivoSemanas = cad.umbralCadena * (0.6 + rnd() * 0.95);
      let inv = Math.round(so * objetivoSemanas);
      let edad = Math.round(20 + objetivoSemanas * 7 * (0.7 + rnd() * 0.7));
      let tr = rnd() < 0.22 ? Math.round(1 + rnd() * 6) : 0;

      combos.push({
        id: `${suc.clave}|${mod.sku}`,
        sucursal: suc,
        coleccion: col,
        modelo: mod,
        precio,
        costo,
        inv,
        tr,
        so,
        soAnt,
        hist,
        hin: [],
        invAnt: 0,
        soPrev: 0,
        cobAnt: 0,
        excAnt: 0,
        capitalAnt: 0,
        perdidaAnt: 0,
        claseAnt: "sano",
        edad,
        cob: 0,
        objetivo: 0,
        sug: 0,
        exc: 0,
        capital: 0,
        perdida: 0,
        clase: "sano",
        impacto: 0,
      });
    }
  }

  aplicarSituaciones(combos, mulberry32(SEMILLA + 7));

  /* El año anterior se calcula hasta aquí, después de las situaciones. Si se
     calculara antes, una tienda a la que la situación le mueve el inventario
     o el desplazamiento saldría creciendo cincuenta puntos contra sí misma,
     que es ruido, no crecimiento. El crecimiento lo decide la colección. */
  for (const c of combos) {
    const f = factorAnual.get(c.id) ?? 0;
    c.soAnt = f > 0 ? c.so / f : 0;
  }

  const serie = construirSerie(combos);
  repartirSellIn(combos, serie);

  for (const c of combos) derivar(c);

  return {
    combos,
    serie,
    cadenas: CADENAS,
    colecciones: COLECCIONES,
    estados: ESTADOS,
    sucursales: SUCURSALES,
  };
}

/* ------------------------------------------------------------------ *
 * Inyección de las situaciones narrables
 * ------------------------------------------------------------------ */

function aplicarSituaciones(combos: Combo[], rnd: () => number) {
  const busca = (pred: (c: Combo) => boolean) => combos.filter(pred);

  // 1. Alta gama estancada en Nuevo León: toda la gama alta de la plaza
  for (const c of busca(
    (c) =>
      c.sucursal.estadoId === "NLE" &&
      (c.coleccion.segmento === "Alta gama" || c.coleccion.id === "PRO")
  )) {
    c.inv = Math.max(14, Math.round(c.so * (27 + rnd() * 11)));
    c.edad = Math.round(230 + rnd() * 140);
    c.tr = rnd() < 0.5 ? Math.round(2 + rnd() * 4) : 0;
  }
  // y el resto del surtido regiomontano, por encima del umbral sin llegar a crítico
  for (const c of busca(
    (c) => c.sucursal.estadoId === "NLE" && c.coleccion.segmento !== "Alta gama"
  )) {
    if (c.so > 0.05) c.inv = Math.round(c.so * (16 + rnd() * 6));
  }

  // 2. Tsuyosa agotada en plazas turísticas
  for (const c of busca(
    (c) =>
      c.coleccion.id === "TSU" &&
      ["ROO", "BCS", "SIN", "YUC"].includes(c.sucursal.estadoId)
  )) {
    c.so = c.so * 1.75;
    c.hist = c.hist.map((h, i) => h * (1.4 + i * 0.05));
    c.inv = 0;
    c.tr = rnd() < 0.4 ? Math.round(2 + rnd() * 5) : 0;
    c.edad = 0;
  }

  // 2b. Eco-Drive agotado en las tiendas de más tráfico: el volumen también quiebra
  for (const c of busca(
    (c) =>
      c.coleccion.id === "ECO" &&
      c.sucursal.fuerza > 1.05 &&
      ["CMX", "MEX", "JAL", "ROO", "BCN"].includes(c.sucursal.estadoId)
  )) {
    if (rnd() < 0.62) {
      c.inv = 0;
      c.tr = rnd() < 0.5 ? Math.round(3 + rnd() * 8) : 0;
      c.edad = 0;
      c.so = c.so * 1.2;
    }
  }

  // 3. Alta gama colocada donde no hay ticket
  for (const c of busca(
    (c) =>
      c.coleccion.segmento === "Alta gama" &&
      ["OAX", "CHP", "TAB", "MIC", "HID"].includes(c.sucursal.estadoId)
  )) {
    c.so = c.so * 0.04;
    c.hist = c.hist.map(() => 0);
    c.inv = Math.max(2, Math.round(2 + rnd() * 4));
    c.edad = Math.round(300 + rnd() * 180);
  }

  // 4. Sobra en Jalisco, falta en Querétaro — misma cadena, misma colección
  for (const c of busca(
    (c) =>
      c.sucursal.estadoId === "JAL" &&
      c.sucursal.cadenaId === "LIV" &&
      ["TSU", "ECO", "AXI"].includes(c.coleccion.id)
  )) {
    c.inv = Math.round(c.so * (24 + rnd() * 8));
    c.edad = Math.round(150 + rnd() * 70);
  }
  for (const c of busca(
    (c) =>
      c.sucursal.estadoId === "QUE" &&
      c.sucursal.cadenaId === "LIV" &&
      ["TSU", "ECO", "AXI"].includes(c.coleccion.id)
  )) {
    c.inv = 0;
    c.tr = 0;
    c.edad = 0;
    c.so = c.so * 1.25;
  }

  // 6. Pico de Citizen L en el cierre de año, sin inventario que lo acompañe
  for (const c of busca((c) => c.coleccion.id === "CTL")) {
    c.hist = c.hist.map((h, i) => h * (i >= PARAMS.historia - 3 ? 1.9 + i * 0.05 : 1));
    const ventana = c.hist.slice(-PARAMS.ventana);
    c.so = ventana.reduce((a, b) => a + b, 0) / ventana.length;
    c.inv = Math.round(c.inv * (rnd() < 0.45 ? 0.1 : 0.5));
  }

  // 7. Querétaro y Aguascalientes operando en rango
  for (const c of busca(
    (c) =>
      ["QUE", "AGU"].includes(c.sucursal.estadoId) &&
      !(c.sucursal.cadenaId === "LIV" && ["TSU", "ECO", "AXI"].includes(c.coleccion.id))
  )) {
    if (c.so > 0.05) {
      c.inv = Math.round(c.so * (6 + rnd() * 5));
      c.edad = Math.round(45 + rnd() * 60);
    }
  }

  // 8. Corso sin rotar en Sears
  for (const c of busca(
    (c) => c.coleccion.id === "COR" && c.sucursal.cadenaId === "SEA"
  )) {
    c.edad = Math.round(380 + rnd() * 160);
    c.inv = Math.round(c.inv * 1.65);
    c.so = c.so * 0.55;
  }

  // 9. Tienda nueva: sin historia suficiente
  for (const c of busca((c) => c.sucursal.apertura > 0)) {
    c.edad = Math.min(c.edad, (CORTE.semana - c.sucursal.apertura) * 7);
  }

  // 5. Tiendas sin reporte: el inventario existe, el desplazamiento se desconoce
  for (const c of busca((c) => !c.sucursal.reporta)) {
    c.so = 0;
    c.hist = c.hist.map(() => 0);
  }
}

/* ------------------------------------------------------------------ *
 * Derivados
 * ------------------------------------------------------------------ */

export function derivar(c: Combo, umbral = PARAMS.umbral) {
  c.cob = c.so > 0.05 ? c.inv / c.so : c.inv > 0 ? 99 : 0;
  c.objetivo = Math.round((c.so * PARAMS.diasObjetivo) / 7);
  c.sug = Math.max(0, c.objetivo - c.inv - c.tr);

  // Una tienda que no entrega sell-out no tiene excedente calculable: sin
  // denominador no hay cobertura, y declarar un excedente sería inventarlo.
  if (!c.sucursal.reporta) {
    c.exc = 0;
    c.capital = 0;
    c.perdida = 0;
    c.sug = 0;
    c.clase = "sano";
    c.impacto = 0;
    c.cobAnt = 0;
    c.excAnt = 0;
    c.capitalAnt = 0;
    c.perdidaAnt = 0;
    c.claseAnt = "sano";
    return c;
  }

  c.exc = Math.max(0, Math.round(c.inv - c.so * umbral));
  c.capital = Math.round(c.exc * c.costo);
  c.perdida = c.inv === 0 && c.so > 0.15 ? c.so * c.precio : 0;
  c.clase = clasificar(c, umbral);
  c.impacto = Math.round(c.capital + c.perdida * 4);

  // El corte anterior, con las mismas reglas y el mismo umbral que el actual.
  c.cobAnt = c.soPrev > 0.05 ? c.invAnt / c.soPrev : c.invAnt > 0 ? 99 : 0;
  c.excAnt = Math.max(0, Math.round(c.invAnt - c.soPrev * umbral));
  c.capitalAnt = Math.round(c.excAnt * c.costo);
  c.perdidaAnt = c.invAnt === 0 && c.soPrev > 0.15 ? c.soPrev * c.precio : 0;
  c.claseAnt =
    c.cobAnt < PARAMS.coberturaMinima && c.soPrev > 0.15
      ? "quiebre"
      : c.cobAnt <= umbral
        ? "sano"
        : c.cobAnt <= umbral * PARAMS.factorCritico
          ? "alto"
          : "saturado";
  return c;
}

/* ------------------------------------------------------------------ *
 * Serie nacional sell-in contra sell-out
 * ------------------------------------------------------------------ */

function construirSerie(combos: Combo[]): SemanaSerie[] {
  const rnd = mulberry32(SEMILLA + 31);
  const serie: SemanaSerie[] = [];
  const invTotal = combos.reduce((a, c) => a + c.inv, 0);

  for (let i = 0; i < PARAMS.historia; i++) {
    const semana = CORTE.semana - (PARAMS.historia - 1 - i);
    const sellOut = Math.round(
      combos.reduce((a, c) => a + (c.hist[i] ?? 0), 0)
    );
    // Resurtido de cierre de mes: cada cuarta semana el sell-in se dispara
    const cierre = (semana + 1) % 4 === 0;
    const factor = cierre ? 2.55 + rnd() * 0.5 : 0.66 + rnd() * 0.22;
    serie.push({
      semana,
      etiqueta: `S${semana}`,
      sellIn: Math.round(sellOut * factor),
      sellOut,
      inventario: Math.round(invTotal * (0.86 + i * 0.013)),
    });
  }
  return serie;
}

/**
 * El sell-in de cada tienda y modelo.
 *
 * La serie nacional ya dice cuánto se resurtió cada semana. Aquí se reparte
 * entre las combinaciones con una regla que cierra con el inventario: lo que
 * entró a una tienda en doce semanas es lo que vendió más lo que le creció la
 * existencia. La existencia de hoy creció la misma proporción en todas, la
 * que hace que el total nacional cuadre al centavo con la serie.
 *
 *   sell-in de la combinación = su sell-out de 12 semanas + beta × su existencia
 *   beta = (sell-in nacional − sell-out nacional) ÷ existencia nacional
 *
 * De ahí sale también el corte anterior: la existencia de hace una semana es
 * la de hoy, menos lo que entró esta semana, más lo que se vendió.
 */
function repartirSellIn(combos: Combo[], serie: SemanaSerie[]) {
  const n = PARAMS.historia;
  const totalIn = serie.reduce((a, s) => a + s.sellIn, 0);
  const totalOut = combos.reduce((a, c) => a + c.hist.reduce((x, y) => x + y, 0), 0);
  const totalInv = combos.reduce((a, c) => a + c.inv, 0);
  const beta = totalInv > 0 ? Math.max(0, (totalIn - totalOut) / totalInv) : 0;
  const forma = serie.map((s) => (totalIn > 0 ? s.sellIn / totalIn : 1 / n));

  for (const c of combos) {
    const out12 = c.hist.reduce((x, y) => x + y, 0);
    const in12 = out12 + beta * c.inv;
    c.hin = forma.map((f) => in12 * f);
    c.invAnt = Math.max(0, Math.round(c.inv - c.hin[n - 1] + c.hist[n - 1]));
    // Un quiebre rara vez nace el mismo lunes: la mayoría de las combinaciones
    // que hoy están en cero ya lo estaban la semana pasada, vendiendo lo poco
    // que les llegaba. Se decide por combinación, siempre igual.
    if (c.inv === 0 && c.invAnt > 0 && c.invAnt <= 3) {
      let h = 0;
      for (let i = 0; i < c.id.length; i++) h = (h * 31 + c.id.charCodeAt(i)) >>> 0;
      if (mulberry32(SEMILLA + h)() < 0.85) c.invAnt = 0;
    }
    const v = PARAMS.ventana;
    const hoy = c.hist.slice(n - v).reduce((x, y) => x + y, 0);
    const antes = c.hist.slice(n - v - 1, n - 1).reduce((x, y) => x + y, 0);
    c.soPrev = hoy > 0.01 ? c.so * (antes / hoy) : c.so;
  }
}

