/**
 * Copiloto: la forma de un hallazgo. Las reglas que los producen corren en el
 * servidor.
 */

import type { Decision } from "./store";

export type Severidad = "critica" | "alta" | "media" | "oportunidad";

export type Hallazgo = {
  id: string;
  severidad: Severidad;
  titulo: string;
  /** Lo que pasa, en una frase. */
  cuerpo: string;
  /** La acción concreta. */
  accion: string;
  /** Qué regla lo disparó y con qué números. Es la explicabilidad. */
  /** Solo existe en el servidor: al navegador no viaja. */
  regla?: string;
  /** Impacto en pesos. */
  valor: number;
  /** Las piezas detrás de ese monto, cuando el hallazgo se mide en piezas. */
  piezas?: number;
  /** Unidad de lo que se gana o se deja de perder. */
  unidad: "recuperable" | "liberable" | "en riesgo";
  area: "Inventario" | "Logística" | "Comercial" | "Datos" | "Planeación";
};

export const ETIQUETA_SEVERIDAD: Record<Severidad, string> = {
  critica: "Crítica",
  alta: "Alta",
  media: "Media",
  oportunidad: "Oportunidad",
};

/** Qué clase de respuesta dio Argos. */
export type TipoRespuesta =
  /** Una cifra calculada sobre el corte. */
  | "dato"
  /** Una explicación de cómo funciona una regla o una medida. */
  | "concepto"
  /** Las prioridades, armadas con los hallazgos. */
  | "prioridad"
  | "saludo"
  /** Del negocio, pero sin datos para calcularla. */
  | "sin-datos"
  /** No es una pregunta de este tablero. */
  | "fuera";

