import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AVISOS: Record<string, string> = {
  "1": "Usuario o contraseña incorrectos.",
  "2": "Demasiados intentos. Espera quince minutos y vuelve a probar.",
  "3": "Este acceso ya venció. Pide a MarkaLab que lo renueve.",
};

/**
 * La pantalla de acceso. Es HTML puro: no carga el programa, ni sus estilos,
 * ni una sola línea de su código. Quien no tiene sesión no recibe nada más.
 */
export async function GET(req: NextRequest) {
  const nonce = req.headers.get("x-nonce") ?? "";
  const aviso = AVISOS[req.nextUrl.searchParams.get("e") ?? ""] ?? "";
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>MarkaLab BI · Acceso</title>
<style nonce="${nonce}">
*{box-sizing:border-box}
html,body{height:100%;margin:0}
body{font-family:Inter,"Segoe UI",system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif;background:#1E2A4A;color:#1E2A4A;display:grid;place-items:center;padding:24px;
background-image:radial-gradient(circle at 88% 8%,rgba(232,98,26,.9) 0,rgba(232,98,26,.9) 140px,transparent 141px),radial-gradient(circle at 74% 26%,rgba(90,130,205,.55) 0,rgba(90,130,205,.55) 46px,transparent 47px)}
main{width:100%;max-width:400px;background:#F0EBE3;border-radius:16px;padding:34px 30px 26px;box-shadow:0 24px 60px rgba(0,0,0,.35)}
.marca{font-weight:800;font-size:26px;letter-spacing:-.02em;color:#1E2A4A;margin:0}
.marca b{color:#E8621A;font-weight:800}
.marca span{font-size:11px;font-weight:700;letter-spacing:.08em;border:1.5px solid #1E2A4A;border-radius:5px;padding:2px 6px;margin-left:8px;vertical-align:5px}
.sub{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#6A7186;margin:4px 0 26px}
h1{font-size:17px;margin:0 0 4px}
p.d{font-size:13px;color:#4A5068;margin:0 0 20px;line-height:1.45}
label{display:block;font-size:12px;font-weight:600;margin:14px 0 6px;color:#2A3247}
input{width:100%;font:inherit;font-size:15px;padding:11px 12px;border:1.5px solid #cfc8bd;border-radius:9px;background:#fff;color:#1E2A4A;outline:none}
input:focus{border-color:#E8621A;box-shadow:0 0 0 3px rgba(232,98,26,.18)}
button{width:100%;margin-top:22px;font:inherit;font-weight:700;font-size:15px;padding:12px;border:0;border-radius:9px;background:#E8621A;color:#fff;cursor:pointer}
button:hover{background:#cf5514}
.aviso{background:#fde8dc;border:1px solid #f0b596;color:#8a2f08;font-size:13px;padding:10px 12px;border-radius:9px;margin:0 0 6px}
.pie{font-size:11px;color:#6A7186;line-height:1.5;margin:22px 0 0;border-top:1px solid #ddd5c9;padding-top:14px}
</style>
</head>
<body>
<main>
  <p class="marca">Marka<b>Lab</b><span>BI</span></p>
  <p class="sub">Marketing and Sales Consulting</p>
  <h1>Acceso a la plataforma</h1>
  <p class="d">Entra con el usuario y la contraseña que te entregó MarkaLab.</p>
  ${aviso ? `<p class="aviso" role="alert">${aviso}</p>` : ""}
  <form method="post" action="/api/acceso" autocomplete="off">
    <label for="usuario">Usuario</label>
    <input id="usuario" name="usuario" type="text" required maxlength="60" autocapitalize="none" autocorrect="off" spellcheck="false" autofocus>
    <label for="clave">Contraseña</label>
    <input id="clave" name="clave" type="password" required maxlength="200">
    <button type="submit">Entrar</button>
  </form>
  <p class="pie">Acceso restringido. Esta plataforma, su diseño y sus cálculos son propiedad de MarkaLab y se comparten de forma confidencial. Cada acceso queda registrado con usuario, fecha y hora. No está permitido copiarla, reproducirla ni compartir estas credenciales.</p>
</main>
</body>
</html>`;
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": `default-src 'none'; style-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
}
