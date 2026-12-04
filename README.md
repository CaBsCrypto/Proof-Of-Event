# PoW Pass

Plataforma web de **Proof of Work y gestión de merch para eventos técnicos** (hackathons, talleres, meetups y bootcamps). Permite a los organizadores crear eventos con enlaces y códigos QR proyectables, recibir en tiempo real la evidencia técnica de cada asistente (repositorio de GitHub, despliegue en vivo y feedback), aprobar entregas, habilitar pases digitales para el stand de merch y emitir certificados oficiales de participación de forma automática.

---

## Funcionalidades principales

### Para organizadores (`AdminDashboard`)
- **Gestión de eventos y códigos QR**: creación, edición, cierre/reapertura y eliminación de eventos con slug único, stock objetivo de merch y consigna personalizada.
- **Generador y proyector de QR**: descarga de códigos QR en PNG (`QRCodeGenerator`) y modo de proyección en pantalla completa (`QrProjectionModal`) que dirige directamente a la vista de entrega del evento (`/?event=<slug>`).
- **Bandeja de validación en tiempo real**: cola en vivo de avances con búsqueda por nombre, correo, código de pase, GitHub o portafolio, aprobación en un clic, solicitud de ajustes con nota visible para el asistente y panel inspector detallado (`SubmissionInspectorDrawer`).
- **Stand de merch**: verificador rápido por código de pase (`POW-XXXX`) o nombre para confirmar la entrega física de merch y revertir entregas en caso de error.
- **Notificaciones push y alertas en tiempo real**:
  - Avisos visuales (toast y banner) al recibir nuevas entregas o pases listos para entregar.
  - **Notificaciones push del navegador** mediante Service Worker (`/public/sw-notifications.js`) y aviso sonoro opcional configurable, con redirección directa al **Stand de merch** filtrado por código de pase o al inspector de envíos al hacer clic.
- **Estadísticas con Recharts**:
  - Tasa de completitud de tareas por evento y porcentaje de merch retirada.
  - Ritmo de entrega de merch a lo largo del tiempo (por franjas de 30 min, hora o día y curva acumulada), con filtro por evento, velocidad por hora y tiempo medio de retiro.
  - Desglose de envíos por estado y tabla comparativa por evento.
- **Exportación CSV y feedback**: descarga de listados de asistentes y feedback en formato CSV (con BOM UTF-8 compatible con Excel), incluyendo identidad profesional (GitHub y portafolio) y estado del pase digital.
- **Gestión del equipo administrador**: autorización y revocación de cuentas de Google adicionales para operar validación y stand en paralelo.

### Para asistentes (`HomePortal` y `AttendeeEventView`)
- **Registro de Proof of Work**: acceso directo mediante QR o código de evento, autenticación con Google en un paso y envío de repositorio de GitHub, URL de despliegue, calificación (1–5) y feedback de la jornada.
- **Soporte sin conexión con IndexedDB**:
  - Caché local de los eventos visitados para consultar consignas sin señal.
  - Guardado local automático en IndexedDB (`pow-pass-offline`) cuando no hay internet o falla la red del evento, con edición, descarte y **sincronización automática** al recuperar la conectividad.
- **Pase digital de merch (`DigitalMerchPass`)**: actualización en tiempo real del estado (`En revisión`, `Requiere ajustes`, `Aprobado`, `Merch entregada`) y código QR de canje para presentar en el stand.
- **Certificado automático de participación (`ParticipationCertificate`)**: generado automáticamente al aprobarse las tareas, personalizado con nombre del participante, evento, fecha, sede, código de verificación y QR; con vista previa ampliable y descarga en **PDF (A4 horizontal)** e **imagen PNG** de alta resolución.
- **Identidad profesional (`AttendeeProfileCard`)**: vinculación de usuario de GitHub, portafolio personal y rol/titular visible en las revisiones del organizador y en exportaciones CSV.
- **Ranking de participantes (`Ranking`)**: tabla pública libre de datos sensibles que destaca a los asistentes más activos según sus tareas aprobadas.

---

## Stack tecnológico

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React
- **Base de datos y autenticación**: Firebase Authentication (Google Sign-In) y Cloud Firestore en tiempo real
- **Gráficos**: Recharts
- **QR y certificados**: `qrcode`, HTML5 Canvas y `jspdf`
- **Resiliencia y notificaciones**: IndexedDB (almacenamiento offline y cola de sincronización) y Web Notifications API + Service Worker

---

## Estructura del proyecto

```text
├── public/
│   ├── powpass-icon.svg            # Icono para notificaciones push nativas
│   └── sw-notifications.js         # Service Worker para notificaciones push y ruteo al stand
├── src/
│   ├── components/
│   │   ├── AdminDashboard.tsx      # Panel principal del organizador
│   │   ├── AdminPushModal.tsx      # Configuración y prueba de notificaciones push
│   │   ├── AnalyticsPanel.tsx      # Panel completo de estadísticas con Recharts
│   │   ├── AttendeeEventView.tsx   # Vista de evento, formulario PoW, pase y certificado
│   │   ├── AttendeeProfileCard.tsx # Perfil profesional del asistente (GitHub y portafolio)
│   │   ├── DigitalMerchPass.tsx    # Credencial y QR de canje de merch
│   │   ├── ErrorBoundary.tsx       # Contención de errores de interfaz
│   │   ├── EventFormModal.tsx      # Creación y edición de eventos
│   │   ├── HomePortal.tsx          # Portal de inicio, eventos activos, pases y cola offline
│   │   ├── OverviewStatsSection.tsx# Resumen de estadísticas en la vista principal admin
│   │   ├── ParticipationCertificate.tsx # Vista previa y descarga PDF/PNG del certificado
│   │   ├── QRCodeGenerator.tsx     # Generador y descarga de QR por slug
│   │   ├── QrCodeDisplay.tsx       # Renderizado de códigos QR
│   │   ├── QrProjectionModal.tsx   # Modal de proyección QR a pantalla completa
│   │   ├── Ranking.tsx             # Clasificación de participantes más activos
│   │   ├── SubmissionInspectorDrawer.tsx # Inspector de evidencia, aprobación y certificado
│   │   └── Toast.tsx               # Sistema global de notificaciones toast
│   ├── context/
│   │   ├── AuthContext.tsx         # Estado de autenticación Google y rol administrador
│   │   └── OfflineSyncContext.tsx  # Detección de red y sincronización automática con Firestore
│   ├── lib/
│   │   ├── adminPushNotifications.ts # Gestión de permisos, SW, alertas push y sonido
│   │   ├── analyticsMetrics.ts     # Cálculo de tasas de completitud y ritmo de entregas
│   │   ├── certificateGenerator.ts # Renderizado Canvas A4 y exportación PNG/PDF
│   │   ├── firebase.ts             # Inicialización de Firebase Auth y Firestore
│   │   ├── firestoreService.ts     # Consultas, suscripciones y mutaciones validadas
│   │   ├── offlineDb.ts            # Capa IndexedDB (envíos pendientes y caché de eventos)
│   │   └── utils.ts                # Utilidades de formato, URLs y exportación CSV
│   ├── App.tsx                     # Enrutamiento dual asistente / organizador
│   ├── index.css                   # Tokens tipográficos y estilos base Tailwind v4
│   └── types.ts                    # Tipos de dominio y constantes de validación
├── firebase-blueprint.json         # Esquema formal de colecciones y validaciones Firestore
├── firestore.rules                 # Reglas de seguridad RBAC para Cloud Firestore
└── vite.config.ts                  # Configuración de Vite
```

---

## Modelo de datos en Cloud Firestore

El esquema completo está documentado en `firebase-blueprint.json` y protegido mediante reglas de seguridad en `firestore.rules`:

| Colección | Clave de documento | Propósito |
| --- | --- | --- |
| `/admins/{adminId}` | Correo normalizado | Lista de organizadores autorizados (RBAC). |
| `/events/{eventId}` | `slug` del evento | Eventos publicados, consignas, stock de merch y estado (`active` / `closed`). |
| `/submissions/{submissionId}` | `{eventId}__{userId}` | Entregas de Proof of Work, estado del pase digital y marcas de tiempo de revisión/entrega. |
| `/rankings/{userId}` | `uid` de Firebase Auth | Agregado público sin PII con tareas aprobadas y merch canjeada para el ranking. |
| `/profiles/{userId}` | `uid` de Firebase Auth | Identidad profesional del asistente (usuario de GitHub, portafolio y titular). |

---

## Puesta en marcha local

### Requisitos previos
- Node.js 20 o superior
- Proyecto de Firebase con **Google Authentication** y **Cloud Firestore** habilitados, configurado en `firebase-applet-config.json`

### Instalación y comandos

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar servidor de desarrollo (puerto 3000)
npm run dev

# 3. Verificar tipos de TypeScript
npm run lint

# 4. Compilar para producción
npm run build
```

> **Nota sobre notificaciones push**: algunos navegadores bloquean el permiso de `Notification.requestPermission()` cuando la aplicación se abre dentro de un `iframe`. Para probar las notificaciones push nativas del sistema operativo, abre el panel administrador en una pestaña independiente del navegador.
