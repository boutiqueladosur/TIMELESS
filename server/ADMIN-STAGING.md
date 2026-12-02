# Admin V2 con Supabase de pruebas real
Proyecto TIMELESS-STAGING: yunpjavuwakcjhixrvmv. No utilizar credenciales de producción.
1. En Dashboard > Authentication > Users, crea un usuario exclusivo de pruebas (correo propio, contraseña nueva, confirmar correo). No compartir contraseña ni código TOTP.
2. En SQL Editor **de TIMELESS-STAGING exclusivamente**, un operador autorizado puede asignar rol admin al UUID del nuevo usuario:
```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"role":"admin"}'::jsonb
where id = 'UUID-DEL-USUARIO-DE-PRUEBA'::uuid;
```
No ejecutar la sentencia en producción. Crear un usuario sin rol para pruebas negativas.
3. En el repositorio local, rama refactor/admin-v2, ejecutar:
```powershell
node server/admin-staging.mjs
```
Abrir http://127.0.0.1:4176/admin.html, iniciar sesión y escanear el QR TOTP. El servidor reemplaza la configuración pública y la CSP al servir los archivos: no guarda cambios de entorno en los archivos fuente de producción. Solo sirve rutas permitidas. No usar http-server sin mocks para operaciones administrativas.
4. Confirmar editor/historial, productos, fotos, inventario, WhatsApp ficticio, rol y MFA. No enviar mensajes ni pedidos reales. El bucket product-images contiene únicamente archivos de prueba; se encuentra vacío inicialmente.
El esquema reproduce el subconjunto de catálogo, editor, auditoría y movimientos manuales de inventario. No replica pedidos, pagos, clientes ni compras; los campos order_id/purchase_order_id solo permiten NULL. El historial editorial y las escrituras requieren admin+aal2; las tablas suppliers y audit_log no tienen acceso desde el navegador. La cuenta y MFA deben completarse por el usuario.

## Visual-08 consolidado (solo staging)
- Tienda: http://127.0.0.1:4176/ o /index.html; panel: /admin.html.
- Sin parámetros qa_fonts ni qa_logo. Las fuentes WOFF2 latinas y las mariposas predeterminadas se incorporan al HTML. La vista previa editorial mantiene el logo editable.
- Las imágenes de catálogo se consultan por solicitud con límites de bytes y cantidad; no se conservan instantáneas de productos eliminados.
- Respaldo de configuración aprobada: rama qa/visual-07-validated; commit a7788f4 es la última auditoría aprobada previa a esta consolidación.
- No publicar directamente: el sitio estático necesita un alojamiento que ejecute el renderizado de servidor y una evaluación de carga con todo el catálogo. La versión móvil y edición real requieren validación adicional.
