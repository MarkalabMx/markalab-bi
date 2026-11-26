/**
 * Planeación: los escenarios y sus supuestos, y la forma de lo que el
 * servidor devuelve. El cálculo no está aquí.
 */

import type { Combo } from "./engine";

/* ------------------------------------------------------------------ *
 * Supuestos
 * ------------------------------------------------------------------ */

export type Supuestos = {
  /** Crecimiento de volumen contra la corrida actual, en puntos porcentuales. */
  crecimiento: number;
  /** Movimiento de precio de lista, en puntos porcentuales. */
  precio: number;
  /** Movimiento del costo de producto, en puntos porcentuales. */
  costo: number;
  /** Elasticidad precio-demanda. 1.0 = un punto de precio cuesta un punto de volumen. */
  elasticidad: number;
  /** Nivel de servicio objetivo: qué parte de los quiebres se evita. */
  servicio: number;
  /** Inversión anual en mercadotecnia, en millones de pesos. */
  mercadotecnia: number;
  /** Días de inventario objetivo en el canal. */
  diasObjetivo: number;
  /** Gasto operativo fijo anual, en millones de pesos. */
  gastoFijo: number;
  /** Gasto operativo variable como porcentaje del ingreso. */
  gastoVariable: number;
};

export type Escenario = {
  id: string;
  nombre: string;
  descripcion: string;
  color: string;
  /** Un escenario bloqueado no se edita: es la referencia contra la que se compara. */
  bloqueado: boolean;
  supuestos: Supuestos;
};

const BASE: Supuestos = {
  crecimiento: 0,
  precio: 0,
  costo: 0,
  elasticidad: 1.1,
  servicio: 0,
  mercadotecnia: 28,
  diasObjetivo: 56,
  gastoFijo: 98,
  gastoVariable: 9.5,
};

export const ESCENARIOS_BASE: Escenario[] = [
  {
    id: "base",
    nombre: "Base",
    descripcion:
      "La corrida actual proyectada doce meses sin cambiar nada. Es el escenario contra el que se mide todo lo demás.",
    color: "var(--ink-2)",
    bloqueado: true,
    supuestos: { ...BASE },
  },
  {
    id: "plan",
    nombre: "Plan 2027",
    descripcion:
      "El presupuesto comprometido: tres puntos y medio de crecimiento, uno y medio de precio y servicio al 40 por ciento. Es el ritmo al que crece la categoría, no una apuesta.",
    color: "var(--s1)",
    bloqueado: true,
    supuestos: {
      ...BASE,
      crecimiento: 3.5,
      precio: 1.5,
      costo: 1.8,
      servicio: 40,
      mercadotecnia: 32,
      diasObjetivo: 51,
    },
  },
  {
    id: "corregido",
    nombre: "Canal corregido",
    descripcion:
      "Lo que pasa si se ataca la saturación: menos días de inventario objetivo, dejar de resurtir donde ya sobra y mejor servicio en las plazas que sí venden. Mismo crecimiento que el plan; lo que cambia es la ejecución.",
    color: "var(--s4)",
    bloqueado: false,
    supuestos: {
      ...BASE,
      crecimiento: 3,
      precio: 1,
      costo: 1.8,
      servicio: 45,
      mercadotecnia: 30,
      diasObjetivo: 44,
    },
  },
  {
    id: "conservador",
    nombre: "Conservador",
    descripcion:
      "Mercado ligeramente a la baja, presión de costo y sin corrección del canal. El piso razonable del año.",
    color: "var(--s2)",
    bloqueado: false,
    supuestos: {
      ...BASE,
      crecimiento: -1.5,
      precio: 0.5,
      costo: 3,
      servicio: 10,
      mercadotecnia: 25,
      diasObjetivo: 61,
    },
  },
  {
    id: "mio",
    nombre: "Mi escenario",
    descripcion:
      "Libre. Mueve cualquier supuesto y observa cómo se propaga hasta EBITDA.",
    color: "var(--s3)",
    bloqueado: false,
    supuestos: { ...BASE },
  },
];

export const CAMPOS_SUPUESTO: {
  k: keyof Supuestos;
  etiqueta: string;
  unidad: string;
  min: number;
  max: number;
  paso: number;
  ayuda: string;
}[] = [
  {
    k: "crecimiento",
    etiqueta: "Crecimiento del sell-in",
    unidad: "%",
    min: -10,
    max: 12,
    paso: 0.5,
    ayuda: "Piezas de sell-in contra el ritmo actual, antes de cualquier efecto de precio.",
  },
  {
    k: "precio",
    etiqueta: "Movimiento de precio",
    unidad: "%",
    min: -6,
    max: 10,
    paso: 0.5,
    ayuda: "Precio de venta a la cadena. Sube el ingreso por pieza y baja el volumen según la elasticidad.",
  },
  {
    k: "costo",
    etiqueta: "Movimiento de costo",
    unidad: "%",
    min: -4,
    max: 12,
    paso: 0.5,
    ayuda: "Costo de producto puesto en almacén. Pega directo al margen sobre sell-in.",
  },
  {
    k: "elasticidad",
    etiqueta: "Elasticidad precio",
    unidad: "×",
    min: 0,
    max: 2.5,
    paso: 0.1,
    ayuda: "Cuántos puntos de volumen cuesta cada punto de precio.",
  },
  {
    k: "servicio",
    etiqueta: "Nivel de servicio",
    unidad: "%",
    min: 0,
    max: 100,
    paso: 5,
    ayuda: "Qué parte de los quiebres se cierra con resurtido. Son piezas de sell-in que hoy no se venden.",
  },
  {
    k: "mercadotecnia",
    etiqueta: "Inversión en mercadotecnia",
    unidad: "M$",
    min: 0,
    max: 100,
    paso: 2,
    ayuda: "Rendimiento decreciente: duplicar la inversión no duplica el volumen.",
  },
  {
    k: "diasObjetivo",
    etiqueta: "Días de inventario objetivo",
    unidad: "días",
    min: 21,
    max: 120,
    paso: 1,
    ayuda: "Menos días liberan capital pero acercan el riesgo de quiebre.",
  },
  {
    k: "gastoFijo",
    etiqueta: "Gasto operativo fijo",
    unidad: "M$",
    min: 60,
    max: 220,
    paso: 2,
    ayuda: "Estructura, nómina y operación que no se mueve con la venta.",
  },
  {
    k: "gastoVariable",
    etiqueta: "Gasto variable sobre ingreso",
    unidad: "%",
    min: 4,
    max: 24,
    paso: 0.5,
    ayuda: "Comisiones, logística y gasto que escala con la facturación.",
  },
];

/* ------------------------------------------------------------------ *
 * Proyección
 * ------------------------------------------------------------------ */

export const MESES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

export type LineaPlan = {
  coleccionId: string;
  nombre: string;
  segmento: string;
  /** Unidades por mes. */
  unidades: number[];
  ingreso: number[];
  costo: number[];
  margen: number[];
  /** Totales del año. */
  totalUnidades: number;
  totalIngreso: number;
  totalCosto: number;
  totalMargen: number;
  margenPct: number;
  precioNeto: number;
};

export type Proyeccion = {
  escenario: Escenario;
  lineas: LineaPlan[];
  /** Totales por mes. */
  unidadesMes: number[];
  ingresoMes: number[];
  costoMes: number[];
  margenMes: number[];
  gastoMes: number[];
  ebitdaMes: number[];
  /** Totales del año. */
  unidades: number;
  ingreso: number;
  costo: number;
  margenBruto: number;
  margenPct: number;
  gastoOperativo: number;
  costoInventario: number;
  ebitda: number;
  ebitdaPct: number;
  /** Capital promedio inmovilizado en el canal. */
  inventarioPromedio: number;
  /** Sell-in recuperado al cerrar quiebres: en pesos y en piezas. */
  recuperado: number;
  recuperadoPzas: number;
  /** Caja liberada por bajar los días de inventario objetivo. */
  cajaLiberada: number;
  /** Por cadena. */
  porCadena: { id: string; nombre: string; ingreso: number; margen: number; unidades: number }[];
};

export type RenglonPL = {
  etiqueta: string;
  valores: number[];
  total: number;
  tipo: "ingreso" | "costo" | "subtotal" | "gasto" | "resultado";
  sangria?: boolean;
};
