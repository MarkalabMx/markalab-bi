import { NextRequest, NextResponse } from "next/server";
import { scryptSync, timingSafeEqual } from "node:crypto";
import { anotar, ipDe, mismoOrigen, ritmo, consumido, olvidar } from "@/servidor/guardia";
import { DURACION_S, galleta, sellar, usuarioPorNombre, vencido } from "@/servidor/sesion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const INTENTOS = 5;
const CASTIGO = 15 * 60 * 1000;
/** Una huella de relleno: cuando el usuario no existe se hace el mismo trabajo, para que no se note. */
const RELLENO = { sal: "00112233445566778899aabbccddeeff", hash: "0".repeat(64) };

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

function comprobar(clave: string, sal: string, hash: string): boolean {
  try {
    const dado = scryptSync(clave.normalize("NFKC"), Buffer.from(sal, "hex"), 32, { N: 16384, r: 8, p: 1 });
    const bueno = Buffer.from(hash, "hex");
    return dado.length === bueno.length && timingSafeEqual(dado, bueno);
  } catch {
    return false;
  }
}

const ir = (req: NextRequest, a: string, cab: Record<string, string> = {}) =>
  new NextResponse(null, { status: 303, headers: { location: new URL(a, req.url).pathname + new URL(a, req.url).search, "cache-control": "no-store", ...cab } });

export async function POST(req: NextRequest) {
  if (!mismoOrigen(req)) return new NextResponse(null, { status: 403 });
  const tipo = req.headers.get("content-type") ?? "";
  if (!tipo.includes("application/x-www-form-urlencoded") || Number(req.headers.get("content-length") ?? 0) > 2048) {
    return new NextResponse(null, { status: 400 });
  }
  const crudo = await req.text();
  if (crudo.length > 2048) return new NextResponse(null, { status: 400 });
  const f = new URLSearchParams(crudo);
  const usuario = (f.get("usuario") ?? "").trim().toLowerCase().slice(0, 60);
  const clave = (f.get("clave") ?? "").slice(0, 200);
  const ip = ipDe(req);
  const porUsuario = `acceso:u:${usuario}:${ip}`;
  const porIp = `acceso:ip:${ip}`;

  // Demasiados intentos fallidos desde una dirección: se le cierra un rato. Se cuenta por dirección para
  // que nadie pueda dejar fuera a un usuario legítimo fallando a propósito desde otro lado.
  if (consumido(porUsuario) >= INTENTOS || consumido(porIp) >= INTENTOS * 4) {
    anotar("acceso-bloqueado", { usuario, ip });
    await espera(600);
    return ir(req, "/acceso?e=2");
  }

  const u = usuarioPorNombre(usuario);
  const ok = comprobar(clave, u?.sal ?? RELLENO.sal, u?.hash ?? RELLENO.hash) && !!u;
  if (!ok || !u) {
    ritmo(porUsuario, INTENTOS, CASTIGO);
    ritmo(porIp, INTENTOS * 4, CASTIGO);
    anotar("acceso-fallido", { usuario, ip });
    await espera(500 + Math.random() * 300);
    return ir(req, "/acceso?e=1");
  }
  if (vencido(u)) {
    anotar("acceso-vencido", { usuario, ip });
    return ir(req, "/acceso?e=3");
  }

  olvidar(porUsuario);
  anotar("acceso", { usuario, rol: u.rol, ip });
  return ir(req, "/", { "set-cookie": galleta(await sellar(u), DURACION_S) });
}
