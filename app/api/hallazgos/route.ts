import { NextRequest } from "next/server";
import { exigir, responder, cuerpoDe, negar } from "@/servidor/guardia";
import { estadoDe, baseDe } from "@/servidor/estado";
import { analizar } from "@/servidor/copiloto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Los hallazgos del corte con los filtros puestos. La regla que los disparó no sale de aquí. */
export async function POST(req: NextRequest) {
  const s = await exigir(req, { tope: [1500, 60 * 60 * 1000], nombre: "hallazgos" });
  if (s instanceof Response) return s;
  const cuerpo = await cuerpoDe(req);
  if (!cuerpo) return negar(400, "peticion-invalida");
  const e = estadoDe(cuerpo.estado);
  const b = baseDe(e.filtro);
  const hallazgos = analizar(b.vista, b.ind, e.filtro.umbral, e.bitacora).map(({ regla: _regla, ...h }) => h);
  return responder({ hallazgos });
}
