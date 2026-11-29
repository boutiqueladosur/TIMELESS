# Auditoría técnica y limpieza — TIMELESS TCO

Fecha: 28 de noviembre de 2026
Repositorio: `boutiqueladosur/TIMELESS` (rama `main`)
Sitio: https://www.timelesstco.cl/

## Cambios realizados

1. **Galería principal:** `catalogo-publico.js` compara también la URL de la imagen visible con las fotos vigentes de Supabase. Antes podía omitir un cambio porque solo comprobaba las miniaturas.
2. **Colisiones de carga:** cuando el visitante elige una miniatura se cancelan reconciliaciones e imágenes entrantes pendientes. Se conserva la imagen anterior hasta que la nueva esté decodificada.
3. **Rendimiento:** `index.html` prioriza las tres imágenes iniciales y usa carga diferida para once imágenes inferiores y 56 miniaturas. El HTML conserva URLs reales de Supabase, no GIF transparentes.
4. **CSS:** se eliminaron declaraciones duplicadas de geometría, miniaturas y reglas móviles sin modificar el diseño de una columna en teléfonos. Se mantiene la relación 4:5.
5. **Panel:** una herramienta antigua que elimina archivos sin referencias explícitas ahora exige confirmación detallada antes de borrar objetos del almacenamiento.
6. **Pruebas:** `tests/photo-freshness.test.cjs` verifica carga, vigencia de imagen principal y cancelación de solicitudes anteriores. El sistema CI comprueba sintaxis y otras regresiones.

## Seguridad Supabase

Se revisaron las políticas RLS del proyecto y se detectaron reglas permisivas superpuestas: una política que revisa únicamente MFA no garantiza el rol de administrador porque las políticas permisivas se combinan mediante OR.

Se retiraron 29 políticas antiguas redundantes de los módulos activos (productos, fotografías, categorías, inventario y configuración), conservando las políticas vigentes `timeless_admin_guard_*_v6` para INSERT, UPDATE y DELETE, además de los permisos de lectura públicos apropiados. También se retiraron 63 políticas heredadas `mfa_write_*` y `mfa_read_aal2_*` en otros módulos. Antes de retirarlas se comprobó que cada permiso afectado disponía de otra política basada en roles para la misma operación. **No se eliminaron filas, clientes, productos, imágenes, stock ni archivos.**

Comprobación posterior: cero reglas `mfa_write_*` o `mfa_read_aal2_*` en `public`, y cero políticas de escritura ajenas a `timeless_admin_guard_*` en los cinco módulos activos. Esto no equivale a una auditoría de seguridad completa de funciones SQL, tokens, proveedores o todo el proyecto Supabase.

## Limitaciones y próximos controles

- **Prueba visual pendiente:** comprobar desplazamiento rápido, cambio de miniaturas y recarga móvil/escritorio en navegadores reales. El éxito de CI y de GitHub Pages no reemplaza una prueba E2E.
- **Fuentes estáticas:** las fotos visibles en HTML se sincronizaron con Supabase durante las correcciones anteriores, pero futuras ediciones desde el panel **no actualizan automáticamente ese HTML**. Requiere un proceso automatizado de publicación/sincronización para evitar que reaparezcan versiones obsoletas en la primera carga. `sync-static.mjs` sincroniza textos, no imágenes del catálogo.
- **Código legado de gestión/checkout:** el proyecto Supabase contiene tablas y funciones heredadas que ya no forman parte del carrito público basado en WhatsApp. Su eliminación requeriría revisar dependencias antes de borrar nada.
- **Herramienta de limpieza:** solo debe usarse después de revisar qué archivos están efectivamente desvinculados; no se ejecutó borrado de Storage durante esta auditoría.

## Verificaciones

- GitHub Actions: `TIMELESS Catalog CI`.
- GitHub Pages: despliegue en `main`.
- RLS: lectura posterior de `pg_policies` para confirmar políticas de escritura y lectura.
- Integridad: preservación de productos, textos, imágenes, enlaces SEO y panel administrador.
