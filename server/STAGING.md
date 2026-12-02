# Staging local TIMELESS (solo lectura)
Requisitos: Git y Node.js 22. En PowerShell, con acceso al repositorio:
```powershell
git clone --branch refactor/admin-v2 https://github.com/boutiqueladosur/TIMELESS.git timeless-staging
cd timeless-staging
npm ci --ignore-scripts
node server/local-staging.mjs
```
Abrir http://127.0.0.1:4175/ (SSR con catálogo público actual). Comparar con http://127.0.0.1:4175/?mode=static (HTML estático con consulta posterior).
Este servidor no es público. Solo admite GET/HEAD y rutas de la portada pública; deniega admin.html, scripts administrativos y archivos internos. No escribir ni iniciar sesión en Supabase de producción.
Para probar flujos administrativos con simulaciones aisladas:
```powershell
npx --no-install playwright install chromium
npm run test:unit
npm run test:e2e
```
Los mocks son exclusivos de la suite de navegador; no se debe abrir el admin servido por http-server sin esos mocks. El entorno administrativo interactivo con MFA real se habilitará únicamente con otro proyecto Supabase y sus propios usuarios, políticas y bucket.
La auditoría local compara SSR y estático en escritorio/móvil y repite la recarga SSR, mide tiempos y tamaños de cuerpos HTTP de fotos públicas, captura pantallas y comprueba nodos y errores. Los bytes medidos no equivalen necesariamente a tráfico de red (caché/compresión); el decode medido después de cargar no es el tiempo total de decodificación inicial.
```powershell
node qa/local-staging-audit.mjs
```
GitHub Actions guarda reportes y capturas en el artefacto staging-visual-report. No cambia producción ni DNS. Fichas de producto y categorías quedan fuera de este primer ensayo.
