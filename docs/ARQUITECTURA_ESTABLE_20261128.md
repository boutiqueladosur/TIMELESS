# TIMELESS TCO — arquitectura estabilizada

**Corte técnico:** 28 de noviembre de 2026
**Repositorio:** `boutiqueladosur/TIMELESS` · `main`

## Fuente única de fotografías

La fuente de las fotografías es `public.product_images` en Supabase. Las páginas HTML públicas **ya no incluyen `src` de fotografías en las tarjetas ni galerías visibles**. Conservan la estructura y las dimensiones para evitar saltos; cada fotografía se obtiene de Supabase y se decodifica antes de insertarse.

- Portada: `catalogo-publico.js`, una sola función `setProductPhoto` para la imagen principal y la selección manual.
- Fichas y categorías: `seo-pages.js`, galerías cargadas a partir del catálogo vivo.
- Cualquier selección manual invalida peticiones anteriores; una foto previa sigue visible mientras se prepara la siguiente.
- En caso de falla de Supabase, se conserva un espacio neutro y se informa el problema en lugar de exhibir una foto posiblemente eliminada.

## Textos y SEO estático

`site-content.js` lee la configuración vigente y ya no intercala una versión de `localStorage`. Las páginas pre-renderizadas sirven como respaldo textual e incluyen metadatos para buscadores.

- `sync-static.mjs`: actualiza los textos editables de la portada.
- `sync-catalog.mjs`: actualiza textos de productos existentes, precios, disponibilidad y metadatos Product/OG/Twitter en el HTML estático. **Nunca añade `src` a las galerías.**
- `.github/workflows/sync-public-content.yml`: tarea programada cada 15 minutos y ejecutable manualmente. Usa datos de lectura pública y el `GITHUB_TOKEN` de Actions para registrar cambios.

**Limitación:** el ciclo automático debe verificarse mediante su primera ejecución real: permisos para escribir en `main`, restricciones de GitHub Actions y publicación de GitHub Pages. La frecuencia de GitHub Actions es aproximada y puede retrasarse. El escaparate y las fotos visibles no dependen de esa tarea para obtener los datos actuales cuando hay conexión.

Los productos nuevos aparecen desde Supabase en el escaparate; los nuevos slugs SEO todavía requieren la creación de su página canónica. No se debe crear una página automática por simple concatenación de texto sin verificar nombre, categoría, URL y políticas.

## Calidad y seguridad

- `tests/photo-freshness.test.cjs`: confirma que no haya fotografías estáticas susceptibles de quedar obsoletas.
- `tests/snapshot-sync.test.cjs`: verifica transformaciones de snapshots sin restaurar imágenes.
- `tests/catalogo-simple.test.cjs` y `tests/seo-integrity.test.cjs`: comprueban funcionamiento comercial, sintaxis y estructura SEO.
- Las políticas RLS de los módulos activos de productos/stock/configuración mantienen guardias de rol administrador y MFA (endurecimiento previo, sin cambio de fotografías o inventario).

## Pruebas de aceptación visual pendientes

1. Recarga normal y forzada con conexión y sin conexión; revisar que no reaparezcan fotos antiguas.
2. Scroll rápido de arriba abajo en escritorio y móvil; verificar que no hay cortes ni saltos de altura.
3. Cambiar miniaturas rápidamente A → B → A; comprobar que la última selección prevalece.
4. Desde el panel, eliminar o sustituir una fotografía de un producto de prueba; abrir una nueva pestaña privada para comprobar la actualización.
5. Comprobar el primer ciclo de `TIMELESS Public Content Sync` en GitHub Actions y el despliegue correspondiente.

No se eliminaron fotografías originales, stock, clientes ni productos durante esta refactorización.
