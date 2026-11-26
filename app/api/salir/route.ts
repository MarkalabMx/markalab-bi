import { NextRequest, NextResponse } from "next/server";
import { anotar, mismoOrigen } from "@/servidor/guardia";
import { GALLETA, galleta, leer } from "@/servidor/sesion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!mismoOrigen(req)) return new NextResponse(null, { status: 403 });
  const s = await leer(req.cookies.get(GALLETA)?.value);
  if (s) anotar("salida", { usuario: s.u });
  return new NextResponse(null, {
    status: 303,
    headers: { location: "/acceso", "set-cookie": galleta("", 0), "cache-control": "no-store", "clear-site-data": '"cache", "storage"' },
  });
}
