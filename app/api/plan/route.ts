import { NextRequest } from "next/server";
import { exigir, responder, cuerpoDe, negar } from "@/servidor/guardia";
import { estadoDe, baseDe } from "@/servidor/estado";
import { proyectar, estadoResultados } from "@/servidor/plan";
import { ESCENARIOS_BASE } from "@/lib/plan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** La proyección de cada escenario con los supuestos que el navegador tiene puestos. */
export async function POST(req: NextRequest) {
  const s = await exigir(req, { tope: [1500, 60 * 60 * 1000], nombre: "plan" });
  if (s instanceof Response) return s;
  const cuerpo = await cuerpoDe(req);
  if (!cuerpo) return negar(400, "peticion-invalida");
  const e = estadoDe(cuerpo.estado);
  const b = baseDe(e.filtro);
  const uno = (esc: (typeof e.escenarios)[number]) => {
    const p = proyectar(esc, b.vista, b.ind.perdida, b.ind.capital);
    return { p, pl: estadoResultados(p) };
  };
  const por: Record<string, ReturnType<typeof uno>> = {};
  for (const esc of e.escenarios) por[esc.id] = uno(esc);
  // Los de fábrica, sin lo que el usuario haya movido: el Resumen compara contra ellos.
  const fabrica: Record<string, ReturnType<typeof uno>> = {};
  for (const esc of ESCENARIOS_BASE) fabrica[esc.id] = uno(esc);
  return responder({ por, fabrica });
}
