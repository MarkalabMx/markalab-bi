/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  /* Nada que ayude a leer el código desde fuera: sin mapas de fuente y sin la
     cabecera que anuncia con qué está hecho. */
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  /* Las plantillas de Excel viven en servidor/plantillas, fuera de public/:
     nadie las baja por URL. La ruta /api/excel las lee del disco, y hay que
     decirle a Vercel que viajen con esa función. */
  outputFileTracingIncludes: {
    "/api/excel": ["./servidor/plantillas/**"],
  },
};
export default nextConfig;
