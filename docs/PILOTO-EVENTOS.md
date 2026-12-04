# Proof of Event · piloto de validación y merch

## Decisión
Mantener React + TypeScript + Vite y Firebase (Google Auth, Firestore y cola local). Next.js no resuelve el cuello de botella del evento: conseguir evidencia clara, revisar rápido y canjear sin confusión. Las URLs `/?event=slug`, `/?view=admin` y `/?verify=codigo` se conservan.

## Cómo funcionará en sala
1. El presentador proyecta el QR del evento, no la portada genérica. La pantalla muestra el nombre, qué hacer y qué evidencia se exige.
2. El asistente se identifica y entrega la evidencia. Para un taller técnico, elegir un enlace a demo o repo si es imprescindible y una captura solo cuando el avance no se pueda abrir fuera de su equipo. No pedir tokens, claves, credenciales ni correos en capturas.
3. Una persona del equipo aprueba o devuelve una observación accionable. Aprobar la tarea y adjudicar un premio son decisiones distintas.
4. Si hay premio asignado, el participante abre su pase. El stand escanea o introduce el código, confirma evento + premio y marca la entrega física. No entregar si el código aparece canjeado.
5. Si se usa la dinámica de velocidad o sorteo gratuito, anunciar la regla y el stock al abrir el reto. En el piloto sugerimos privilegiar el criterio de trabajo aprobado y hacer el sorteo opcional, sin compra ni pagos.

### Ejemplo: Taller BNB Agent Studio
El participante levanta el agente en BSC Testnet y demuestra que su tarjeta A2A abre y responde una cotización sin pago. Para revisión rápida, registrar si se ve el nombre y la habilidad esperada; confirmar por separado la red 97 en la salida de la prueba. No exigir una publicación pública, un token real ni un pago para completar el reto. La configuración de campos se decide antes de publicar el QR.

## Fases y criterio para avanzar
- **Ahora · Entrada clara.** Consigna y requisitos arriba, acción principal visible en móvil, explicación condicional de merch, elección de evento si hay más de uno y carga diferida del panel, verificación de certificados y biblioteca PDF. No cambia roles, reglas, inventario ni datos.
- **Antes del primer evento · Ensayo con datos de prueba.** Habilitar un Firebase de staging con las reglas vigentes y sus dominios autorizados de Google. Probar participante y host asignado por separado, aprobación, corrección, ausencia de premio, canje repetido desde dos teléfonos, dos premios distintos compitiendo por la última unidad, pérdida de señal y reenvío. No habilitar canje real hasta que el inventario y la autorización se verifiquen del lado del servidor bajo concurrencia; el estado de una sola entrega no garantiza el stock total.
- **Piloto en sala.** Un QR, una consigna, una persona a cargo de revisar y otra de entregar. Tener una lista de respaldo para falta de señal. Medir tiempo hasta el primer envío, tiempo de revisión, tasa de correcciones y canjes confirmados; objetivo de cero dobles canjes.
- **Después · Evolución.** Separar pantalla de revisión y stand de merch del panel monolítico. Añadir historial auditable de asignaciones/canjes, inventario transaccional, notificación del resultado y una exportación restringida al equipo. Evaluar resultados antes de sumar funciones.

## Publicación propuesta
1. Confirmar el proyecto de hosting (Vite; instalación `bun install --frozen-lockfile`, build `bun run build`, salida `dist`). Ensayar la rama con datos de prueba. No desplegar reglas de Firebase ni habilitar datos reales desde una vista previa.
2. Agregar `proof.browns.studio` al proyecto correcto. En Unstoppable Domains, crear solo el registro del host `proof` con el CNAME exacto que indique el hosting y TXT solo si lo exige. No tocar el dominio raíz, otros subdominios ni correo.
3. Autorizar el hostname correcto en Firebase Authentication según el entorno. Validar DNS, HTTPS, login Google, link del QR, permisos y canje simultáneo antes de compartir la URL con asistentes.

### Configurar el subdominio a mano
En el proyecto correcto de Vercel: **Settings → Domains → Add Domain**, agregar `proof.browns.studio` y copiar lo que indique **DNS Records**. En Unstoppable Domains: **Manage → DNS → Add Record**. Normalmente es **CNAME**, **Host: proof**, **Value: el destino exacto que muestre Vercel**, **TTL: predeterminado**. Si Vercel pide verificación de propiedad, agregar el TXT con el nombre y valor que indique. No copiar un CNAME genérico. Una vez resuelto el DNS y emitido HTTPS, incluir el hostname en **Firebase Authentication → Settings → Authorized domains** y comprobar el inicio de sesión desde el QR, sin compartirlo todavía con público.
