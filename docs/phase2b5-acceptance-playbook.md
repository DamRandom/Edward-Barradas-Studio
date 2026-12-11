# Edward Barradas Studio — Guía y Checklist de Aceptación (Phase 2B.5 + Panel `/admin`)

**Última actualización:** 2026-12-10  
**Línea base técnica:** `next@16.5.1`, `eslint-config-next@16.5.1`, `react@19.2.3`, `sanity@4.22.1`, `@vercel/blob@2.9.0`, `zod@4.6.7`.  
**Estado de pruebas locales automatizadas:** `npx tsc --noEmit` (PASS), `npm run lint` (PASS), `npx next build --webpack` (PASS), suite HTTP pública/seguridad (`19/19` PASS) y suite autenticada de módulos `/admin` (`21/21` PASS).

---

## 1. Estado Actual de los Módulos del Panel `/admin`

| Módulo | Ruta | Estado de Implementación | Persistencia / Revalidación | Verificado Localmente (Next 16.5.1) | Pendiente en Vercel Preview |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Dashboard** | `/admin` | **Completo** (sin placeholders) | Lectura en vivo desde Sanity (colecciones, fotos, Instagram, Site Settings) | SSR `200`, métricas reales (`3` colecciones, `17` fotos, `8/8` IG, `0/3` Site Settings) | Verificación visual y accesos directos en Preview |
| **Collections** | `/admin/collections`, `/admin/collections/[id]` | **Completo** | Sanity write client + `_rev` (`409`) + limpieza post-commit de assets sin uso + revalida `collection`, `/`, `/gallery` | SSR `200`, GET API `200` (`3` colecciones), `53` assets en picker | Smoke test CRUD + `my choice` + revalidación real en Preview |
| **Photos / Uploads** | `/admin/photos` + `AssetPickerModal` | **Completo** (endurecido en P1: reintentos `403`/`404` y aislamiento de `onAssetReady`) | Staging privado Vercel Blob → stream servidor → Sanity Assets → borrado temporal + sweep + `ttlDays: 1` | SSR `200`, validaciones `>40 MB` (`400`), MIME inválido (`400`), ticket alterado (`403`); prueba real local previa con `37.09 MB` | **CRÍTICO (Phase 2B.5):** Subida real de `35–40 MB`, lote concurrente, cancelación, reintento y borrado en Blob privado sobre Fluid Compute |
| **Site Settings** | `/admin/settings` | **Completo** | Singleton `siteSettings` + `_rev` (`409`) + restauración a fallback local + limpieza de asset sin uso + revalida `siteSettings`, `/` | SSR `200`, GET API `200`, modal con tecla `Escape` | Cambio real de imagen Hero/About + restauración + verificación en `/` |
| **Instagram** | `/admin/instagram` | **Completo** | CRUD completo + validación estricta `http://`/`https://` + toggle `isActive` + reordenamiento por intercambio de `publishedAt` + límite de `8` visibles + revalida `instagramPost`, `/` | SSR `200`, GET API `200` (`8` posts), rechazo de `javascript:` (`400`), modales con `Escape` | Crear, reordenar, ocultar/activar y eliminar un post de prueba + confirmar en `/` |
| **Account & Auth** | `/admin/account`, `/admin/login` | **Completo** | `private.admin-credentials` (`crypto.scrypt`), bootstrap atómico, rotación de `sessionVersion` + `credHash`, rate limit (`5/15m`), CSRF `https:` en producción | Login inválido (`401`), login válido (`200` + cookie `HttpOnly`), sesión (`200`), contraseña `<12` (`400`), cookie alterada (`401`), logout (`Max-Age=0`), más `23/23` pruebas previas de rotación | Bootstrap inicial en Preview, cambio de contraseña en panel, invalidación inmediata de sesiones y re-login |

---

## 2. Checklist de Pruebas Manuales por Módulo

> [!NOTE]
> Ejecuta estas pruebas en el entorno **Vercel Preview** (nunca dejes contenido de prueba sin limpiar al finalizar; cualquier colección o post creado para probar debe eliminarse al cerrar la validación).

### 2.1 Autenticación y Protección de Rutas (`/admin/login`, `proxy.ts`, `/api/admin/**`)
- [ ] Acceder a `/admin`, `/admin/collections`, `/admin/photos`, `/admin/settings`, `/admin/instagram` y `/admin/account` sin sesión → redirige con `307` a `/admin/login` con `Cache-Control: no-store` y `X-Robots-Tag: noindex, nofollow`.
- [ ] Enviar credenciales incorrectas → muestra error genérico sin revelar si falló el usuario o la contraseña.
- [ ] Intentar 6 inicios de sesión fallidos seguidos desde el mismo navegador → el 6.º intento devuelve `429` con mensaje de límite de intentos.
- [ ] Iniciar sesión con credenciales válidas → redirige a `/admin` y establece cookie `eb_admin_session` (`HttpOnly`, `Secure`, `SameSite=Lax`).
- [ ] Verificar desde DevTools (`Application → Cookies`) que `eb_admin_session` no es accesible desde `document.cookie`.
- [ ] Probar `Cerrar sesión` desde el menú lateral y desde `/admin/account` → limpia la cookie y al presionar "Atrás" en el navegador `/admin` vuelve a redirigir a `/admin/login`.

### 2.2 Dashboard (`/admin`)
- [ ] Verificar que las 4 tarjetas de métricas muestran cifras reales consistentes con Sanity (colecciones, fotos, Instagram activas/8, imágenes de Sitio Web personalizadas/3).
- [ ] Verificar que "Colecciones Recientes" lista las colecciones reales con sus miniaturas y conteo correcto de fotos.
- [ ] Comprobar que todos los accesos directos (`+ Subir fotografías`, `Ver colecciones`, `Carga masiva`, `Sitio Web`, `Instagram`, `Cuenta`, `Sanity Studio ↗`) navegan correctamente sin errores 404/500.

### 2.3 Collections (`/admin/collections` y `/admin/collections/[id]`)
- [ ] **Crear:** Crear una colección de prueba (`"Prueba Preview 2B5"`), seleccionar portada desde el `AssetPickerModal` (o subir una nueva), guardar y verificar que aparece al recargar la página.
- [ ] **Editar metadatos:** Cambiar nombre/fecha de publicación, guardar y confirmar persistencia tras recargar.
- [ ] **Fotos y metadatos:** Agregar 2 fotos a la colección, editar fecha y etiquetas (`tags`) de una foto, guardar y confirmar tras recargar.
- [ ] **Reordenamiento:** Reordenar las fotos, guardar y verificar que el orden persiste tras recargar y se refleja en `/gallery`.
- [ ] **Conflicto de revisión (`409`):** Abrir la misma colección en dos pestañas, guardar un cambio en la pestaña A y luego intentar guardar en la pestaña B → debe mostrar aviso de conflicto `409` sin sobrescribir silenciosamente.
- [ ] **Protección de `my choice`:** Si existe (o si se renombra temporalmente la colección de prueba a `my choice`), verificar que aparece el indicador de colección fijada en posición 3 y el aviso explícito antes de renombrar o eliminar.
- [ ] **Eliminación y limpieza de assets:** Eliminar la colección de prueba; confirmar que:
  - Si un asset era compartido con otra colección, **sobrevive** intacto.
  - Si un asset pertenecía únicamente a la colección eliminada, **se elimina permanentemente** de Sanity Assets.
- [ ] **Revalidación:** Confirmar que `/` y `/gallery` reflejan la creación/edición/eliminación sin esperar 1 hora.

### 2.4 Site Settings (`/admin/settings`)
- [ ] Verificar que las 3 ranuras (`Imagen Principal (Hero)`, `Retrato — Sobre mí`, `Fondo Paralaje — Sobre mí`) muestran su estado real (`Predeterminada local` o `Personalizada (Sanity)`).
- [ ] Cambiar una ranura (ej. `Imagen Principal (Hero)`) usando una imagen existente de Sanity → confirmar estado de éxito y verificar en `/` que la portada cambió tras recargar.
- [ ] Pulsar `Restaurar predeterminada` → confirmar modal de confirmación (y probar cierre con tecla `Escape`), aceptar y verificar que `/` vuelve a mostrar la imagen local predeterminada.
- [ ] Confirmar que si la imagen reemplazada no tenía otras referencias en Sanity, se limpió correctamente sin afectar assets compartidos.

### 2.5 Instagram (`/admin/instagram`)
- [ ] Verificar que el listado muestra los 8 posts actuales con sus badges `#1 En inicio` … `#8 En inicio`.
- [ ] **Validación de error:** Intentar guardar una URL inválida (sin `https://` o con `javascript:`) → debe rechazar con mensaje claro.
- [ ] **Crear y ocultar/activar:** Crear un post de prueba con `isActive: false`, confirmar que aparece como `Oculto` y **no** altera los 8 posts públicos en `/`; luego activarlo y verificar en `/` que aparecen como máximo 8 posts activos.
- [ ] **Reordenamiento:** Usar las flechas `←` / `→` para intercambiar dos posts, confirmar que el nuevo orden persiste tras recargar y se refleja en `/`.
- [ ] **Eliminar:** Eliminar el post de prueba (confirmar modal y cierre con `Escape`), verificar limpieza de asset si no era compartido y confirmar que `/` vuelve a mostrar los 8 posts originales.

### 2.6 Account (`/admin/account`)
- [ ] Verificar que muestra el usuario autenticado, fecha de inicio de sesión y fecha de expiración (7 días).
- [ ] **Validaciones:** Probar nueva contraseña de `< 12` caracteres, confirmación distinta, contraseña actual incorrecta y reutilización de la contraseña actual → todas deben rechazarse con mensajes seguros.
- [ ] **Cambio de contraseña e invalidación de sesiones:**
  1. Abrir una **segunda ventana en modo incógnito** con sesión iniciada en `/admin`.
  2. En la ventana principal, cambiar la contraseña en `/admin/account`.
  3. Confirmar redirección automática a `/admin/login?passwordChanged=1`.
  4. Recargar la **ventana incógnito** → debe cerrarse automáticamente (`307` a `/admin/login`) porque `sessionVersion` cambió.
  5. Intentar iniciar sesión con la contraseña anterior → debe fallar (`401`).
  6. Iniciar sesión con la nueva contraseña → debe ingresar correctamente a `/admin`.
  *(Si se realizó con contraseña temporal de prueba, restaurar finalmente la contraseña definitiva del fotógrafo).*

---

## 3. Guía Específica de Validación de Subidas en Vercel Preview (Phase 2B.5)

Esta es la puerta obligatoria para aprobar **Phase 2B.5**. Ejecutar sobre la URL de **Vercel Preview** con DevTools (`Network` + `Console`) abiertos y acceso de solo lectura al panel de Vercel Blob (`edward-barradas-studio-blob`, región `IAD1`) y Sanity Assets:

### Preparación de archivos de prueba locales
- **Archivo A (pequeño):** Fotografía real JPEG/WebP/PNG de `0.5–2 MB`.
- **Archivo B (grande, ~35–40 MB):** Fotografía original de alta resolución JPEG/PNG de `35–39.5 MB` (no superar `40.0 MB` exactos).
- **Lote C (múltiple):** `3 a 5` imágenes reales variadas (`2–10 MB` cada una).
- **Archivo D (inválido):** Un archivo `.pdf` o `.txt` renombrado a `.jpg` (para validar detección de firma binaria / magic bytes) y un archivo `> 40 MB` (para validar rechazo por tamaño).

### Casos de prueba paso a paso en `/admin/photos` y `AssetPickerModal`

1. **Subida de archivo pequeño (Archivo A):**
   - Arrastrar o seleccionar Archivo A en `/admin/photos` (sin colección seleccionada o hacia una colección de prueba).
   - Verificar transición real de estados: `En cola...` → `Paso 1/2 · Subiendo original (X% · MB / MB)` → `Paso 2/2 · Verificando y transfiriendo a Sanity Assets...` → `Verificado en Sanity (W×H)`.
   - **Verificación en Network:** `POST /api/admin/uploads/init` (`200`), subida directa a Blob privado, `POST /api/admin/uploads/commit` (`201`, sin timeout).
2. **Subida de archivo grande 35–40 MB (Archivo B — Prueba Crítica):**
   - Subir Archivo B y cronometrar ambos pasos (Blob + Commit en Fluid Compute con `maxDuration = 60`).
   - Confirmar que el progreso del Paso 1/2 avanza con bytes reales y que el Paso 2/2 termina con `201` y `Verificado en Sanity (W×H)` sin error `504` ni `413` (confirmando que el binario nunca pasó por el cuerpo de una API route estándar de Vercel).
   - **Verificación en Sanity:** Abrir el asset recién creado en `AssetPickerModal` (o Sanity) y confirmar que sus dimensiones (`width × height`) y peso (`size` en bytes) coinciden exactamente con el archivo original.
3. **Verificación de eliminación del Blob temporal:**
   - Revisar el store privado `edward-barradas-studio-blob` (`IAD1`) en el dashboard de Vercel inmediatamente después del commit exitoso.
   - Confirmar que **NO queda ningún archivo residual** bajo el prefijo temporal para Archivo A ni Archivo B.
   - Confirmar además que el store sigue configurado como **Private** y que la URL pública final del portfolio apunta exclusivamente a `https://cdn.sanity.io/...` (nunca a una URL de Vercel Blob).
4. **Carga múltiple concurrente (Lote C):**
   - Seleccionar simultáneamente las 3–5 imágenes del Lote C.
   - Verificar en `Network` que como máximo `2` archivos suben en paralelo (`MAX_CONCURRENT_UPLOADS = 2`), que el progreso global del lote y el progreso por archivo se actualizan independientemente, y que todos quedan verificados en Sanity.
5. **Cancelación en vuelo y limpieza temporal:**
   - Iniciar la subida de Archivo B (35–40 MB) y pulsar `Cancelar` mientras está en `Paso 1/2 · Subiendo original`.
   - Confirmar que el ítem cambia a `Carga cancelada por el usuario.`, que se dispara `POST /api/admin/uploads/cleanup` y que no queda ningún archivo huérfano en `edward-barradas-studio-blob`.
6. **Reintento tras fallo sin duplicar exitosos:**
   - En un lote con 2 archivos, desconectar brevemente la red (DevTools → `Network → Offline`) durante el segundo archivo para provocar fallo, restaurar red y pulsar `Reintentar` (o `Reintentar fallidos`).
   - Confirmar que el archivo que ya había sido exitoso **no** se vuelve a subir ni genera duplicados en Sanity, y que solo el fallido completa su carga y limpia su Blob temporal.
7. **Rechazo de archivos inválidos (Archivo D):**
   - Intentar subir el archivo `> 40 MB` → rechazado inmediatamente con mensaje de límite de 40 MB.
   - Intentar subir el `.txt`/`.pdf` renombrado a `.jpg` → el servidor rechaza la firma binaria real en el commit y limpia el Blob temporal sin crear asset en Sanity.
8. **Limpieza post-prueba:**
   - Eliminar la colección/imágenes de prueba desde `/admin` para dejar el dataset limpio con los `53` assets originales.

---

## 4. Pruebas de `/studio` y del Sitio Público (Escritorio y Móvil)

### 4.1 Sanity Studio (`/studio`)
- [ ] Abrir `/studio` en Vercel Preview → carga correctamente (`200`), permite autenticarse con cuenta de Sanity y muestra `Site Settings`, `Collections`, `Instagram Posts` y la pestaña `Media`.
- [ ] **Confirmación de seguridad:** Verificar que la pestaña **Vision** (`@sanity/vision`) **NO aparece** en el menú superior de `/studio` en Preview/Producción (restringida a `development` en `sanity.config.ts`).
- [ ] Confirmar que `private.admin-credentials` no aparece en la estructura de documentos de `/studio`.

### 4.2 Sitio Público — Escritorio (`>= 1280px`) y Móvil (`375px–430px`)
- [ ] **Portada (`/`):**
  - Hero, Navbar pegajosa al hacer scroll, 3 colecciones en `Trabajo Seleccionado` (con `my choice` en 3.ª posición si existe), sección `Sobre mí`, 8 tarjetas en `Diario de Instagram`, `Capacidades & Servicios`, `Contacto` mostrando `"Disponible para Nuevos Proyectos"` y `Footer`.
  - En móvil: menú hamburguesa abre y cierra con botón y con tecla `Escape`; carrusel de colecciones y de servicios permiten deslizar y tocar cómodamente los puntos de paginación (área táctil ampliada WCAG 2.5.8).
- [ ] **Galería (`/gallery`):**
  - Cambio fluido entre `Todas las Fotos` y `Por Colección`; búsqueda por nombre y `#etiqueta` funcional.
  - Navegación por teclado (`Tab`, `Enter`/`Space`) sobre `MasonryCard` y `CollectionCard`.
  - `PhotoLightbox`: textos en español (`Cerrar`, `Archivo Editorial`, `Foto anterior`, `Siguiente foto`), navegación con flechas del teclado y cierre con `Escape`.
- [ ] **Prueba crítica de `Lightbox.tsx` en OS Dark Mode:**
  - Activar **Modo Oscuro del sistema operativo** (Windows/macOS/iOS/Android), abrir una colección desde `/` o `/gallery` → confirmar que el `Lightbox` mantiene fondo crema `#f5f1ea` y texto oscuro `#1a1a1a` **totalmente legible** (sin fondo `#0d0d0d` ni texto invisible).
- [ ] **SEO y encabezados HTTP (en Preview):**
  - Comprobar `/robots.txt` (bloquea `/admin`, `/studio`, `/api`), `/sitemap.xml` (lista `/` y `/gallery`), etiquetas `og:title` / `og:image` en `<head>` y encabezados `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options` (`SAMEORIGIN` en `/`, `DENY` en `/admin`).
  - Ejecutar **Lighthouse** (Móvil y Escritorio) en Preview para medir LCP, CLS, INP, Accesibilidad y SEO reales.

---

## 5. Resultados de las Pruebas Automatizadas Locales Ejecutadas

Se ejecutó una **nueva suite de integración local autenticada no destructiva** (`test_admin_acceptance.cjs`) contra `next start` (`NODE_ENV=production`) usando un documento aislado `private.admin-credentials-test-acceptance` (eliminado automáticamente al concluir), sumada a las verificaciones técnicas previas:

| Suite / Verificación | Resultado | Evidencia |
| :--- | :---: | :--- |
| `npx tsc --noEmit` | **PASS** | `0` errores |
| `npm run lint` | **PASS** | `0` errores, `0` advertencias |
| `npx next build --webpack` | **PASS** | `22/22` páginas estáticas/SSG + todas las rutas dinámicas y `/studio` |
| Suite HTTP pública, headers y guardas sin sesión (`verify_remediation.cjs`) | **19 / 19 PASS** | Headers globales + HSTS, `X-Frame-Options: DENY` en `/admin`, `/robots.txt`, `/sitemap.xml`, `/studio` `200`, `/admin` `307`, 5 APIs `401`, CSRF `403` |
| **Nueva suite autenticada de módulos `/admin` (`test_admin_acceptance.cjs`)** | **21 / 21 PASS** | Login inválido (`401`), login válido (`200` + cookie `HttpOnly`), `/api/admin/auth/session` (`200`), SSR `200` en las 6 páginas (`/admin`, `/collections`, `/photos`, `/settings`, `/instagram`, `/account`), GET `200` en las 4 APIs de lectura (`3` colecciones, `53` assets, `siteSettings`, `8` posts IG), rechazos de validación (`>40 MB` → `400`, MIME PDF → `400`, ticket alterado → `403`, `javascript:` URL en IG → `400`, contraseña `<12` → `400`), cookie alterada → `401`, logout (`Max-Age=0`), y dataset de producción verificado intacto (`53` assets, `3` colecciones, `8` posts IG, `0` docs `private.*`) |
| **Fallos detectados en pruebas locales** | **0 fallos** | Ninguna regresión funcional ni de seguridad |

---

## 6. Pasos Pendientes Antes del Cierre Definitivo

1. **Decisión sobre commits y migración Sanity 6:** Confirmar si deseas commitear y subir el estado actual (Next.js `16.5.1` + remedios P0/P1 + overrides) a una rama de Preview ahora, o aplicar primero **Option B** (`sanity@6.28.2`, documentada en `docs/sanity-security-migration-assessment.md`).
2. **Despliegue manual en Vercel Preview (usuario):** Crear el despliegue Preview desde tu repositorio Git y ejecutar las secciones **2, 3 y 4** de esta guía (en especial la subida real de `35–40 MB` y confirmación de borrado en `edward-barradas-studio-blob`).
3. **Parche de seguridad Next.js `16.5.x` (15 de diciembre de 2026):** Instalar el parche oficial publicado el 15 de diciembre y revisar manualmente el aviso de integración de Vercel según `docs/project-closure-checklist.md`.
4. **Promoción a Producción:** Solo tras aprobar Preview y el parche del 15 de diciembre.
