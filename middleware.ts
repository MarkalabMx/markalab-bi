/**
 * El portero.
 *
 * Todo lo que sirve la plataforma pasa por aquí antes de salir: las pantallas,
 * los datos, los libros de Excel y también el código que corre en el
 * navegador. Sin una sesión válida no sale nada de eso; lo único que se puede
 * ver es la pantalla de acceso, que no carga ni una línea del programa.
 */

import { NextRequest, NextResponse } from "next/server";
import { GALLETA, leer } from "@/servidor/sesion";

/** Lo único que se sirve sin sesión. */
const ABIERTAS = new Set(["/acceso", "/api/acceso", "/robots.txt"]);
/** Lo que el invitado de la demostración no abre. */
const SOLO_MARKALAB: string[] = [];

const FIJAS: Record<string, string> = {
  "x-frame-options": "DENY",
  "x-content-type-options": "nosniff",
  "referrer-policy": "same-origin",
  "x-robots-tag": "noindex, nofollow, noarchive, nosnippet",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), display-capture=(), payment=(), usb=()",
};

function politica(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join("; ");
}

function sellar(r: NextResponse, extra: Record<string, string> = {}) {
  for (const [k, v] of Object.entries({ ...FIJAS, ...extra })) r.headers.set(k, v);
  return r;
}

export async function middleware(req: NextRequest) {
  const ruta = req.nextUrl.pathname;

  // Rutas raras: dobles barras, puntos, barras invertidas o codificaciones. No se interpretan, se rechazan.
  if (/\/\/|\\|%2e|%2f|%5c|%00|%0a|%0d|;/i.test(ruta) || ruta.length > 300) {
    return sellar(new NextResponse(null, { status: 400 }), { "cache-control": "no-store" });
  }

  // Las plantillas de Excel ya no se sirven por URL. Si quedó una copia vieja en public/, tampoco sale.
  if (ruta.startsWith("/plantillas")) return sellar(new NextResponse(null, { status: 404 }), { "cache-control": "no-store" });

  const esActivo = ruta.startsWith("/_next/") || /\.[a-z0-9]{2,5}$/i.test(ruta);
  const esApi = ruta.startsWith("/api/");
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));

  if (ABIERTAS.has(ruta)) {
    // Quien ya entró no necesita la pantalla de acceso.
    if (ruta === "/acceso" && (await leer(req.cookies.get(GALLETA)?.value))) {
      return sellar(NextResponse.redirect(new URL("/", req.url), 303), { "cache-control": "no-store" });
    }
    const cab = new Headers(req.headers);
    cab.set("x-nonce", nonce);
    return sellar(NextResponse.next({ request: { headers: cab } }), { "cache-control": "no-store" });
  }

  const sesion = await leer(req.cookies.get(GALLETA)?.value);
  if (!sesion) {
    if (esActivo || esApi || req.method !== "GET") {
      return sellar(new NextResponse(null, { status: esApi ? 401 : 404 }), { "cache-control": "no-store" });
    }
    return sellar(NextResponse.redirect(new URL("/acceso", req.url), 303), { "cache-control": "no-store" });
  }

  if (sesion.r !== "markalab" && SOLO_MARKALAB.some((p) => ruta === p || ruta.startsWith(p + "/"))) {
    return sellar(NextResponse.redirect(new URL("/", req.url), 303), { "cache-control": "no-store" });
  }

  const cab = new Headers(req.headers);
  cab.set("x-nonce", nonce);
  if (!esActivo && !esApi) cab.set("content-security-policy", politica(nonce));
  const r = NextResponse.next({ request: { headers: cab } });
  if (esActivo) {
    // El código puede guardarse en el navegador, pero cada uso se vuelve a comprobar contra la sesión.
    return sellar(r, { "cache-control": "private, no-cache" });
  }
  if (!esApi) r.headers.set("content-security-policy", politica(nonce));
  return sellar(r, { "cache-control": "private, no-store" });
}

export const config = { matcher: "/:path*" };
