"use client";

/**
 * Los candados de la sesión de invitado.
 *
 * Lo que de verdad protege la plataforma está en el servidor: sin sesión no
 * sale nada, y el cálculo nunca llega al navegador. Esto es la otra mitad:
 * hacer incómodo copiar lo que se ve.
 *
 *  - No se puede imprimir, ni seleccionar o copiar texto, ni abrir el menú del
 *    botón derecho, ni usar los atajos que guardan la página o abren las
 *    herramientas del navegador.
 *  - Al pulsar la tecla de captura, o cuando la ventana deja de estar al
 *    frente, la pantalla se cubre.
 *
 * Ningún sitio web puede impedir una captura hecha por el sistema operativo o
 * una foto con el teléfono.
 */

import { useEffect, useState } from "react";
import type { Quien } from "./shell";

const ATAJOS_CTRL = new Set(["s", "p", "u"]);
const ATAJOS_CTRL_MAYUS = new Set(["i", "j", "c", "k", "s"]);

export function Candado({ quien: _quien }: { quien: Quien }) {
  const [cubierto, setCubierto] = useState(false);
  useEffect(() => {
    const d = document.documentElement;
    d.classList.add("candado");
    const cubrir = (ms?: number) => {
      setCubierto(true);
      if (ms) setTimeout(() => setCubierto(false), ms);
    };
    const enCampo = (e: Event) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
    const nada = (e: Event) => {
      if (!enCampo(e)) e.preventDefault();
    };
    const tecla = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (e.key === "PrintScreen") {
        cubrir(2500);
        navigator.clipboard?.writeText("").catch(() => undefined);
        return;
      }
      if (e.key === "F12" || (ctrl && !e.shiftKey && ATAJOS_CTRL.has(k)) || (ctrl && e.shiftKey && ATAJOS_CTRL_MAYUS.has(k))) {
        e.preventDefault();
        e.stopPropagation();
        // Win + Mayús + S y Cmd + Mayús + 3/4/5 son del sistema: la página no los ve, pero sí pierde el foco.
        if (ctrl && e.shiftKey && k === "s") cubrir(2500);
      }
    };
    const fuera = () => setCubierto(true);
    const dentro = () => setCubierto(false);
    const visible = () => setCubierto(document.visibilityState !== "visible");
    const antesDeImprimir = () => setCubierto(true);

    document.addEventListener("contextmenu", nada);
    document.addEventListener("copy", nada);
    document.addEventListener("cut", nada);
    document.addEventListener("dragstart", nada);
    document.addEventListener("selectstart", nada);
    window.addEventListener("keydown", tecla, true);
    window.addEventListener("keyup", tecla, true);
    window.addEventListener("blur", fuera);
    window.addEventListener("focus", dentro);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("beforeprint", antesDeImprimir);
    window.addEventListener("afterprint", dentro);

    return () => {
      d.classList.remove("candado");
      document.removeEventListener("contextmenu", nada);
      document.removeEventListener("copy", nada);
      document.removeEventListener("cut", nada);
      document.removeEventListener("dragstart", nada);
      document.removeEventListener("selectstart", nada);
      window.removeEventListener("keydown", tecla, true);
      window.removeEventListener("keyup", tecla, true);
      window.removeEventListener("blur", fuera);
      window.removeEventListener("focus", dentro);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("beforeprint", antesDeImprimir);
      window.removeEventListener("afterprint", dentro);
    };
  }, []);

  return (
    <>
      {cubierto ? (
        <div className="cubierta" role="status">
          <strong>Contenido protegido</strong>
          <span>Vuelve a esta ventana para seguir viendo la plataforma.</span>
        </div>
      ) : null}
    </>
  );
}
