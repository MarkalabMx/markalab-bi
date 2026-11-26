#!/usr/bin/env node
/**
 * Crea o cambia un usuario de la plataforma.
 *
 *   node herramientas/acceso/usuario.mjs <usuario> <rol> "<nombre>" [vence] [contraseña]
 *
 *   rol     markalab | demo
 *   vence   fecha en que deja de entrar, AAAA-MM-DD, o "nunca"
 *
 * Si no se da contraseña, genera una. Imprime el renglón que va en
 * servidor/usuarios.json (o en la variable BI_USUARIOS de Vercel). La
 * contraseña solo se ve aquí, una vez: en el archivo queda su huella, que no
 * se puede revertir.
 */
import { randomBytes, scryptSync } from "node:crypto";

const [usuario, rol = "demo", nombre = usuario, vence = "nunca", dada] = process.argv.slice(2);
if (!usuario || !["markalab", "demo"].includes(rol)) {
  console.error('Uso: node herramientas/acceso/usuario.mjs <usuario> <markalab|demo> "<nombre>" [AAAA-MM-DD|nunca] [contraseña]');
  process.exit(1);
}
const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const grupo = () => Array.from(randomBytes(5), (b) => ABC[b % ABC.length]).join("");
const clave = dada || [grupo(), grupo(), grupo(), grupo()].join("-");
const sal = randomBytes(16).toString("hex");
const hash = scryptSync(clave.normalize("NFKC"), Buffer.from(sal, "hex"), 32, { N: 16384, r: 8, p: 1 }).toString("hex");
const registro = {
  usuario: usuario.toLowerCase(),
  nombre,
  rol,
  sal,
  hash,
  vence: vence === "nunca" ? null : `${vence}T23:59:59-06:00`,
};
console.log(JSON.stringify(registro));
console.error(`\nUsuario:     ${registro.usuario}\nContraseña:  ${clave}\nRol:         ${rol}\nVence:       ${registro.vence ?? "nunca"}\n`);
