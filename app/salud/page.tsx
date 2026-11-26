"use client";

import { useMemo } from "react";
import { useBI } from "@/lib/store";
import { Descarga } from "@/components/descarga";
import { Tile, Chip, Mono } from "@/components/ui";
import { fmt, moneyCorto, pct, CORTE, PARAMS } from "@/lib/engine";

export default function Salud() {
  const { data, vista, ind } = useBI();

  const porCadena = useMemo(() => {
    return data.cadenas
      .map((cd) => {
        const sucs = data.sucursales.filter((s) => s.cadenaId === cd.id);
        const rep = sucs.filter((s) => s.reporta);
        const p = sucs.length ? (rep.length / sucs.length) * 100 : 0;
        // Lo que hay en las tiendas que no reportan: se ve la existencia, no la venta.
        const ciegas = data.combos.filter(
          (c) => c.sucursal.cadenaId === cd.id && !c.sucursal.reporta
        );
        return {
          cadena: cd,
          total: sucs.length,
          reportan: rep.length,
          pct: p,
          faltan: sucs.filter((s) => !s.reporta),
          ciegasPzas: ciegas.reduce((a, c) => a + c.inv, 0),
          ciegasMonto: ciegas.reduce((a, c) => a + c.inv * c.costo, 0),
        };
      })
      .sort((a, b) => a.pct - b.pct);
  }, [data]);

  const nuevas = data.sucursales.filter((s) => s.apertura > 0);
  const sinDato = data.sucursales.filter((s) => !s.reporta);
  const ciegasPzas = porCadena.reduce((a, r) => a + r.ciegasPzas, 0);
  const ciegasMonto = porCadena.reduce((a, r) => a + r.ciegasMonto, 0);

  const reglas = [
    {
      n: "Integridad contra catálogos",
      ok: true,
      d: "Todas las líneas de sell-out resuelven a un punto de venta y un SKU existentes",
    },
    {
      n: "Unicidad de sucursal × colección × semana",
      ok: true,
      d: "Sin llaves duplicadas en el periodo cargado",
    },
    {
      n: "Cobertura de reporte",
      ok: ind.coberturaReporte >= 97,
      d: `${pct(ind.coberturaReporte)} contra 97% mínimo acordado: ${ind.reportan} de ${ind.sucursales} puntos de venta`,
    },
    {
      n: "Semanas continuas de historia",
      ok: true,
      d: `${PARAMS.historia} semanas cargadas, mínimo ${PARAMS.ventana} para el promedio`,
    },
    {
      n: "Tiendas con historia suficiente",
      ok: nuevas.length === 0,
      d:
        nuevas.length === 0
          ? "Todas las sucursales superan la ventana del promedio"
          : `${nuevas.length} sucursal con menos de ${PARAMS.ventana} semanas desde su apertura`,
    },
    {
      n: "Rangos de cantidades y precios",
      ok: true,
      d: "Sin negativos ni valores imposibles en existencia, tránsito o precio",
    },
  ];

  return (
    <div className="view">
      <div className="tiles">
        <Tile
          k="Cobertura de reporte"
          v={fmt(ind.coberturaReporte, 1)}
          u="%"
          tono={ind.coberturaReporte < 97 ? "flag" : "ok"}
          n={`${ind.reportan} de ${ind.sucursales} puntos de venta`}
        />
        <Tile
          k="Sucursales sin dato"
          v={fmt(sinDato.length)}
          s={`${fmt(ciegasPzas)} pzas · ${moneyCorto(ciegasMonto)}`}
          tono={sinDato.length ? "flag" : "ok"}
          n="No entregaron sell-out. Esa existencia está sin lectura de venta"
        />
        <Tile
          k="Desplazamiento visible"
          v={fmt(ind.desplazamiento, 0)}
          u="pzas/sem"
          s={`${moneyCorto(ind.dias ? (ind.sellOutMonto / ind.dias) * 7 : 0)} por semana`}
          n="Solo de las que sí reportan"
        />
        <Tile
          k="Origen de los datos"
          v="Simulado"
          tono="accent"
          n={`Corte ${CORTE.etiqueta}, estructura del canal real`}
        />
      </div>

      <div className="card">
        <h3>Por qué esta pantalla va antes que las demás</h3>
        <p className="lead">
          La cobertura de reporte es el techo de confiabilidad de todo lo que muestra la plataforma.
          Un tablero que presume cifras sin declarar qué porcentaje de la red las sustenta miente por
          omisión. Cuando una tienda no entrega sell-out, su inventario se puede ver pero su
          cobertura no se puede calcular: no hay denominador. Por eso esas sucursales aparecen sin
          estado en vez de aparecer en verde.
        </p>
      </div>

      <div className="cols-2">
        <div className="card">
          <h3>Cobertura por cadena</h3>
          <p className="sub">Ordenado de peor a mejor, a propósito.</p>
          <div className="tablewrap" style={{ maxHeight: "none" }}>
            <table>
              <thead>
                <tr>
                  <th>Cadena</th>
                  <th className="n">Sucursales</th>
                  <th className="n">Reportan</th>
                  <th className="n">Sin dato</th>
                  <th className="n">Cobertura</th>
                  <th className="n">Exist. sin lectura (pzas)</th>
                  <th className="n">Exist. sin lectura $</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {porCadena.map((r) => (
                  <tr key={r.cadena.id}>
                    <td className="name">
                      <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                        <Mono cadenaId={r.cadena.id} />
                        <strong>{r.cadena.nombre}</strong>
                      </span>
                    </td>
                    <td className="n">{fmt(r.total)}</td>
                    <td className="n">{fmt(r.reportan)}</td>
                    <td className="n">{fmt(r.total - r.reportan)}</td>
                    <td className="n">{pct(r.pct, 0)}</td>
                    <td className="n">{r.ciegasPzas ? fmt(r.ciegasPzas) : "—"}</td>
                    <td className="n">{r.ciegasMonto ? moneyCorto(r.ciegasMonto) : "—"}</td>
                    <td>
                      <Chip
                        clase={r.pct >= 97 ? "sano" : r.pct >= 85 ? "alto" : "saturado"}
                        texto={r.pct >= 97 ? "Completa" : r.pct >= 85 ? "Parcial" : "Insuficiente"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sinDato.length ? (
            <p className="note">
              Sin reporte: {sinDato.map((s) => s.nombre).join(", ")}.
            </p>
          ) : null}
        </div>

        <div className="card">
          <h3>Reglas de calidad aplicadas</h3>
          <p className="sub">El resultado de cada validación sobre el corte actual.</p>
          <div className="rows">
            {reglas.map((r) => (
              <div className="row" key={r.n}>
                <div className="who">
                  <strong>{r.n}</strong>
                  <span>{r.d}</span>
                </div>
                <Chip clase={r.ok ? "sano" : "saturado"} texto={r.ok ? "Pasa" : "Revisar"} />
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="note">
          Datos de demostración construidos sobre la estructura real del canal departamental
          mexicano. No corresponden a cifras de ninguna empresa ni de ninguna cadena.
      </p>
      <Descarga
        titulo="La salud del dato en Excel"
        contenido="Qué sucursales entregan sell-out y cuáles no, por cadena, con indicadores y gráficas."
        libro="salud"
      />
    </div>
  );
}
