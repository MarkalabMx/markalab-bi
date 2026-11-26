"use client";

/**
 * Argos, del lado del navegador.
 *
 * Aquí no se calcula nada: la pregunta viaja al servidor junto con el estado
 * de los controles, y regresa la respuesta. El cálculo sobre el corte, los
 * hallazgos y la llamada al modelo ocurren allá.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useBI } from "./store";
import { CORTE } from "./engine";
import { pedir } from "./servidor";
import type { TipoRespuesta } from "./copiloto";

export type Fuente = "modelo" | "calculo";
export type Turno = { de: "agente" | "usuario"; texto: string; fuente?: Fuente; ms?: number; tipo?: TipoRespuesta };
export type Contestacion = { texto: string; fuente: Fuente; ms: number; tipo?: TipoRespuesta };

/* Lo que se sabe del modelo se guarda fuera de React: es un hecho del
   ambiente, no de un componente, y los tres puntos de entrada lo comparten. */
let camino: "directo" | "n8n" | null | undefined;

type Contestado = Contestacion & { hilo?: unknown };

export function useArgos() {
  const { hallazgos, controles } = useBI();
  const [modelo, setModelo] = useState<"directo" | "n8n" | null>(camino ?? null);
  const hilo = useRef<unknown>(undefined);

  useEffect(() => {
    if (camino !== undefined) return;
    pedir<{ modelo?: "directo" | "n8n" | null }>("/api/copiloto")
      .then((d) => {
        camino = d.modelo ?? null;
        setModelo(camino ?? null);
      })
      .catch(() => {
        camino = null;
      });
  }, []);

  const preguntar = useCallback(
    async (
      pregunta: string,
      extra?: { pantalla?: { clave: string; titulo: string }; historial?: Turno[]; sesion?: string }
    ): Promise<Contestacion> => {
      try {
        const d = await pedir<Contestado>("/api/copiloto", {
          pregunta,
          estado: controles,
          hilo: hilo.current,
          pantalla: extra?.pantalla,
          sesion: extra?.sesion,
          historial: (extra?.historial ?? []).slice(-6).map((t) => ({ de: t.de, texto: t.texto })),
        });
        if (d.hilo) hilo.current = d.hilo;
        return { texto: d.texto, fuente: d.fuente, ms: d.ms, tipo: d.tipo };
      } catch {
        return { texto: "No pude consultar el corte en este momento. Vuelve a intentarlo.", fuente: "calculo", ms: 0 };
      }
    },
    [controles]
  );

  return { preguntar, hallazgos, modelo };
}

/** El pie de cada respuesta: de dónde salió, sin tecnicismos. */
export function pieDe(t: { fuente?: Fuente; ms?: number; tipo?: TipoRespuesta }): string {
  if (t.fuente === "modelo") return `Argos · ${((t.ms ?? 0) / 1000).toFixed(1)} s`;
  // Solo lo que es una cifra lleva sello de cálculo. Un saludo o un "eso no
  // me toca" no se calculó sobre nada.
  if (t.tipo === "dato" || t.tipo === "prioridad") return `Calculado sobre el corte ${CORTE.etiqueta}`;
  return "";
}
