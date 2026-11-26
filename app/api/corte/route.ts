import { NextRequest } from "next/server";
import { exigir, responder } from "@/servidor/guardia";
import { corteDe, empacar, UMBRALES } from "@/servidor/estado";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** El corte ya clasificado, para el umbral pedido. Solo con sesión. */
export async function GET(req: NextRequest) {
  const s = await exigir(req, { tope: [240, 60 * 60 * 1000], nombre: "corte" });
  if (s instanceof Response) return s;
  const u = Number(req.nextUrl.searchParams.get("umbral"));
  return responder(empacar(corteDe(UMBRALES.includes(u) ? u : 12)));
}
