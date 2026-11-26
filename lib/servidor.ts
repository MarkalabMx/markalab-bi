/**
 * El único camino del navegador al servidor.
 *
 * El navegador no calcula: pide. Manda el estado de sus controles y recibe el
 * resultado. Si la sesión ya no vale, regresa a la pantalla de acceso.
 */

export class SinSesion extends Error {}

function fuera(): never {
  if (typeof window !== "undefined") window.location.replace("/acceso");
  throw new SinSesion("sin sesión");
}

export async function pedir<T>(ruta: string, cuerpo?: unknown, senal?: AbortSignal): Promise<T> {
  const r = await fetch(ruta, {
    method: cuerpo === undefined ? "GET" : "POST",
    headers: cuerpo === undefined ? undefined : { "content-type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    credentials: "same-origin",
    cache: "no-store",
    signal: senal,
  });
  if (r.status === 401) fuera();
  if (!r.ok) throw new Error(`${ruta} respondió ${r.status}`);
  return (await r.json()) as T;
}

/** Baja un libro de Excel: el servidor lo arma con los filtros que estén puestos. */
export async function descargar(libro: string, estado: unknown, datos?: unknown): Promise<void> {
  const r = await fetch("/api/excel", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ libro, estado, datos }),
  });
  if (r.status === 401) fuera();
  if (!r.ok) throw new Error(await r.text());
  const blob = await r.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = r.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "MarkaLab_BI.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}
