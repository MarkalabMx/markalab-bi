import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Proveedor } from "@/lib/store";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { GALLETA, leer } from "@/servidor/sesion";

export const metadata: Metadata = {
  title: "MarkaLab BI · Planeación y ejecución de canal",
  description:
    "Plataforma de inteligencia comercial y planeación integrada para marcas que venden a través de canal departamental.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Segunda comprobación, además del portero: sin sesión no se dibuja ninguna pantalla.
  const sesion = await leer((await cookies()).get(GALLETA)?.value);
  if (!sesion) redirect("/acceso");
  const quien = { nombre: sesion.n, rol: sesion.r, usuario: sesion.u };
  return (
    <html lang="es">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap"
        />
      </head>
      <body>
        <Proveedor>
          <Shell quien={quien}>{children}</Shell>
        </Proveedor>
      </body>
    </html>
  );
}
