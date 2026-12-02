# TIMELESS: entrega inicial del catálogo desde servidor (prototipo)
- `server/storefront.mjs` exporta `handleHome(request)`, un manejador Fetch API que devuelve el HTML inicial usando una consulta pública actual a Supabase.
- No usa claves privadas, no escribe datos y no almacena respuestas de catálogo entre solicitudes. Si el servicio no responde, devuelve 503 con espacios neutros y el cliente puede reintentar.
- `public-renderer.js` comparte el renderizado de tarjetas entre servidor y navegador. El JSON de hidratación escapa etiquetas y permite que el navegador reutilice las mismas imágenes sin solicitar de nuevo el catálogo al inicio.
- Se prueba mediante Node y Chromium con datos simulados. Las fichas de producto y categorías todavía necesitan su propio renderizado dinámico antes de extender esta arquitectura a todo el sitio.
- GitHub Pages solo sirve archivos estáticos. Para activar este mecanismo en producción se requiere elegir y configurar un hosting compatible con funciones de servidor, rutas estáticas, TLS y dominio. No cambiar DNS ni publicar hasta validar el entorno y realizar pruebas con sesión administrativa real.
- El renderizado servidor puede reducir el destello de carga; una recarga completa del navegador todavía puede mostrar una breve espera, especialmente en una conexión lenta. No se garantiza continuidad píxel a píxel.
