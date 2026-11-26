/**
 * SOLO SERVIDOR. Lo que toda ruta de /api hace antes de contestar: comprobar
 * la sesión, el origen de la petición, el tamaño de lo que llega y el ritmo.
 *
 * El portero (middleware.ts) ya dejó fuera a quien no trae sesión. Esto es la
 * segunda puerta: cada ruta vuelve a comprobarlo por su cuenta, para que un
 * error en el portero no deje nada abierto.
 */

import { NextRequest, NextResponse } from "next/server";
import { GALLETA, leer, type Rol, type Sesion } from "./sesion";

const SIN_CACHE = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

export const negar = (estado = 401, motivo = "sin-sesion") =>
  NextResponse.json({ error: motivo }, { status: estado, headers: SIN_CACHE });

export const responder = (cuerpo: unknown, estado = 200) =>
  NextResponse.json(cuerpo, { status: estado, headers: SIN_CACHE });

/** La petición viene de la propia plataforma, no de otra página. */
export function mismoOrigen(req: NextRequest): boolean {
  const origen = req.headers.get("origin");
  const sitio = req.headers.get("sec-fetch-site");
  if (sitio && sitio !== "same-origin" && sitio !== "none") return false;
  if (!origen) return true; // un navegador siempre lo manda en un POST; sin él no hay página atacante
  try {
    return new URL(origen).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export function ipDe(req: NextRequest): string {
  return (req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local").trim().slice(0, 60);
}

/* --- ritmo ---------------------------------------------------------------
   Contadores en memoria. En Vercel cada instancia lleva los suyos, así que es
   un freno y no una muralla: detiene el abuso sostenido desde una sesión, que
   es lo que importa aquí. */
const cubetas = new Map<string, { n: number; hasta: number }>();
export function ritmo(clave: string, tope: number, ventanaMs: number): boolean {
  const ahora = Date.now();
  if (cubetas.size > 5000) for (const [k, v] of cubetas) if (v.hasta < ahora) cubetas.delete(k);
  const c = cubetas.get(clave);
  if (!c || c.hasta < ahora) {
    cubetas.set(clave, { n: 1, hasta: ahora + ventanaMs });
    return true;
  }
  c.n++;
  return c.n <= tope;
}
export function consumido(clave: string): number {
  const c = cubetas.get(clave);
  return c && c.hasta > Date.now() ? c.n : 0;
}
export const olvidar = (clave: string) => cubetas.delete(clave);

/** Deja constancia en los registros de Vercel: quién, qué y cuándo. */
export function anotar(suceso: string, datos: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ mlbi: suceso, cuando: new Date().toISOString(), ...datos }));
}

type Opciones = { rol?: Rol; tope?: [number, number]; nombre?: string };

/** Sesión válida o respuesta de rechazo. */
export async function exigir(req: NextRequest, o: Opciones = {}): Promise<Sesion | NextResponse> {
  if (req.method !== "GET" && req.method !== "HEAD" && !mismoOrigen(req)) return negar(403, "origen");
  const s = await leer(req.cookies.get(GALLETA)?.value);
  if (!s) return negar(401);
  if (o.rol && s.r !== o.rol) return negar(403, "sin-permiso");
  if (o.tope && s.r !== "markalab" && !ritmo(`${o.nombre ?? req.nextUrl.pathname}:${s.u}`, o.tope[0], o.tope[1])) {
    anotar("tope", { usuario: s.u, ruta: req.nextUrl.pathname });
    return negar(429, "demasiadas-peticiones");
  }
  return s;
}

/** Lee el cuerpo como JSON sin aceptar más de lo razonable. */
export async function cuerpoDe(req: NextRequest, maximo = 64 * 1024): Promise<Record<string, unknown> | null> {
  const largo = Number(req.headers.get("content-length") ?? 0);
  if (largo > maximo) return null;
  try {
    const t = await req.text();
    if (t.length > maximo) return null;
    const v = JSON.parse(t);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
