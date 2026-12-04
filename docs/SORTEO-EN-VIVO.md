# Sorteo de merch en vivo: plan de implementación

## Ensayo sin datos reales
`/?view=simulacion`: escribe apodos de prueba, uno por línea, o usa la lista de ejemplo. La rueda muestra los nombres o su número si hay más de 16 participantes. La aguja queda sobre el ganador; si eliges varios premios, el botón permite girar por el siguiente sin repetir ganadores. No lee ni escribe en Firebase. Los resultados no son oficiales y no cambian el stock.

## Experiencia del evento real
- **Panel del organizador:** el Admin o Host del evento congela la lista de elegibles (solo entregas aprobadas en el sorteo, sin ganadores previos). Muestra cuántas personas participan y qué premios quedan. Puede cancelar antes de iniciar. Un único botón lleva a la confirmación final.
- **Proyección y celular:** enlace o QR de público, separado del Admin. Muestra el total, la cuenta atrás, la misma ruleta y el mismo resultado en ambas pantallas. Si se acordó mostrar nombres, se muestran únicamente seudónimos consentidos; si no, etiquetas como “Participante 07”.
- **Final:** la lista de ganadores y el premio son los que quedaron registrados oficialmente. Cada ganador consulta su pase en su cuenta; el QR de canje y el correo nunca aparecen en la vista pública. No hace falta cámara ni capturar reacciones para ver la reacción en la sala.

## Sincronización y seguridad
1. La pantalla pública escucha un documento de proyección por evento con un estado y hora de servidor (`esperando`, `girando`, `resultado`). Solo el Admin/Host autorizado puede iniciar una ronda. Cada pantalla deriva la animación localmente y recupera el estado al reconectar.
2. Crear una transacción de servidor que valide host, ronda, elegibilidad y unidades disponibles, escoja una vez sin duplicados y registre ganadores/reservas de manera atómica. Usar ID único de ronda para reintentos y prevenir solapamientos. No enviar ganador a la vista pública antes de revelar; no seleccionar ganadores en cada teléfono.
3. Proyectar solo recuento, alias/etiquetas autorizados y premios revelados. No copiar al feed de proyección perfiles, documentos de entregas, correos, identificadores privados ni códigos de canje. Las reglas de Firestore deben permitir lecturas limitadas de la proyección y ningún cambio desde el público.
4. Mantener simulación y oficial separados. Si el inicio falla o alguien recarga, no consumir stock de nuevo. Si la proyección pierde señal, indicar que está reconectando y mantener la última ronda confirmada.

## Checklist antes de estrenar
Ensayo con dos teléfonos y proyector, exactamente el mismo ganador; un host no autorizado no puede iniciar; doble clic/dos hosts no crean dos rondas; último premio no se asigna dos veces; recarga durante la animación y después del resultado; lista sin alias personal ni QR; canje desde la cuenta participante. No se hace un sorteo real hasta superar esas pruebas.
