/**
 * SOLO SERVIDOR. La sesión: un sello firmado que viaja en una galleta que el
 * navegador no puede leer ni modificar.
 *
 * Usa la criptografía estándar de la web y no la de Node, porque el portero
 * (middleware.ts) corre en el borde y ahí solo existe esa.
 */

import LISTA from "./usuarios.json";
import { SECRETO_DE_FABRICA } from "./secreto";

export type Rol = "markalab" | "demo";
export type Usuario = { usuario: string; nombre: string; rol: Rol; sal: string; hash: string; vence: string | null };
export type Sesion = { u: string; n: string; r: Rol; exp: number; h: string };

export const GALLETA = "__Host-mlbi";
/** Ocho horas: una jornada. Después hay que volver a entrar. */
export const DURACION_S = 8 * 60 * 60;

export function usuarios(): Usuario[] {
  const env = process.env.BI_USUARIOS;
  if (env) {
    try {
      const v = JSON.parse(env);
      if (Array.isArray(v) && v.every((x) => x && typeof x.usuario === "string" && typeof x.hash === "string")) return v as Usuario[];
    } catch {
      /* variable mal escrita: se usan los del archivo */
    }
  }
  return LISTA as Usuario[];
}

export const usuarioPorNombre = (u: string) => usuarios().find((x) => x.usuario === u);
export const vencido = (u: Usuario, ahora = Date.now()) => !!u.vence && Date.parse(u.vence) < ahora;
/** Cambia cuando cambia la contraseña: una sesión vieja deja de valer. */
export const huella = (u: Usuario) => u.hash.slice(0, 12);

const secreto = () => process.env.BI_SECRETO || SECRETO_DE_FABRICA;
export const secretoDeFabrica = () => !process.env.BI_SECRETO;

const cod = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const deB64u = (s: string) => {
  const t = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const u = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
  return u;
};

let llave: Promise<CryptoKey> | null = null;
let llaveDe = "";
function hmac(): Promise<CryptoKey> {
  const s = secreto();
  if (!llave || llaveDe !== s) {
    llaveDe = s;
    llave = crypto.subtle.importKey("raw", cod.encode(s), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  }
  return llave;
}

export async function sellar(u: Usuario): Promise<string> {
  const ahora = Math.floor(Date.now() / 1000);
  let exp = ahora + DURACION_S;
  if (u.vence) exp = Math.min(exp, Math.floor(Date.parse(u.vence) / 1000));
  const s: Sesion = { u: u.usuario, n: u.nombre, r: u.rol, exp, h: huella(u) };
  const cuerpo = b64u(cod.encode(JSON.stringify(s)));
  const firma = b64u(await crypto.subtle.sign("HMAC", await hmac(), cod.encode(cuerpo)));
  return `${cuerpo}.${firma}`;
}

/** Devuelve la sesión solo si la firma es buena, no caducó y el usuario sigue vigente. */
export async function leer(sello: string | undefined | null): Promise<Sesion | null> {
  if (!sello || sello.length > 600) return null;
  const p = sello.split(".");
  if (p.length !== 2 || !p[0] || !p[1]) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmac(), deB64u(p[1]), cod.encode(p[0]));
    if (!ok) return null;
    const s = JSON.parse(new TextDecoder().decode(deB64u(p[0]))) as Sesion;
    if (typeof s.u !== "string" || typeof s.exp !== "number") return null;
    if (s.exp * 1000 < Date.now()) return null;
    const u = usuarioPorNombre(s.u);
    if (!u || vencido(u) || huella(u) !== s.h || u.rol !== s.r) return null;
    return s;
  } catch {
    return null;
  }
}

export const galleta = (sello: string, segundos: number) =>
  `${GALLETA}=${sello}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${segundos}`;
