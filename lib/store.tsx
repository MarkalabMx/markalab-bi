"use client";

/**
 * Estado global de la plataforma.
 *
 * El conjunto de datos se genera una sola vez en el navegador: el generador es
 * determinista, así que todos ven exactamente las mismas cifras.
 */

import {
  createContext,
  useContext,
  useMemo,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import { pedir } from "./servidor";
import { CADENAS, COLECCIONES, ESTADOS, SUCURSALES, coleccionPorId, modeloPorSku, sucursalPorClave } from "./catalog";
import {
  filtrar,
  indicadores,
  periodoDe,
  PARAMS,
  type Combo,
  type Dataset,
  type Filtro,
  type Indicadores,
  type Periodo,
} from "./engine";
import { ESCENARIOS_BASE, type Escenario, type Proyeccion, type RenglonPL } from "./plan";
import type { Hallazgo } from "./copiloto";

/** Lo que el servidor devuelve de un escenario: su proyección y su estado de resultados. */
export type PlanDe = { p: Proyeccion; pl: RenglonPL[] };
export type Plan = { por: Record<string, PlanDe>; fabrica: Record<string, PlanDe> };
/** El estado de los controles: es lo único que el navegador le manda al servidor. */
export type EstadoControles = { filtro: Filtro; escenarios: Escenario[]; escenarioId: string; bitacora: Decision[] };

type Empacado = { campos: string[]; combos: unknown[][]; serie: Dataset["serie"] };

/** Arma el corte que llega del servidor con la forma que usan las pantallas. */
function desempacar(e: Empacado): Dataset {
  const combos = e.combos.map((f) => {
    const c: Record<string, unknown> = {
      id: f[0],
      sucursal: sucursalPorClave(f[1] as string),
      coleccion: coleccionPorId(f[2] as string),
      modelo: modeloPorSku(f[3] as string),
      clase: f[4],
      claseAnt: f[5],
      hist: f[6],
      hin: f[7],
    };
    e.campos.forEach((k, i) => (c[k] = f[8 + i]));
    return c as unknown as Combo;
  });
  return { combos, serie: e.serie, cadenas: CADENAS, colecciones: COLECCIONES, estados: ESTADOS, sucursales: SUCURSALES };
}

type Ctx = {
  data: Dataset;
  /** Combinaciones tras aplicar los filtros globales. */
  vista: Combo[];
  ind: Indicadores;
  filtro: Filtro;
  setEstado: (v: string) => void;
  setCiudad: (v: string) => void;
  setCadena: (v: string) => void;
  setMarca: (v: string) => void;
  setColeccion: (v: string) => void;
  setGenero: (v: string) => void;
  setMaterial: (v: string) => void;
  setModelo: (v: string) => void;
  setUmbral: (v: number) => void;
  /** El periodo de análisis ya resuelto a días de la historia. */
  periodo: Periodo;
  /** Fechas ISO; las dos vacías regresan a toda la historia cargada. */
  setPeriodo: (desde: string, hasta: string) => void;
  limpiar: () => void;
  /** Escenario de planeación activo. */
  escenarios: Escenario[];
  escenarioId: string;
  setEscenarioId: (v: string) => void;
  actualizarEscenario: (id: string, cambios: Partial<Escenario["supuestos"]>) => void;
  reiniciarEscenario: (id: string) => void;
  tema: "auto" | "light" | "dark";
  setTema: (t: "auto" | "light" | "dark") => void;
  /** Decisiones tomadas sobre alertas: alimenta al copiloto. */
  bitacora: Decision[];
  registrar: (d: Omit<Decision, "sello">) => void;
  /** El umbral que se pidió; `filtro.umbral` es el del corte que ya llegó. */
  umbralPedido: number;
  /** La proyección de cada escenario, calculada en el servidor. Nula mientras llega la primera. */
  plan: Plan | null;
  /** Los hallazgos del corte, calculados en el servidor. */
  hallazgos: Hallazgo[];
  /** Lo que se le manda al servidor en cada petición. */
  controles: EstadoControles;
};

export type Decision = {
  alertaId: string;
  titulo: string;
  accion: "aceptada" | "descartada" | "pospuesta";
  motivo?: string;
  valor: number;
  sello: number;
};

const C = createContext<Ctx | null>(null);

const VACIO: Dataset = { combos: [], serie: [], cadenas: CADENAS, colecciones: COLECCIONES, estados: ESTADOS, sucursales: SUCURSALES };

export function Proveedor({ children }: { children: ReactNode }) {
  /* El corte llega del servidor ya clasificado. Aquí no se genera ni se
     deriva nada: se pide con el umbral puesto y se pinta. */
  const [corte, setCorte] = useState<{ data: Dataset; umbral: number } | null>(null);
  const [cadena, setCadenaRaw] = useState("");
  const [marca, setMarcaRaw] = useState("");
  const [coleccion, setColeccionRaw] = useState("");
  const [genero, setGenero] = useState("");
  const [material, setMaterial] = useState("");
  const [estado, setEstadoRaw] = useState("");
  const [ciudad, setCiudadRaw] = useState("");
  const [modelo, setModelo] = useState("");
  const [umbral, setUmbralRaw] = useState(PARAMS.umbral);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [escenarioId, setEscenarioId] = useState("base");
  const [escenarios, setEscenarios] = useState<Escenario[]>(ESCENARIOS_BASE);
  const [tema, setTemaRaw] = useState<"auto" | "light" | "dark">("auto");
  const [bitacora, setBitacora] = useState<Decision[]>([]);

  // Cambiar el umbral pide el corte otra vez: la reclasificación ocurre en el servidor.
  useEffect(() => {
    let vivo = true;
    pedir<Empacado>(`/api/corte?umbral=${umbral}`)
      .then((e) => vivo && setCorte({ data: desempacar(e), umbral }))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [umbral]);
  const data = corte?.data ?? VACIO;
  const combos = data.combos;
  const umbralPedido = umbral;
  const umbralVigente = corte?.umbral ?? umbral;

  const filtro: Filtro = useMemo(
    () => ({
      estado,
      ciudad,
      cadena,
      marca,
      coleccion,
      modelo,
      genero,
      material,
      umbral: umbralVigente,
      desde: desde || undefined,
      hasta: hasta || undefined,
    }),
    [estado, ciudad, cadena, marca, coleccion, modelo, genero, material, umbralVigente, desde, hasta]
  );
  const periodo = useMemo(() => periodoDe({ desde: desde || undefined, hasta: hasta || undefined }), [desde, hasta]);
  const setPeriodo = useCallback((d: string, h: string) => {
    setDesde(d);
    setHasta(h);
  }, []);

  /* Los filtros son jerárquicos: cambiar el padre limpia al hijo para que
     nunca quede una combinación imposible, como Jalisco + Cancún. */
  const setEstado = useCallback((v: string) => {
    setEstadoRaw(v);
    setCiudadRaw("");
  }, []);
  const setCiudad = useCallback((v: string) => setCiudadRaw(v), []);
  const setCadena = useCallback((v: string) => setCadenaRaw(v), []);
  const setMarca = useCallback((v: string) => {
    setMarcaRaw(v);
    setColeccionRaw("");
    setModelo("");
  }, []);
  const setColeccion = useCallback((v: string) => {
    setColeccionRaw(v);
    setModelo("");
  }, []);

  const vista = useMemo(() => filtrar(combos, filtro), [combos, filtro]);
  const ind = useMemo(() => indicadores(vista, periodo), [vista, periodo]);

  const setUmbral = useCallback((v: number) => setUmbralRaw(v), []);
  const limpiar = useCallback(() => {
    setEstadoRaw("");
    setCiudadRaw("");
    setCadenaRaw("");
    setMarcaRaw("");
    setColeccionRaw("");
    setModelo("");
    setGenero("");
    setMaterial("");
    setDesde("");
    setHasta("");
  }, []);

  const actualizarEscenario = useCallback(
    (id: string, cambios: Partial<Escenario["supuestos"]>) => {
      setEscenarios((prev) =>
        prev.map((e) =>
          e.id === id ? { ...e, supuestos: { ...e.supuestos, ...cambios } } : e
        )
      );
    },
    []
  );

  const reiniciarEscenario = useCallback((id: string) => {
    setEscenarios((prev) =>
      prev.map((e) => {
        const base = ESCENARIOS_BASE.find((b) => b.id === id);
        return e.id === id && base ? { ...base, supuestos: { ...base.supuestos } } : e;
      })
    );
  }, []);

  const registrar = useCallback((d: Omit<Decision, "sello">) => {
    setBitacora((prev) => [{ ...d, sello: Date.now() }, ...prev].slice(0, 60));
  }, []);

  const setTema = useCallback((t: "auto" | "light" | "dark") => {
    setTemaRaw(t);
    try {
      if (t === "auto") document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", t);
      localStorage.setItem("mlbi-tema", t);
    } catch {
      /* almacenamiento bloqueado: el tema sigue el sistema */
    }
  }, []);

  useEffect(() => {
    try {
      const g = localStorage.getItem("mlbi-tema");
      if (g === "light" || g === "dark") {
        setTemaRaw(g);
        document.documentElement.setAttribute("data-theme", g);
      }
    } catch {
      /* sin almacenamiento, el tema sigue el sistema */
    }
  }, []);

  const controles: EstadoControles = useMemo(
    () => ({ filtro, escenarios, escenarioId, bitacora }),
    [filtro, escenarios, escenarioId, bitacora]
  );

  /* El plan y los hallazgos se piden cada vez que cambia algo de lo que
     dependen. Mientras llega la respuesta se sigue viendo la anterior. */
  const [plan, setPlan] = useState<Plan | null>(null);
  const [hallazgos, setHallazgos] = useState<Hallazgo[]>([]);
  useEffect(() => {
    if (!corte) return;
    const ctrl = new AbortController();
    const reloj = setTimeout(() => {
      pedir<Plan>("/api/plan", { estado: { filtro, escenarios } }, ctrl.signal)
        .then(setPlan)
        .catch(() => undefined);
    }, 90);
    return () => {
      clearTimeout(reloj);
      ctrl.abort();
    };
  }, [corte, filtro, escenarios]);
  useEffect(() => {
    if (!corte) return;
    const ctrl = new AbortController();
    const reloj = setTimeout(() => {
      pedir<{ hallazgos: Hallazgo[] }>("/api/hallazgos", { estado: { filtro, bitacora } }, ctrl.signal)
        .then((d) => setHallazgos(d.hallazgos))
        .catch(() => undefined);
    }, 90);
    return () => {
      clearTimeout(reloj);
      ctrl.abort();
    };
  }, [corte, filtro, bitacora]);

  const valor: Ctx = {
    umbralPedido,
    plan,
    hallazgos,
    controles,
    data,
    vista,
    ind,
    filtro,
    setEstado,
    setCiudad,
    setCadena,
    setMarca,
    setColeccion,
    setGenero,
    setMaterial,
    setModelo,
    setUmbral,
    periodo,
    setPeriodo,
    limpiar,
    escenarios,
    escenarioId,
    setEscenarioId,
    actualizarEscenario,
    reiniciarEscenario,
    tema,
    setTema,
    bitacora,
    registrar,
  };

  return (
    <C.Provider value={valor}>
      {corte ? (
        children
      ) : (
        <div className="cargando-corte" role="status">
          <span className="cargando-punto" />
          Cargando el corte
        </div>
      )}
    </C.Provider>
  );
}

export function useBI() {
  const v = useContext(C);
  if (!v) throw new Error("useBI debe usarse dentro de <Proveedor>");
  return v;
}
