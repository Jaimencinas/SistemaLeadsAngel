# Comercial Volta · Gestión de leads

CRM sencillo para el comercial de Volta Baterías (líneas **Litio** y **Plomo**). Usa la misma arquitectura e identidad visual que el calendario **Equipo Volta** (`Jaimencinas/CalendarioPersonal`).

- **Hosting:** Netlify.
- **Base de datos:** Airtable, base **«Comercial Volta · Leads»**.

## Qué hace

- **Calendario** (pantalla de inicio): vista de **mes** o de **semana**, como Google Calendar, con las próximas acciones de cada día (llamar, WhatsApp, email, visita, enviar presupuesto).
  - Las acciones pueden tener **hora** (opcional). La vista semanal va por franjas horarias (7:00–21:00) con una fila «Sin hora»; en la mensual se ve la hora delante.
  - Las vencidas salen en rojo. Arrastrando una acción a otro día u otra hora se cambia.
  - Al pulsar una acción del calendario se abre el lead en **«✓ Marcar como hecha»**: comentario, resultado y **siguiente acción** (fecha y hora). La hecha se quita del calendario y queda en el historial; la siguiente aparece en su día.
  - Opción «Ocultar fin de semana» (se recuerda en cada navegador).
  - El número de la pestaña cuenta solo las acciones pendientes (de hoy, futuras o atrasadas).
  - Botones de aviso: vencidas, acciones de hoy, leads sin próxima acción y nuevos sin contactar.
  - Opción «Ver también lo ya hecho» para ver en cada día las actividades registradas.
- **Tareas** semanales:
  - El administrador asigna, para una semana, una lista de leads que hay que llamar, visitar, etc., con instrucciones.
  - El comercial las completa documentando un comentario (obligatorio), el resultado, el estado del lead y la próxima acción. Todo queda en el historial del lead.
  - Las tareas salen **agrupadas por tipo de acción** (Llamadas, WhatsApp, Emails, Visitas, Presupuestos por enviar), con un resumen arriba («8 llamadas · 3 visitas»), para hacerlas seguidas.
  - **PDF resumen** (de la semana, las últimas 4 semanas o todas): por cliente, cada tarea con su estado, instrucciones, comentario y la próxima acción.
  - Se navega por semanas, con progreso de la semana y aviso de las tareas atrasadas (el administrador puede pasarlas a la semana actual).
- **Embudo (Kanban):** Nuevo → Contactado → Interesado → No interesado → Presupuesto enviado → Negociación → Ganado / Perdido.
  - Lo último que se ha movido o tocado sale arriba de cada columna.
  - Se arrastra para cambiar de estado; «Perdido» pide el motivo.
- **Lista:** filtros, exportación a Excel (CSV) y PDF de la cartera; el administrador puede reasignar en bloque.
- **Ficha del lead:**
  - Tipo de lead (línea y tipo de cliente) arriba, con guardado inmediato.
  - Seguimiento con próxima acción obligatoria, historial, 🎤 dictado y ✨ «Ordenar con IA», y las tareas del lead.
  - Ficha completa con contactos, productos (la línea se deduce de los productos), marcas y adjuntos.
- **Alta rápida** con aviso de duplicados.
- **Resultados:** embudo con conversión, cartera por línea y etapa, ganados y perdidos, motivos, orígenes y tiempo hasta el primer contacto.
- **Ajustes** (solo administrador):
  - Usuarios y códigos.
  - Importar leads desde CSV/Excel, con plantilla descargable.
  - **Listas editables:** tipos de cliente, orígenes, motivos de pérdida, resultados, potencial, países, productos de litio y de plomo, y marcas. Al renombrar una opción se cambia también en los leads que la tenían.

### Permisos (se comprueban en el servidor)

- **Comercial:**
  - Solo recibe sus propios leads.
  - Puede crearlos, editarlos y registrar actividades en ellos.
- **Administrador:**
  - Ve todos los leads.
  - Reasigna, borra, importa y cambia los códigos.
- El token de Airtable nunca llega al navegador.

## Estructura

```
public/index.html              La web (estilos y estructura)
public/app.js                  Toda la lógica de la página (sin frameworks)
netlify/functions/login.mjs    Comprueba el código de 6 dígitos y abre la sesión firmada
netlify/functions/api.mjs      Leads, contactos, actividades, duplicados, importación y usuarios
netlify/functions/upload.mjs   Sube adjuntos a Airtable (máx. 4 MB)
netlify/functions/ai.mjs       IA opcional con la API de Claude
netlify/lib/common.mjs         Código compartido (Airtable, sesiones, listas)
dev/server.mjs                 Servidor de pruebas con un Airtable simulado (no toca datos reales)
dev/test.mjs                   Prueba automática en navegador
```

## Desplegar en Netlify (una sola vez)

1. En Netlify, entra en **Add new site → Import an existing project → GitHub** y elige `Jaimencinas/SistemaLeadsAngel`. No hay que tocar la compilación, porque `netlify.toml` ya lo indica todo.
2. En **Site configuration → Environment variables**, añade estas variables y márcalas como **secretas**:

   | Variable | Valor |
   |---|---|
   | `AIRTABLE_TOKEN` | Token personal de Airtable (ver abajo) |
   | `AIRTABLE_BASE_ID` | El identificador de la base «Comercial Volta · Leads» (empieza por `app…`; está en la dirección de la base en Airtable) |
   | `SESSION_SECRET` | Una frase larga y aleatoria, de al menos 40 caracteres |
   | `ANTHROPIC_API_KEY` | *(Opcional)* Clave de la API de Claude para «Ordenar con IA» |

   Si quieres otro modelo, puedes añadir también `ANTHROPIC_MODEL` (opcional, por defecto `claude-sonnet-5-5`).
3. Ve a **Deploys → Trigger deploy**. Al terminar, abre la URL del sitio y entra con tu código.

### Token de Airtable

Créalo en airtable.com/create/tokens:

- **Permisos (scopes):** `data.records:read` y `data.records:write`.
- **Acceso:** la base **«Comercial Volta · Leads»**.

Puede ser el mismo token del calendario si le añades acceso a esta base.

## Códigos de acceso

- Están en la tabla **Usuarios** de Airtable, guardados como huellas cifradas.
- Se cambian desde la web, en **Ajustes → Usuarios y códigos**, con el código de administrador.
- Para añadir un comercial: **Ajustes → Añadir comercial**. Después se le asignan leads desde su ficha o con «Reasignar» en la Lista.

## Tablas de Airtable

- **Empresas:** un lead por empresa o delegación (incluye «Hora próxima acción»).
  - Datos y clasificación: estado, próxima acción, comercial, valor, etc.
  - Campos automáticos: «Fecha alta», «Primer contacto», «Fecha cierre» y «Etapa máxima», que sirve para calcular la conversión del embudo.
- **Contactos:** las personas de cada empresa, enlazadas a Empresas.
- **Actividades:** el historial. Incluye los cambios de estado, que se registran solos.
- **Tareas:** tareas semanales (lead, qué hacer, semana, comercial, estado, instrucciones y comentario al completarla).
- **Ajustes:** listas editables desde la web (una fila por lista, un valor por línea).
- **Usuarios:** quién puede entrar y con qué rol.
- **Archivos:** almacén temporal de las subidas; se puede vaciar de vez en cuando.

Se puede editar directamente en Airtable. La web recoge los cambios cada minuto o al recargar.

## Fases siguientes (el diseño ya está preparado)

- **Kommo (WhatsApp):**
  - Campo `Kommo ID` en Empresas.
  - Las conversaciones entrarán como Actividades con `Origen = Kommo`.
- **Holded:** campo `Holded ID`. Al pasar a «Presupuesto enviado» se creará el contacto y el presupuesto.
- **Ringover:** las llamadas entrarán como Actividades con `Origen = Ringover`.
- **ClickUp:** campo `ClickUp`, con un enlace a la tarea, como en el botón «Traer de ClickUp» del calendario.
- **Calendario Equipo Volta:** las próximas acciones están en los campos «Próxima acción» y «Fecha próxima acción», listas para mostrarse en el calendario.

## Probar en local (sin tocar Airtable)

```bash
node dev/server.mjs        # http://localhost:8888 · códigos: admin 111111 · comercial 222222
NODE_PATH=$(npm root -g) node dev/test.mjs   # prueba automática (necesita Playwright)
```

## Notas

- **Dictado:** funciona en Google Chrome y Microsoft Edge.
- **Excel:**
  - La exportación es un CSV con punto y coma, que se abre directamente en Excel.
  - Para importar archivos `.xlsx`, la web carga el lector de Excel de SheetJS solo en ese momento. Si falla, guarda el Excel como CSV e impórtalo así.
