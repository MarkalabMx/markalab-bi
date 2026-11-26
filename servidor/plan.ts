/**
 * SOLO SERVIDOR. El modelo del plan: cómo se propaga un supuesto hasta el EBITDA.
 * El navegador manda los supuestos y recibe la proyección ya calculada.
 */

import { COLECCIONES, CADENAS, type Coleccion } from "@/lib/catalog";
import type { Combo } from "@/lib/engine";
import { ESCENARIOS_BASE, type Escenario, type LineaPlan, type Proyeccion, type RenglonPL } from "@/lib/plan";

const BASE = ESCENARIOS_BASE[0].supuestos;

/** Estacionalidad mensual del portafolio: diciembre y mayo mandan. */
const CURVA = [0.74, 0.7, 0.82, 0.88, 1.18, 0.9, 0.86, 0.84, 0.88, 0.96, 1.12, 2.02];

/**
 * Dos supuestos de la demostración, declarados aquí para que se discutan:
 * el margen que la marca gana sobre su precio de venta a la cadena, y el
 * margen medio con el que la cadena marca el precio de lista. Con datos
 * reales, los dos salen de la lista de precios de la marca.
 */
export const MARGEN_MARCA = 0.42;
export const MARGEN_CADENA_MEDIO = 0.417;

/** Precio al que la marca le vende la colección a la cadena. */
export const precioSellIn = (col: Coleccion) => col.precio * (1 - col.margen);

/** Rendimiento decreciente de la inversión en mercadotecnia. */
function efectoMercadotecnia(millones: number, base: number) {
  if (millones <= 0) return 0.94;
  return 1 + 0.085 * Math.log(millones / Math.max(1, base));
}

export function proyectar(
  escenario: Escenario,
  combos: Combo[],
  perdidaSemanal: number,
  capitalParado: number
): Proyeccion {
  const s = escenario.supuestos;

  // Corrida base por colección: el sell-in de las doce semanas cargadas,
  // llevado a un año. Es lo que la marca le está vendiendo hoy a las cadenas.
  const corrida = new Map<string, number>();
  const semanas = Math.max(1, combos[0]?.hin.length ?? 12);
  for (const c of combos) {
    const in12 = c.hin.reduce((a, b) => a + b, 0);
    corrida.set(c.coleccion.id, (corrida.get(c.coleccion.id) ?? 0) + (in12 * 52) / semanas);
  }

  const fPrecio = Math.pow(1 + s.precio / 100, -s.elasticidad);
  const fCrec = 1 + s.crecimiento / 100;
  const fMkt = efectoMercadotecnia(s.mercadotecnia, BASE.mercadotecnia);
  // Días de inventario por debajo de lo razonable empiezan a costar servicio.
  const riesgoDias = s.diasObjetivo < 35 ? 1 - (35 - s.diasObjetivo) * 0.006 : 1;

  const lineas: LineaPlan[] = [];
  const unidadesMes = Array(12).fill(0);
  const ingresoMes = Array(12).fill(0);
  const costoMes = Array(12).fill(0);

  for (const col of COLECCIONES) {
    const anual = corrida.get(col.id) ?? 0;
    if (anual <= 0) continue;

    // El precio del plan es el de venta a la cadena, no el de lista al público.
    const precioNeto = precioSellIn(col) * (1 + s.precio / 100);
    const costoUnit = precioSellIn(col) * (1 - MARGEN_MARCA) * (1 + s.costo / 100);

    const unidades: number[] = [];
    const ingreso: number[] = [];
    const costo: number[] = [];
    const margen: number[] = [];

    for (let m = 0; m < 12; m++) {
      const estac = 1 + (CURVA[m] - 1) * (col.estacionalidad - 1) * 2.1;
      const u = (anual / 12) * estac * fCrec * fPrecio * fMkt * riesgoDias;
      const i = u * precioNeto;
      const k = u * costoUnit;
      unidades.push(u);
      ingreso.push(i);
      costo.push(k);
      margen.push(i - k);
      unidadesMes[m] += u;
      ingresoMes[m] += i;
      costoMes[m] += k;
    }

    const totalIngreso = ingreso.reduce((a, b) => a + b, 0);
    const totalCosto = costo.reduce((a, b) => a + b, 0);
    lineas.push({
      coleccionId: col.id,
      nombre: col.nombre,
      segmento: col.segmento,
      unidades,
      ingreso,
      costo,
      margen,
      totalUnidades: unidades.reduce((a, b) => a + b, 0),
      totalIngreso,
      totalCosto,
      totalMargen: totalIngreso - totalCosto,
      margenPct: totalIngreso > 0 ? ((totalIngreso - totalCosto) / totalIngreso) * 100 : 0,
      precioNeto,
    });
  }

  // Quiebres que se cierran: la venta perdida está medida a precio de lista
  // en la tienda. Lo que la marca recupera es el resurtido de esas piezas, a
  // su precio de venta a la cadena.
  const piezasPerdidas = combos.reduce((a, c) => a + (c.perdida > 0 ? c.so : 0), 0);
  const recuperadoPzas = piezasPerdidas * 52 * (s.servicio / 100);
  const recuperado = perdidaSemanal * 52 * (s.servicio / 100) * (1 - MARGEN_CADENA_MEDIO);
  for (let m = 0; m < 12; m++) {
    const peso = CURVA[m] / CURVA.reduce((a, b) => a + b, 0);
    unidadesMes[m] += recuperadoPzas * peso;
    ingresoMes[m] += recuperado * peso;
    costoMes[m] += recuperado * (1 - MARGEN_MARCA) * peso;
  }

  const ingreso = ingresoMes.reduce((a, b) => a + b, 0);
  const costo = costoMes.reduce((a, b) => a + b, 0);
  const margenBruto = ingreso - costo;

  // Inventario promedio implícito en los días objetivo
  const inventarioPromedio = (costo / 365) * s.diasObjetivo;
  const costoInventario = inventarioPromedio * 0.18;

  // Caja que se libera al bajar los días de inventario objetivo. Lo que ya
  // está en la tienda es de la cadena: la marca solo controla lo que resurte.
  const cajaLiberada = (costo / 365) * (BASE.diasObjetivo - s.diasObjetivo);

  const gastoOperativo =
    s.gastoFijo * 1e6 + ingreso * (s.gastoVariable / 100) + s.mercadotecnia * 1e6;

  const margenMes: number[] = [];
  const gastoMes: number[] = [];
  const ebitdaMes: number[] = [];
  for (let m = 0; m < 12; m++) {
    const mg = ingresoMes[m] - costoMes[m];
    const gs =
      (s.gastoFijo * 1e6) / 12 +
      ingresoMes[m] * (s.gastoVariable / 100) +
      (s.mercadotecnia * 1e6) / 12 +
      costoInventario / 12;
    margenMes.push(mg);
    gastoMes.push(gs);
    ebitdaMes.push(mg - gs);
  }

  const ebitda = margenBruto - gastoOperativo - costoInventario;

  // Reparto por cadena, con el peso que cada una tiene en el sell-in actual
  const pesoCadena = new Map<string, number>();
  let totalPeso = 0;
  for (const c of combos) {
    const v = c.hin.reduce((a, b) => a + b, 0) * c.costo;
    pesoCadena.set(c.sucursal.cadenaId, (pesoCadena.get(c.sucursal.cadenaId) ?? 0) + v);
    totalPeso += v;
  }
  const porCadena = CADENAS.map((cd) => {
    const p = totalPeso > 0 ? (pesoCadena.get(cd.id) ?? 0) / totalPeso : 0;
    return {
      id: cd.id,
      nombre: cd.nombre,
      ingreso: ingreso * p,
      margen: margenBruto * p,
      unidades: (lineas.reduce((a, l) => a + l.totalUnidades, 0) + recuperadoPzas) * p,
    };
  }).filter((c) => c.ingreso > 0);

  return {
    escenario,
    lineas: lineas.sort((a, b) => b.totalIngreso - a.totalIngreso),
    unidadesMes,
    ingresoMes,
    costoMes,
    margenMes,
    gastoMes,
    ebitdaMes,
    unidades: lineas.reduce((a, l) => a + l.totalUnidades, 0) + recuperadoPzas,
    ingreso,
    costo,
    margenBruto,
    margenPct: ingreso > 0 ? (margenBruto / ingreso) * 100 : 0,
    gastoOperativo,
    costoInventario,
    ebitda,
    ebitdaPct: ingreso > 0 ? (ebitda / ingreso) * 100 : 0,
    inventarioPromedio,
    recuperado,
    recuperadoPzas,
    cajaLiberada,
    porCadena,
  };
}

/** Renglones del estado de resultados, en el orden en que se leen. */
export function estadoResultados(p: Proyeccion): RenglonPL[] {
  const q = (arr: number[]) => [0, 1, 2, 3].map((i) => arr.slice(i * 3, i * 3 + 3).reduce((a, b) => a + b, 0));
  const s = p.escenario.supuestos;
  const fijoQ = Array(4).fill((s.gastoFijo * 1e6) / 4);
  const mktQ = Array(4).fill((s.mercadotecnia * 1e6) / 4);
  const varQ = q(p.ingresoMes).map((v) => v * (s.gastoVariable / 100));
  const invQ = Array(4).fill(p.costoInventario / 4);

  const ingresoQ = q(p.ingresoMes);
  const costoQ = q(p.costoMes);
  const margenQ = ingresoQ.map((v, i) => v - costoQ[i]);
  const gastoQ = fijoQ.map((v, i) => v + mktQ[i] + varQ[i] + invQ[i]);
  const ebitdaQ = margenQ.map((v, i) => v - gastoQ[i]);

  const fila = (
    etiqueta: string,
    valores: number[],
    tipo: RenglonPL["tipo"],
    sangria = false
  ): RenglonPL => ({
    etiqueta,
    valores,
    total: valores.reduce((a, b) => a + b, 0),
    tipo,
    sangria,
  });

  return [
    fila("Ingreso por sell-in", ingresoQ, "ingreso"),
    fila("Costo del producto", costoQ, "costo", true),
    fila("Margen sobre sell-in", margenQ, "subtotal"),
    fila("Gasto fijo de operación", fijoQ, "gasto", true),
    fila("Gasto variable", varQ, "gasto", true),
    fila("Mercadotecnia", mktQ, "gasto", true),
    fila("Costo financiero del inventario", invQ, "gasto", true),
    fila("Gasto operativo total", gastoQ, "subtotal"),
    fila("EBITDA", ebitdaQ, "resultado"),
  ];
}

export const coleccionDePlan = (id: string): Coleccion | undefined =>
  COLECCIONES.find((c) => c.id === id);
