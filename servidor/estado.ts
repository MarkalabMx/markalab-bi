/**
 * SOLO SERVIDOR. De lo que manda el navegador (qué filtros están puestos, qué
 * supuestos se movieron) al corte ya calculado.
 *
 * El navegador no manda datos ni cifras: manda el estado de sus controles. Aquí
 * se limpia, se acota a valores permitidos y con eso se calcula todo.
 */

import { CADENAS, COLECCIONES, ESTADOS, MARCAS, MODELOS, SUCURSALES, GENEROS, MATERIALES, CIUDADES } from "@/lib/catalog";
import {
  PARAMS, filtrar, indicadores, periodoDe, PRIMER_DIA, ULTIMO_DIA,
  type Combo, type Dataset, type Filtro, type Indicadores, type Periodo,
} from "@/lib/engine";
import { ESCENARIOS_BASE, CAMPOS_SUPUESTO, type Escenario, type Supuestos } from "@/lib/plan";
import type { Decision } from "@/lib/store";
import { generar, derivar } from "./motor";

export const UMBRALES = [8, 10, 12, 14, 16];

export type Estado = { filtro: Filtro; escenarios: Escenario[]; escenarioId: string; bitacora: Decision[] };
export type Base = { vista: Combo[]; data: Dataset; ind: Indicadores; filtro: Filtro; periodo: Periodo };

/* --- el corte, una vez por umbral ---------------------------------------- */
let origen: Dataset | null = null;
const porUmbral = new Map<number, Dataset>();

export function corteDe(umbral: number): Dataset {
  const u = UMBRALES.includes(umbral) ? umbral : PARAMS.umbral;
  const hay = porUmbral.get(u);
  if (hay) return hay;
  if (!origen) origen = generar();
  const d: Dataset = { ...origen, combos: origen.combos.map((c) => derivar({ ...c }, u)) };
  porUmbral.set(u, d);
  return d;
}

/* --- limpiar lo que llega ------------------------------------------------- */
const uno = (v: unknown, validos: readonly string[]) => (typeof v === "string" && validos.includes(v) ? v : "");
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const fecha = (v: unknown) =>
  typeof v === "string" && FECHA.test(v) && v >= PRIMER_DIA && v <= ULTIMO_DIA ? v : undefined;
const texto = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").slice(0, n) : "");

const ID_ESTADOS = ESTADOS.map((e) => e.id);
const ID_CADENAS = CADENAS.map((c) => c.id);
const ID_MARCAS = MARCAS.map((m) => m.id);
const ID_COLECCIONES = COLECCIONES.map((c) => c.id);
const SKUS = MODELOS.map((m) => m.sku);
const CIUDADES_OK = Array.from(new Set(SUCURSALES.map((s) => s.ciudad).concat(CIUDADES as unknown as string[]).filter((x) => typeof x === "string")));

export function filtroDe(v: unknown): Filtro {
  const f = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const umbral = UMBRALES.includes(Number(f.umbral)) ? Number(f.umbral) : PARAMS.umbral;
  let desde = fecha(f.desde);
  let hasta = fecha(f.hasta);
  if (desde && hasta && desde > hasta) [desde, hasta] = [hasta, desde];
  return {
    estado: uno(f.estado, ID_ESTADOS),
    ciudad: uno(f.ciudad, CIUDADES_OK),
    cadena: uno(f.cadena, ID_CADENAS),
    marca: uno(f.marca, ID_MARCAS),
    coleccion: uno(f.coleccion, ID_COLECCIONES),
    modelo: uno(f.modelo, SKUS),
    genero: uno(f.genero, GENEROS as readonly string[]),
    material: uno(f.material, MATERIALES as readonly string[]),
    umbral,
    desde,
    hasta,
  };
}

/** Los escenarios son los de la casa; del navegador solo se aceptan los números, dentro de su rango. */
export function escenariosDe(v: unknown): Escenario[] {
  const dados = Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  return ESCENARIOS_BASE.map((base) => {
    const d = dados.find((x) => x && x.id === base.id);
    if (!d || base.bloqueado) return { ...base, supuestos: { ...base.supuestos } };
    const s = (d.supuestos && typeof d.supuestos === "object" ? d.supuestos : {}) as Record<string, unknown>;
    const supuestos = { ...base.supuestos } as Supuestos;
    for (const c of CAMPOS_SUPUESTO) {
      const n = Number(s[c.k]);
      if (Number.isFinite(n)) supuestos[c.k] = Math.min(c.max, Math.max(c.min, n));
    }
    return { ...base, supuestos };
  });
}

export function bitacoraDe(v: unknown): Decision[] {
  if (!Array.isArray(v)) return [];
  const ACC = ["aceptada", "descartada", "pospuesta"];
  return v.slice(0, 60).flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const d = x as Record<string, unknown>;
    if (!ACC.includes(String(d.accion))) return [];
    return [{
      alertaId: texto(d.alertaId, 60),
      titulo: texto(d.titulo, 160),
      accion: d.accion as Decision["accion"],
      motivo: d.motivo ? texto(d.motivo, 200) : undefined,
      valor: Number.isFinite(Number(d.valor)) ? Number(d.valor) : 0,
      sello: Number.isFinite(Number(d.sello)) ? Number(d.sello) : 0,
    }];
  });
}

export function estadoDe(v: unknown): Estado {
  const e = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const escenarios = escenariosDe(e.escenarios);
  const id = typeof e.escenarioId === "string" && escenarios.some((x) => x.id === e.escenarioId) ? e.escenarioId : "base";
  return { filtro: filtroDe(e.filtro), escenarios, escenarioId: id, bitacora: bitacoraDe(e.bitacora) };
}

export function baseDe(filtro: Filtro): Base {
  const data = corteDe(filtro.umbral);
  const vista = filtrar(data.combos, filtro);
  const periodo = periodoDe(filtro);
  return { vista, data, ind: indicadores(vista, periodo), filtro, periodo };
}

/* --- el corte, como viaja al navegador ----------------------------------- */
const CAMPOS = [
  "precio", "costo", "inv", "tr", "so", "soAnt", "invAnt", "soPrev", "cobAnt", "excAnt", "capitalAnt", "perdidaAnt",
  "edad", "cob", "objetivo", "sug", "exc", "capital", "perdida", "impacto",
] as const;

export function empacar(d: Dataset) {
  return {
    campos: CAMPOS,
    combos: d.combos.map((c) => [
      c.id, c.sucursal.clave, c.coleccion.id, c.modelo.sku, c.clase, c.claseAnt, c.hist, c.hin,
      ...CAMPOS.map((k) => c[k]),
    ]),
    serie: d.serie,
  };
}
