# Informe Integral del Proyecto: CareConnect (`caregiving-system`)

**Plataforma Full-Stack de Conexión, Verificación Documental y Contratación de Cuidadores Profesionales**

* **Proyecto:** CareConnect (`caregiving-system`)
* **Arquitectura:** Monorepo Full-Stack (`apps/backend` + `apps/frontend`) con Bun Workspaces
* **Repositorio:** [https://github.com/ItzDsgM/caregiving-system](https://github.com/ItzDsgM/caregiving-system)
* **Despliegue en Producción (Render + Neon PostgreSQL):**
  * **API REST:** `/api/v1` (p. ej. `https://caregiving-system.onrender.com/api/v1` / `careconnect-backend`)
  * **Documentación Swagger (OpenAPI 3.0):** `/api/v1/docs`
  * **URL Pública de Poblamiento Idempotente (Neon Seed):** `GET /api/v1/seed` (Backend) y `/seed` (Frontend)
  * **Verificación de Estado del Seed (Solo lectura):** `GET /api/v1/seed/status`
* **Fecha del Informe:** Diciembre 2026

> *Nota:* El repositorio conserva [`INFORME.md`](./INFORME.md) como entregable histórico del taller inicial de Backend. El presente documento (`INFORME_PROYECTO.md`) consolida de forma actualizada **todas las funcionalidades implementadas a lo largo de todo el proyecto** (Backend, Seguridad, Frontend, Sistema de Diseño y Animaciones, Despliegue en Render/Neon, Seed Público Idempotente y Pruebas).

---

## 1. Resumen Ejecutivo y Evolución de lo Realizado

**CareConnect** es una plataforma integral diseñada para conectar familias/clientes en Colombia que requieren cuidado domiciliario (adulto mayor, cuidado infantil, apoyo a discapacidad cognitiva y asistencia en discapacidad física/rehabilitación) con cuidadores profesionales verificados.

El desarrollo del proyecto se ejecutó en cinco grandes fases acumulativas:

1. **Arquitectura Backend Empresarial (`apps/backend`):** API RESTful en **NestJS 12 + TypeORM + PostgreSQL 16** compuesta por **11 controladores y 10 módulos de dominio**, con transacciones ACID (`QueryRunner`), carga de archivos (`Multer`), notificaciones por eventos (`@nestjs/event-emitter`), documentación OpenAPI 3.0 en el 100% de los endpoints y cobertura de pruebas superior al 97%.
2. **Seguridad Avanzada y Hardening (Auditoría de Código):** Implementación de autenticación en dos factores (**2FA TOTP RFC 6238**) con token de desafío firmado (`challengeToken`), invalidación activa de sesiones por logout (`lastLogoutAt`), recuperación de contraseña anti-enumeración, control de acceso basado en roles (**RBAC**), modelo de privacidad diferencial (**Privacy Guard**) y remediación de hallazgos de seguridad (prevención de *path traversal* en eliminación de documentos, revocación automática de insignia verificada, normalización de correos y optimización de consultas).
3. **Aplicación Web Frontend Completa (`apps/frontend`):** Construcción end-to-end sobre **Next.js 16.4 (App Router)**, **React 19.3**, **TypeScript** y **Tailwind CSS v4** con **5 Route Groups** y **41 rutas compiladas**, cubriendo el catálogo público, flujos de autenticación/2FA con código QR, Portal de Cliente, Portal de Cuidador y Consola de Administración, además de protección de rutas en el borde mediante `proxy.ts`.
4. **Sistema de Diseño y Motor de Animaciones Modernas:** Implementación del lenguaje visual *"Clinical Calm + Operational Precision"* y de **7 patrones de animación modernos sin dependencias externas** (`app/motion.css`, `lib/motion.ts`, `components/motion/*` con `<ViewTransition>`, `@starting-style`, CSS Anchor Positioning, `AnimatedNumber`, `ScrollReveal` y `AuthDynamicPhrases`), junto con catálogos embebidos dentro de los portales (`/client/caregivers` y `/caregiver/job-offers`).
5. **Despliegue Cloud (Render + Neon) y Poblamiento Público Idempotente:** Configuración de `render.yaml`, Dockerfiles *multi-stage*, soporte automático de SSL para **Neon PostgreSQL**, y creación de la URL pública `GET /api/v1/seed` (acompañada de `GET /api/v1/seed/status` y la vista pública `/seed`) que **verifica primero en base de datos si el seed ya se ejecutó** antes de poblar Neon una única vez sin requerir inicio de sesión ni permisos de administrador.

---

## 2. Arquitectura General del Sistema

```mermaid
flowchart TB
    User["Navegador Web (Visitante / Cliente / Cuidador / Admin)"]

    subgraph Frontend["apps/frontend — Next.js 16.4 (Render)"]
        Proxy["proxy.ts (RBAC Middleware via cookie cc_token)"]
        PublicPages["(public): /, /caregivers, /job-offers, /seed"]
        AuthPages["(auth): /login, /login/2fa, /register/*, /forgot-password, /reset-password"]
        Portals["Portales Privados: (client), (caregiver), (admin)"]
        ApiClient["lib/api.ts (Cliente tipado 1:1 con /api/v1)"]
    end

    subgraph Backend["apps/backend — NestJS 12 (Render)"]
        Pipeline["Helmet · CORS · ThrottlerGuard · ValidationPipe · HttpExceptionFilter"]
        PublicSeed["SeedController (GET /api/v1/seed, /seed/status — Público)"]
        Guards["JwtAuthGuard · RolesGuard (@Roles)"]
        Modules["10 Módulos de Dominio (Auth, Users, Caregivers, JobOffers, Applications, ContactRequests, Reviews, History, Reports, Admin)"]
        Swagger["Swagger UI (/api/v1/docs)"]
    end

    subgraph Data["Persistencia y Archivos"]
        Neon[("Neon PostgreSQL (SSL) / PostgreSQL 16 Local")]
        Uploads["Almacenamiento Documental (uploads/documents)"]
    end

    User --> Proxy
    Proxy --> PublicPages
    Proxy --> AuthPages
    Proxy --> Portals
    PublicPages --> ApiClient
    AuthPages --> ApiClient
    Portals --> ApiClient

    ApiClient -->|"HTTP/JSON + Bearer JWT"| Pipeline
    User -->|"Acceso directo navegador"| Pipeline
    Pipeline --> PublicSeed
    Pipeline --> Swagger
    Pipeline --> Guards
    Guards --> Modules
    PublicSeed --> Neon
    Modules --> Neon
    Modules --> Uploads
```

### Stack Tecnológico Completo

| Capa | Tecnología / Herramienta | Versión / Detalle |
| :--- | :--- | :--- |
| **Monorepo y Runtime** | Bun Workspaces + Node.js | Bun 1.x / Node 24 LTS (`apps/backend`, `apps/frontend`) |
| **Backend** | NestJS + TypeScript | `@nestjs/common` 12.x, Express 5, TypeScript 6 |
| **ORM y Persistencia** | TypeORM + PostgreSQL | `typeorm` 1.1.x, `pg` 8.23.x, Neon PostgreSQL (SSL) / Docker PG 16 |
| **Seguridad Backend** | Passport JWT, Bcrypt, Helmet, Throttler, TOTP | `@nestjs/jwt`, `bcrypt` (cost >= 10), TOTP RFC 6238 propio |
| **Documentación API** | Swagger / OpenAPI 3.0 + Postman | `@nestjs/swagger` en `/api/v1/docs`, colecciones en `apps/backend/postman/` |
| **Frontend** | Next.js (App Router) + React + Tailwind CSS | Next.js `16.4.6` (Turbopack, Cache Components, PPR), React `19.3.0`, Tailwind `4.3.3` |
| **UI, Iconos y 2FA** | Lucide React + QRCode + CSS Moderno | `lucide-react`, `qrcode`, `<ViewTransition>`, `@starting-style`, Anchor Positioning |
| **Calidad y Pruebas** | Jest, Supertest, Newman, Oxlint, ESLint | 34 suites unitarias (392 tests), 59 tests E2E, Newman CI |
| **Infraestructura** | Docker Multi-Stage, Render, Neon, GitHub Actions | `render.yaml`, `docker-compose.yml`, `.github/workflows/ci.yml` y `deploy.yml` |

---

## 3. Modelo de Datos y Persistencia (PostgreSQL / Neon)

El esquema relacional gestionado por TypeORM consta de **8 entidades** persistentes:

```mermaid
erDiagram
    USERS ||--o| CAREGIVER_PROFILES : "tiene perfil profesional (1:1)"
    CAREGIVER_PROFILES ||--o{ CAREGIVER_DOCUMENTS : "adjunta documentos KYC (1:N)"
    USERS ||--o{ JOB_OFFERS : "publica ofertas como CLIENT (1:N)"
    JOB_OFFERS ||--o{ APPLICATIONS : "recibe postulaciones (1:N)"
    USERS ||--o{ APPLICATIONS : "se postula como CAREGIVER (1:N)"
    USERS ||--o{ CONTACT_REQUESTS : "envia/recibe solicitudes (1:N)"
    USERS ||--o{ REVIEWS : "califica/es calificado (1:N)"

    USERS {
        uuid id PK
        string email UK
        string password
        string firstName
        string lastName
        string phone
        enum role
        boolean isActive
        text suspensionReason
        boolean isTwoFactorEnabled
        string twoFactorSecret
        timestamptz lastLogoutAt
    }

    CAREGIVER_PROFILES {
        uuid id PK
        uuid userId FK
        text bio
        int yearsOfExperience
        enum_array specialties
        decimal hourlyRate
        decimal dailyRate8h
        decimal dailyRate12h
        decimal overnightRate
        string city
        text_array neighborhoods
        jsonb availability
        decimal ratingAverage
        int totalReviews
        boolean isDocumentVerified
        boolean isPublic
    }

    CAREGIVER_DOCUMENTS {
        uuid id PK
        uuid caregiverProfileId FK
        enum documentType
        string fileUrl
        enum verificationStatus
        text adminNotes
    }

    JOB_OFFERS {
        uuid id PK
        uuid clientId FK
        string title
        text description
        enum careType
        string locationCity
        string locationZone
        date startDate
        date endDate
        jsonb requiredSchedule
        decimal budgetMin
        decimal budgetMax
        enum status
    }

    APPLICATIONS {
        uuid id PK
        uuid jobOfferId FK
        uuid caregiverId FK
        text coverLetter
        decimal proposedRate
        enum status
    }

    CONTACT_REQUESTS {
        uuid id PK
        uuid clientId FK
        uuid caregiverId FK
        text initialMessage
        enum status
        timestamptz respondedAt
    }

    REVIEWS {
        uuid id PK
        uuid caregiverId FK
        uuid clientId FK
        int rating
        text comment
    }

    SEED_EXECUTIONS {
        uuid id PK
        string seedKey UK
        jsonb summary
        timestamptz executedAt
    }
```

### Enums de Dominio
* `UserRole`: `CAREGIVER`, `CLIENT`, `ADMIN`
* `CareSpecialty`: `ELDERLY_CARE`, `COGNITIVE_DISABILITY`, `PHYSICAL_DISABILITY`, `CHILD_CARE`
* `DocumentType`: `ID_CARD`, `CRIMINAL_RECORD`, `HEALTH_CERTIFICATE`, `ACADEMIC_DEGREE`
* `VerificationStatus`: `PENDING`, `APPROVED`, `REJECTED`
* `JobOfferStatus`: `OPEN`, `CLOSED`, `CANCELLED`
* `ApplicationStatus`: `PENDING`, `ACCEPTED`, `REJECTED`
* `ContactRequestStatus`: `PENDING`, `ACCEPTED`, `REJECTED`
* `DayOfWeek`: `MONDAY` .. `SUNDAY`
* `ShiftType`: `MORNING`, `AFTERNOON`, `NIGHT`, `FULL_TIME`

### Garantías de Persistencia, Neon SSL y Transacciones ACID
* **Compatibilidad automática con Neon PostgreSQL (`AppModule`):** Soporta `DATABASE_URL` y detecta automáticamente SSL cuando `DB_SSL=true`, cuando la URL contiene `sslmode=require|verify-ca|verify-full`, o cuando el host no es local (`localhost` / `127.0.0.1`), configurando `ssl: { rejectUnauthorized: false }`.
* **Transacciones Atómicas con `QueryRunner`:**
  * **Registro de cuidador (`AuthService.register` / `bulkRegister`):** Crea `User` e inicializa `CaregiverProfile` en una misma transacción con rollback ante cualquier error.
  * **Creación masiva (`AdminService.bulkCreateUsers`, `JobOffersService.bulkCreate`):** Garantiza inserción todo-o-nada ante duplicados o fallos.
  * **Calificaciones (`ReviewsService.createReview`):** Inserta la reseña y recalcula atómicamente `ratingAverage` y `totalReviews` en `caregiver_profiles`.

---

## 4. Seguridad, Autenticación, Autorización y Privacidad

1. **Autenticación JWT y 2FA (TOTP RFC 6238):**
   * Login con credenciales (`POST /api/v1/auth/login`) protegido por contraseñas hasheadas con Bcrypt.
   * Si el usuario tiene 2FA activo, el login responde `{ isTwoFactorRequired: true, email, challengeToken, message }` emitiendo un token de desafío temporal firmado.
   * El usuario completa el desafío en `POST /api/v1/auth/2fa/authenticate` con el código de 6 dígitos (Google Authenticator, Authy, 1Password) y su `challengeToken`.
   * Generación de secreto Base32 + URI `otpauth://` renderizado como **código QR en el frontend** (`/client|caregiver|admin/settings/security`).
2. **Revocación Activa de Sesión (Logout):**
   * `POST /api/v1/auth/logout` actualiza `user.lastLogoutAt`. `JwtStrategy` rechaza cualquier token emitido antes de `lastLogoutAt`, invalidando sesiones robadas o cerradas.
3. **Recuperación de Contraseña Segura:**
   * `POST /api/v1/auth/forgot-password` evita enumeración de correos y almacena el token de recuperación hasheado con expiración.
   * `POST /api/v1/auth/reset-password` valida vigencia y sustituye la contraseña.
4. **Control de Acceso Basado en Roles (RBAC) en Doble Capa:**
   * **Backend:** `JwtAuthGuard` + `RolesGuard` + `@Roles(...)` en cada controlador y endpoint; bloqueo de auto-registro como `ADMIN` y protección contra la degradación del último administrador activo.
   * **Frontend (`apps/frontend/proxy.ts`):** Intercepta `/client/*`, `/caregiver/*` y `/admin/*`, valida presencia, expiración y rol del JWT en la cookie `cc_token`, redirigiendo a `/login?redirect=...` si no hay sesión o a `/forbidden` si el rol no corresponde.
5. **Modelo Privacy Guard (Desbloqueo Progresivo de Contacto):**
   * Teléfonos, correos electrónicos y enlaces directos de WhatsApp (`https://wa.me/...`) permanecen ocultos en el catálogo público, ofertas y solicitudes pendientes.
   * Solo se desbloquean al pasar una postulación (`PATCH /applications/:id/status`) o una solicitud directa (`PATCH /contact-requests/:id/respond`) a estado `ACCEPTED`.
6. **Hardening HTTP y Moderación en Cascada:**
   * `Helmet`, `CORS` configurable por entorno, `ThrottlerGuard` global (100 peticiones/minuto), `ValidationPipe` global con `whitelist: true` y `forbidNonWhitelisted: true`, `ClassSerializerInterceptor` (`@Exclude()` en hashes y secretos), `HttpExceptionFilter` con formato estándar y protección contra *path traversal* al eliminar archivos cargados.
   * **Insignia Verificada Automática:** `isDocumentVerified` solo se activa cuando el cuidador tiene aprobados tanto `ID_CARD` como `CRIMINAL_RECORD`, y se revoca automáticamente si un documento pasa a `REJECTED`.
   * **Suspensión en Cascada:** Suspender un `CAREGIVER` oculta su perfil (`isPublic: false`); suspender un `CLIENT` cancela automáticamente sus ofertas `OPEN`.

---

## 5. Catálogo Completo de Endpoints de la API Backend (`/api/v1`)

Todos los endpoints están prefijados bajo `/api/v1` y documentados interactivamente en Swagger (`/api/v1/docs`).

### 5.1. Autenticación (`/api/v1/auth`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Público | Registra un `CLIENT` o `CAREGIVER` (crea perfil profesional automáticamente en transacción). |
| `POST` | `/auth/bulk-register` | Público | Registro masivo atómico de múltiples cuentas. |
| `POST` | `/auth/login` | Público | Autentica credenciales; devuelve JWT o desafío 2FA con `challengeToken`. |
| `POST` | `/auth/2fa/generate` | Autenticado | Genera secreto Base32 y URL `otpauth://` para vincular app autenticadora. |
| `POST` | `/auth/2fa/enable` | Autenticado | Valida código TOTP de 6 dígitos y activa 2FA. |
| `POST` | `/auth/2fa/disable` | Autenticado | Valida código TOTP y desactiva 2FA. |
| `POST` | `/auth/2fa/authenticate` | Público | Resuelve desafío 2FA (`email`, `code`, `challengeToken`) y emite JWT final. |
| `POST` | `/auth/logout` | Autenticado | Registra `lastLogoutAt` e invalida tokens previos del usuario. |
| `POST` | `/auth/forgot-password` | Público | Inicia recuperación de contraseña (respuesta anti-enumeración). |
| `POST` | `/auth/reset-password` | Público | Restablece contraseña mediante token temporal vigente. |

### 5.2. Usuarios (`/api/v1/users`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/users/me` | Autenticado | Obtiene el perfil del usuario autenticado (con `caregiverProfile` si aplica). |
| `PATCH` | `/users/me` | Autenticado | Actualiza nombre, apellido y teléfono del usuario autenticado. |
| `DELETE` | `/users/me` | Autenticado | Elimina la cuenta del usuario autenticado. |

### 5.3. Cuidadores (`/api/v1/caregivers`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/caregivers/search` | Público | Motor de búsqueda facetada (especialidad, ciudad, rango de tarifa, rating mínimo, solo verificados, ordenamiento y paginación). |
| `GET` | `/caregivers/:id` | Público | Detalle público de un cuidador (datos personales enmascarados, solo documentos aprobados). |
| `GET` | `/caregivers/me` | `CAREGIVER` | Obtiene el perfil profesional completo y todos los documentos del cuidador en sesión. |
| `PATCH` | `/caregivers/me` | `CAREGIVER` | Actualiza biografía, experiencia, especialidades, tarifas (hora, 8h, 12h, nocturna), ciudad, barrios, cobertura y horario semanal. |
| `POST` | `/caregivers/me/documents` | `CAREGIVER` | Carga documentos probatorios (`multipart/form-data` con Multer: PDF/JPG/PNG). |
| `DELETE` | `/caregivers/me/documents/:id` | `CAREGIVER` | Elimina un documento propio y su archivo físico de forma segura. |

### 5.4. Ofertas de Trabajo (`/api/v1/job-offers`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/job-offers` | Público | Lista paginada de ofertas abiertas con filtros (ciudad, tipo de cuidado, presupuesto mínimo/máximo). |
| `GET` | `/job-offers/:id` | Público | Detalle completo de una oferta específica (fechas, cronograma, presupuesto, zona). |
| `POST` | `/job-offers` | `CLIENT` | Publica una nueva oferta de empleo. |
| `POST` | `/job-offers/bulk` | `CLIENT` | Publicación masiva de ofertas dentro de una transacción atómica. |
| `GET` | `/job-offers/my-offers` | `CLIENT` | Lista las ofertas creadas por el cliente con contador de postulaciones. |
| `PATCH` | `/job-offers/:id` | `CLIENT` | Edita una oferta propia abierta. |
| `PATCH` | `/job-offers/:id/status` | `CLIENT` | Cambia el estado de la oferta (`CLOSED` o `CANCELLED`). |
| `POST` | `/job-offers/:id/apply` | `CAREGIVER` | Postula al cuidador con carta de presentación y tarifa propuesta (previene duplicados). |
| `GET` | `/job-offers/:id/applications` | `CLIENT` | Lista los postulantes recibidos en una oferta propia. |

### 5.5. Postulaciones (`/api/v1/applications`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/applications/my-applications` | `CAREGIVER` | Historial de postulaciones realizadas por el cuidador con detalle de cada oferta. |
| `PATCH` | `/applications/:id/status` | `CLIENT` | Acepta o rechaza una postulación; al aceptar (`ACCEPTED`) desbloquea teléfono, correo y enlace de WhatsApp. |

### 5.6. Solicitudes de Contacto Directo (`/api/v1/contact-requests`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `POST` | `/contact-requests` | `CLIENT` | Envía una solicitud de contacto directo a un cuidador público disponible. |
| `GET` | `/contact-requests/sent` | `CLIENT` | Lista las solicitudes enviadas por el cliente y sus estados. |
| `GET` | `/contact-requests/received` | `CAREGIVER` | Lista las solicitudes recibidas por el cuidador. |
| `GET` | `/contact-requests/:id` | Autenticado | Consulta una solicitud concreta (solo participantes autorizados). |
| `PATCH` | `/contact-requests/:id/respond` | `CAREGIVER` | Acepta o rechaza la solicitud; al aceptar revela datos de contacto y WhatsApp. |

### 5.7. Reseñas y Reputación (`/api/v1/caregivers/:caregiverId/reviews`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/caregivers/:caregiverId/reviews` | Público | Lista paginada de reseñas verificadas de un cuidador. |
| `POST` | `/caregivers/:caregiverId/reviews` | `CLIENT` | Crea una calificación (1–5 estrellas y comentario) verificando servicio previo y recalculando el promedio atómicamente. |

### 5.8. Historial Bidireccional (`/api/v1/history`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/history/my-history` | `CLIENT` / `CAREGIVER` | Retorna dinámicamente el historial del rol autenticado con filtros y cálculo automático de duración y ciclo de vida (`SCHEDULED`, `ONGOING`, `COMPLETED`). |
| `GET` | `/history/client` | `CLIENT` | Historial de cuidadores contratados por el cliente con datos sanitizados. |
| `GET` | `/history/caregiver` | `CAREGIVER` | Historial de servicios prestados por el cuidador. |

### 5.9. Reportes Analíticos (`/api/v1/reports`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/reports/summary` | `ADMIN` | Resumen ejecutivo consolidado (total de ofertas, servicios contratados, modalidad predominante, zona líder y top 5 zonas). |
| `GET` | `/reports/client-modality` | `ADMIN` | Desglose por modalidad de cuidado (tasa de cumplimiento, participación de mercado, presupuestos promedio y cuidadores disponibles). |
| `GET` | `/reports/top-zones` | `ADMIN` | Ranking de ciudades y zonas con mayor demanda y servicios completados. |

### 5.10. Administración (`/api/v1/admin`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/admin/documents/pending` | `ADMIN` | Cola de documentos KYC pendientes de moderación. |
| `PATCH` | `/admin/documents/:id/verify` | `ADMIN` | Aprueba o rechaza un documento (notas obligatorias en rechazo) y recalcula `isDocumentVerified`. |
| `PATCH` | `/admin/documents/bulk-verify` | `ADMIN` | Moderación en lote de múltiples documentos. |
| `POST` | `/admin/users/bulk` | `ADMIN` | Aprovisionamiento masivo de cuentas de cualquier rol en transacción. |
| `PATCH` | `/admin/users/:id/status` | `ADMIN` | Suspende (con motivo obligatorio y efectos en cascada) o reactiva una cuenta. |
| `PATCH` | `/admin/users/:id/role` | `ADMIN` | Asigna o modifica el rol RBAC de un usuario (protege al último administrador activo). |
| `POST` | `/admin/seed` | `ADMIN` | Ejecuta el seed administrativo bajo demanda y sincroniza el marcador de ejecución. |

### 5.11. Poblamiento Público e Idempotente para Neon (`/api/v1/seed`)
| Método | Ruta | Acceso | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/seed` | **Público (sin auth ni rol)** | **Al abrir la URL verifica primero si el seed ya se ejecutó en Neon/PostgreSQL.** Si no se ha ejecutado, puebla toda la base de datos y registra la ejecución; si ya se ejecutó, no modifica nada e informa `alreadyExecuted: true`. |
| `GET` | `/seed/status` | **Público (sin auth ni rol)** | Consulta de solo lectura que indica si el seed inicial ya fue ejecutado, su fecha registrada y los conteos actuales en base de datos. |

---

## 6. Mecanismo de Poblamiento de Base de Datos (Neon Seed Público)

Para facilitar el despliegue en **Render + Neon PostgreSQL** sin depender de consola remota ni de iniciar sesión como administrador, el proyecto incluye un sistema de poblamiento automático con verificación previa e idempotencia estricta:

### Cómo Funciona al Abrir la URL
1. **Acceso Universal (sin importar si es admin o no):**
   * **Backend directo (JSON):** abrir `https://<tu-backend>/api/v1/seed` en cualquier navegador (o con `curl`).
   * **Frontend visual:** abrir `https://<tu-frontend>/seed`, que invoca automáticamente `GET /api/v1/seed` al cargar la página y presenta el estado, conteos y credenciales listas para copiar.
2. **Verificación Previa en Base de Datos (`AdminSeedService.seedIfNotExecuted`):**
   * **Paso 1 — Tabla de control persistente (`seed_executions`):** Consulta si ya existe un registro con `seedKey = 'initial-dataset-v1'`. Si existe, **detiene el proceso inmediatamente** y devuelve `alreadyExecuted: true, executed: false` con la fecha exacta `executedAt` y los conteos vivos.
   * **Paso 2 — Detección de poblamiento previo (compatibilidad legada):** Si no existiera aún registro en `seed_executions` (por ejemplo, si Neon se pobló anteriormente vía CLI o `POST /api/v1/admin/seed`), verifica si los 4 usuarios demo y las 2 ofertas base ya existen. Si están presentes, sincroniza el marcador en `seed_executions` y retorna `alreadyExecuted: true, executed: false` sin duplicar registros. *(Nota: si únicamente existe `admin@careconnect.com` creado al arrancar con `ADMIN_AUTO_SEED=true`, el verificador identifica correctamente que el dataset completo **aún no** ha sido poblado y procede a ejecutarlo).*
   * **Paso 3 — Protección contra concurrencia:** Un candado asíncrono serializado en memoria (`seedOperationLock`) evita carreras por doble clic o recargas simultáneas, y la restricción `UNIQUE` sobre `seed_executions.seedKey` protege entornos con múltiples réplicas.
3. **Ejemplo de Respuesta JSON (`GET /api/v1/seed`):**
   * **Primera apertura:**
     ```json
     {
       "alreadyExecuted": false,
       "executed": true,
       "seedKey": "initial-dataset-v1",
       "executedAt": "2026-12-01T22:30:00.000Z",
       "message": "Database seeded successfully on first execution.",
       "counts": {
         "users": 5,
         "caregivers": 2,
         "clients": 2,
         "jobOffers": 2,
         "applications": 2,
         "contactRequests": 2,
         "reviews": 1
       }
     }
     ```
   * **Aperturas posteriores:**
     ```json
     {
       "alreadyExecuted": true,
       "executed": false,
       "seedKey": "initial-dataset-v1",
       "executedAt": "2026-12-01T22:30:00.000Z",
       "message": "Database seed has already been executed previously. No changes were made.",
       "counts": {
         "users": 5,
         "caregivers": 2,
         "clients": 2,
         "jobOffers": 2,
         "applications": 2,
         "contactRequests": 2,
         "reviews": 1
       }
     }
     ```

### Datos Poblados y Credenciales de Prueba

| Rol | Nombre | Correo Electrónico | Contraseña | Detalles Sembrados |
| :--- | :--- | :--- | :--- | :--- |
| **ADMIN** | System Admin | `admin@careconnect.com` | `AdminSecret123!` | Cuenta administradora principal (configurable vía `ADMIN_EMAIL` / `ADMIN_PASSWORD`). |
| **CAREGIVER** | María Gómez | `maria.gomez@careconnect.com` | `Password123!` | Perfil público en Cali (`$35.000/h`, 8 años exp.), 2 documentos `APPROVED` (`ID_CARD`, `CRIMINAL_RECORD`), insignia verificada, rating `5.0`, postulación aceptada y solicitud aceptada. |
| **CAREGIVER** | Carlos Ruiz | `carlos.ruiz@careconnect.com` | `Password123!` | Fisioterapeuta en Cali (`$40.000/h`, 5 años exp.), 1 documento `PENDING` para probar la cola de moderación admin, postulación pendiente y solicitud pendiente. |
| **CLIENT** | Juan Pérez | `juan.perez@careconnect.com` | `Password123!` | Oferta abierta de cuidado de adulto mayor en Ciudad Jardín, solicitud pendiente a Carlos y reseña verificada 5 estrellas a María. |
| **CLIENT** | Ana Morales | `ana.morales@careconnect.com` | `Password123!` | Oferta abierta de terapia física en Norte y solicitud de contacto aceptada con María. |

*(Adicionalmente siguen disponibles el script CLI `bun --filter backend seed` y el endpoint administrativo `POST /api/v1/admin/seed`.)*

---

## 7. Funcionalidades Completas del Frontend (`apps/frontend`)

La interfaz web está estructurada en **5 Route Groups** con layouts especializados (`PublicNavbar`/`PublicFooter`, `AuthLayoutShell` split-screen 50/50 y `AppShell` con sidebar colapsable 240px/64px y topbar con breadcrumbs):

### 7.1. Módulo Público `(public)`
| Ruta | Funcionalidades Clave |
| :--- | :--- |
| `/` | Landing page con Hero split, buscador compuesto (`HeroSearchPill` por ciudad y especialidad), Bento Grid de 4 especialidades, métricas en vivo desde la API (`LandingLiveMetrics` con `AnimatedNumber`), proceso de moderación en 3 pasos, testimonios y CTA final. |
| `/caregivers` | Directorio público con búsqueda facetada (especialidad, ciudad, tarifa mín/máx, calificación mínima, toggle *Solo verificados*, ordenamiento y paginación sincronizada por querystring). |
| `/caregivers/[id]` | Perfil público del cuidador: tarifas por modalidad, barrios y cobertura, matriz semanal de disponibilidad, documentos aprobados, reseñas verificadas y acción para enviar solicitud de contacto directo (con privacidad enmascarada hasta aceptación). |
| `/job-offers` | Tablero de ofertas de empleo abiertas con filtros por ciudad, modalidad de cuidado y rango presupuestal. |
| `/job-offers/[id]` | Detalle de la oferta con cronograma requerido, fechas, presupuesto en COP y formulario de postulación directa para cuidadores autenticados. |
| `/seed` | Página pública de verificación y poblamiento automático de la base de datos en Neon con conteos en tiempo real y tabla de credenciales copiables. |

### 7.2. Módulo de Autenticación y Onboarding `(auth)`
| Ruta | Funcionalidades Clave |
| :--- | :--- |
| `/register` | Selector bifurcado de rol (**Familia / Cliente** vs. **Cuidador Profesional**) alineado con CSS Subgrid. |
| `/register/client` y `/register/caregiver` | Formularios validados con `PasswordRulesChecklist`, guía de formato telefónico E.164, stepper contextual para cuidadores y redirección inteligente. |
| `/login` | Inicio de sesión con manejo de desafío 2FA, detección de cuenta suspendida (`403`) con modal informativo de motivo y persistencia sincronizada de cookie `cc_token` + almacenamiento local. |
| `/login/2fa` | Desafío TOTP con entrada OTP semántica de 6 dígitos (`OtpCodeInput`, `autocomplete="one-time-code"`). |
| `/forgot-password` y `/reset-password` | Flujo completo de solicitud y restablecimiento de contraseña por token URL. |
| `AuthDynamicPhrases` | Componente de pilares de confianza y frases rotatorias adaptadas por ruta con selector manual y botón de pausa accesible (WCAG 2.2.2). |

### 7.3. Portal del Cliente `(client)`
| Ruta | Funcionalidades Clave |
| :--- | :--- |
| `/client/dashboard` | Panel resumen con KPIs animados (ofertas activas, postulaciones recibidas, solicitudes enviadas y servicios contratados) y accesos rápidos. |
| `/client/caregivers` y `/client/caregivers/[id]` | Directorio y detalle de cuidadores integrado dentro del `AppShell` del cliente para explorar y solicitar contacto sin salir del portal. |
| `/client/offers` | Gestión de ofertas propias con pestañas de estado (`TabsBar`), edición en modal (`EditOfferModalDialog`) y cierre/cancelación de ofertas. |
| `/client/offers/create` | Creador de ofertas individuales y en lote con validación de fechas/presupuesto (`offerValidation.ts`) y selector interactivo de turnos (`SchedulePicker`). |
| `/client/offers/[id]/applications` | Revisión de postulantes por oferta, carta de presentación expandible, botones de aceptar/rechazar y banner de contacto desbloqueado (`MaskedContactBanner`) con enlace directo a WhatsApp. |
| `/client/inquiries` | Seguimiento de solicitudes de contacto directo enviadas y revelación de datos al ser aceptadas. |
| `/client/history` | Historial paginado y filtrable de contrataciones con duración calculada y acceso a calificar al cuidador (`ReviewModalDialog`). |
| `/client/reviews/new` | Vista dedicada para publicar reseñas de 1 a 5 estrellas (`ReviewForm`). |
| `/client/settings/security` | Activación/desactivación de 2FA con generación de QR (`qrcode`), secreto copiable y confirmación por código OTP (`SecuritySettingsView`). |

### 7.4. Portal del Cuidador `(caregiver)`
| Ruta | Funcionalidades Clave |
| :--- | :--- |
| `/caregiver/dashboard` | Panel operativo con estado de verificación documental, resumen de postulaciones, solicitudes pendientes y calificación promedio. |
| `/caregiver/job-offers` y `/caregiver/job-offers/[id]` | Explorador y detalle de ofertas abiertas integrado dentro del `AppShell` del cuidador para postularse sin abandonar su workspace. |
| `/caregiver/profile` | Editor completo de datos personales, biografía, especialidades, tarifas (hora, 8h, 12h, noche), ciudad, barrios, radio de cobertura y disponibilidad semanal (`SchedulePicker`). |
| `/caregiver/documents` | Gestor de documentos KYC (subida de `ID_CARD`, `CRIMINAL_RECORD`, `HEALTH_CERTIFICATE`, `ACADEMIC_DEGREE`, visualización de estados, notas administrativas de rechazo y eliminación). |
| `/caregiver/applications` | Seguimiento de postulaciones enviadas por estado y contacto desbloqueado cuando la familia acepta. |
| `/caregiver/inquiries` | Bandeja de solicitudes directas recibidas con modal de respuesta (`RespondInquiryModal`) para aceptar o rechazar. |
| `/caregiver/history` | Historial de servicios prestados con duración y resumen de ingresos/contrataciones. |
| `/caregiver/settings/security` | Gestión de seguridad y 2FA TOTP. |

### 7.5. Consola de Administración `(admin)`
| Ruta | Funcionalidades Clave |
| :--- | :--- |
| `/admin/dashboard` | KPIs ejecutivos (`AdminKpiCard` con `AnimatedNumber`), modalidad predominante, zona con mayor demanda y accesos a auditoría. |
| `/admin/documents` | Cola de moderación KYC con panel dividido y visor de documentos (`DocumentPreviewPane`), aprobación/rechazo individual con notas obligatorias y verificación masiva en lote (`BulkVerifyModal`). |
| `/admin/users` | Directorio y gestión de cuentas: creación masiva (`BulkCreateUsersModal`), cambio de rol RBAC (`RoleChangeModal`), suspensión con motivo y efectos en cascada (`SuspendUserModal`), reactivación y botón de ejecución de seed demo. |
| `/admin/reports` | Analítica operativa filtrable por rango de fechas, ciudad y especialidad con gráficas interactivas (`ModalityCharts` y `ZonesBarChart`). |
| `/admin/settings/security` | Gestión de seguridad y 2FA para administradores. |

### 7.6. Rutas Auxiliares
* `/forbidden`: Pantalla informativa cuando un usuario autenticado intenta acceder a un portal que no corresponde a su rol.

---

## 8. Sistema de Diseño y Animaciones Modernas

El frontend sigue un sistema visual unificado (**"Clinical Calm + Operational Precision"**) documentado en `docs/Design_rules.md` y `docs/Animations-Plan.md`:

* **Identidad visual:** Primario Teal (`#0d9488` / `#0f766e`), superficies limpias (`#f8fafc` / `#ffffff`), bordes `#e2e8f0`, estados semánticos siempre acompañados de texto e icono (Esmeralda, Ámbar, Coral, Pizarra) y tipografía dual (`Geist Sans` + `Geist Mono` con `tabular-nums` para tarifas, KPIs y códigos OTP).
* **7 Patrones de Animación con Cero Dependencias Externas (`app/motion.css`, `lib/motion.ts`, `components/motion/*`):**
  1. **Capas superiores (`ModalDialog`, `ToastRegion`, Drawer de `AppShell`):** Transiciones de entrada y salida en top-layer mediante `@starting-style`, `transition-behavior: allow-discrete`, `overlay` y helper `closeTopLayer` (~150ms de cierre montado).
  2. **Pestañas con indicador deslizante (`TabsBar`):** Indicador animado mediante *CSS Anchor Positioning* sin provocar parpadeos en las tablas de datos.
  3. **Navegación con `<ViewTransition>` (`PageTransition`):** Transiciones direccionales `nav-forward` / `nav-back` (40px) exclusivamente en flujos maestro ↔ detalle y pasos de onboarding, manteniendo las navegaciones del sidebar limpias.
  4. **Micro-interacción de Desbloqueo de Contacto (`MaskedContactBanner`):** Animación de recompensa con curva `linear()` aplicada únicamente a `scale` (nunca sobre `opacity`) cuando una solicitud o postulación pasa a `ACCEPTED`.
  5. **Reacomodo de Colas y Expansiones Intrínsecas:** `interpolate-size: allow-keywords` y manejo de foco hacia el elemento adyacente (`moveFocusToAdjacentItem`) al resolver ítems en `AdminDocumentsView` y `CaregiverDocumentsView`.
  6. **Contadores KPI y Revelado Progresivo (`AnimatedNumber`, `ScrollReveal`):** Animación de métricas en 550ms con `tabular-nums` (CLS = 0) y `sr-only` para lectores de pantalla; `ScrollReveal` con `IntersectionObserver` aplicado únicamente bajo el pliegue para proteger el **LCP** del Hero `<h1>`.
  7. **Frases Dinámicas en Auth (`AuthDynamicPhrases`):** Rotación con pausa accesible y respeto estricto a `prefers-reduced-motion: reduce`.

---

## 9. Pruebas, Cobertura y Pipelines CI/CD

### 9.1. Resultados Verificados de Pruebas y Compilación
Ejecutados y verificados directamente sobre la versión actual del repositorio:

| Verificación | Comando | Resultado Real |
| :--- | :--- | :--- |
| **Type Check (Backend y Frontend)** | `bun x tsc --noEmit -p apps/backend/tsconfig.json && bun x tsc --noEmit -p apps/frontend/tsconfig.json` | **0 errores** |
| **Linter Backend (Oxlint)** | `bun --filter backend lint` | **0 errores, 0 warnings** (127 archivos) |
| **Linter Frontend (ESLint 9)** | `bun --filter frontend lint` | **0 errores, 0 warnings** |
| **Pruebas Unitarias (Jest)** | `bun run test:cov` | **34 / 34 suites aprobadas · 392 / 392 tests (100%)** |
| **Pruebas E2E (Supertest + PG 16)** | `bun run test:e2e` | **1 / 1 suite aprobada · 59 / 59 tests (100%)** |
| **Build Producción Backend** | `bun run build:backend` | **Exitoso** (`nest build`) |
| **Build Producción Frontend** | `bun run build:frontend` | **Exitoso** (`next build` — 41/41 rutas, Static + PPR) |

### 9.2. Cobertura de Código Backend (`bun run test:cov`)

| Módulo / Capa | % Statements | % Branch | % Functions | % Lines |
| :--- | :---: | :---: | :---: | :---: |
| **Total General** | **97.10%** | **81.90%** | **96.47%** | **97.15%** |
| `admin` (`admin.service`, `admin.controller`, `admin-seed.service`, `seed.controller`) | 99.69% | 81.00% | 100.00% | 99.68% |
| `applications` | 100.00% | 86.36% | 100.00% | 100.00% |
| `auth` (+ `strategies` + `utils`) | 91.90% | 80.15% | 100.00% | 91.70% |
| `caregivers` | 99.28% | 86.48% | 100.00% | 99.24% |
| `contact-requests` | 100.00% | 86.58% | 100.00% | 100.00% |
| `history` | 87.87% | 76.41% | 91.66% | 88.17% |
| `job-offers` | 100.00% | 84.80% | 100.00% | 100.00% |
| `reports` | 93.89% | 76.31% | 83.33% | 93.70% |
| `reviews` | 98.75% | 82.08% | 100.00% | 98.66% |
| `users` | 93.33% | 77.50% | 85.71% | 92.68% |
| `common` (`guards`, `decorators`, `listeners`, `dtos`, `filters`) | 96%+ | 93%+ | 100.00% | 96%+ |

### 9.3. Automatización CI/CD y Postman / Newman
* **Integración Continua (`.github/workflows/ci.yml`):** Ejecuta en cada `push` y `pull_request` tres trabajos automatizados:
  1. `unit`: `bun install --frozen-lockfile`, `tsc --noEmit` (backend y frontend), `bun run lint`, `bun run test:cov`, `bun run build` y carga de artefacto de cobertura.
  2. `e2e`: Levanta PostgreSQL 16 en memoria (`--tmpfs`) y ejecuta los 59 tests E2E.
  3. `postman`: Compila y levanta la API y ejecuta la colección Postman (`apps/backend/postman/CareConnect_API.postman_collection.json`) mediante **Newman**.
* **Despliegue Continuo (`.github/workflows/deploy.yml`):** Tras aprobar `CI` en `main`/`master` (o vía `workflow_dispatch`), invoca el webhook `RENDER_DEPLOY_HOOK_URL` para desplegar en Render.

---

## 10. Despliegue en Producción (Render + Neon) y Ejecución Local

### 10.1. Despliegue en Render + Neon (`render.yaml`)
El archivo `render.yaml` define ambos servicios web listos para producción:
* **`careconnect-backend`:** Compila con `bun install --frozen-lockfile && bun run build:backend`, inicia con `bun run prod:backend`, verifica salud en `/api/v1/docs` y se conecta a **Neon** mediante `DATABASE_URL` + `DB_SSL=true` + `DB_SYNCHRONIZE=true`.
* **`careconnect-frontend`:** Compila con `bun install --frozen-lockfile && bun run build:frontend`, inicia con `bun run prod:frontend` y consume la API mediante `NEXT_PUBLIC_API_URL`.
* **Inicialización de Neon tras desplegar:** Basta con abrir una sola vez `https://<tu-backend>/api/v1/seed` (o `https://<tu-frontend>/seed`) desde cualquier navegador sin iniciar sesión; el endpoint verificará si Neon ya fue poblado y, si aún no lo está, insertará todo el dataset inicial de forma segura e idempotente.

### 10.2. Ejecución Local Rápida
```bash
# 1. Instalar dependencias del monorepo
bun install

# 2. Configurar variables de entorno (opcional; por defecto usa Docker local)
cp .env.example .env

# 3. Levantar PostgreSQL 16 en Docker
docker compose up -d postgres

# 4. Ejecutar backend y frontend en desarrollo
bun run dev
# Backend:  http://localhost:3000  (Swagger: /api/v1/docs · Seed público: /api/v1/seed)
# Frontend: http://localhost:3001  (Seed visual: /seed)
```

## CUENTAS PARA PROBAR:

### Administrador único
* **Correo:** `admin@careconnect.com`
* **Contraseña:** `AdminSecret123!`
* **Rol:** `ADMIN`

### Cuentas de usuario (seed inicial)

| Tipo | Nombre | Correo | Contraseña | Estado / Detalles en la seed |
| :--- | :--- | :--- | :--- | :--- |
| **Cuidador verificado** *(con reseña y calificación)* | María Gómez | `maria.gomez@careconnect.com` | `Password123!` | `isDocumentVerified: true` (`APPROVED`), 2 documentos aprobados (`maria_id.pdf`, `maria_background.pdf`), calificación **5.0** y **1 reseña** (de Juan Pérez: *"Excelente profesional, muy atenta, puntual y con gran vocación de servicio."*). |
| **Cuidador no verificado** | Carlos Ruiz | `carlos.ruiz@careconnect.com` | `Password123!` | `isDocumentVerified: false` (`PENDING`), 1 documento pendiente (`carlos_id.pdf`), sin reseñas ni calificación (`0`). |
| **Usuario familiar (`CLIENT`)** | Juan Pérez | `juan.perez@careconnect.com` | `Password123!` | Rol `CLIENT`, cuenta activa, autor de la reseña de María Gómez y de una oferta de trabajo activa. |
