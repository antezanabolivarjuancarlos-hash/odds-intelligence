# Analista J.C.
Creado por Juan Carlos Antezana Bolivar.
Cartelera y análisis de fútbol, NBA, tenis y NFL, con horarios de Bolivia.

**[Abrir en el teléfono](https://odds-intelligence-jc-lab.adaptableloom32.chatgpt.site/)**

## Instalar en el móvil

- **Android**. Abre el enlace en Chrome. En el menú ⋮ selecciona **Añadir a la pantalla principal** y confirma **Instalar** si aparece.
- **iPhone**. Abre el enlace en Safari, toca **Compartir** y **Agregar a inicio**. Activa **Abrir como app web** si aparece y toca **Agregar**.

Los partidos, las cuotas y los marcadores actualizados requieren internet.

## Desarrollo
Con Node.js 22 o posterior, ejecuta `node test.mjs` y después `node build.mjs`. El archivo generado en `dist/server/index.js` contiene el Worker y los recursos web. Para un despliegue independiente usa un entorno compatible con Cloudflare Workers y configura un bucket R2 con el binding `BUCKET` para el historial. El enlace de instalación utiliza el servidor público existente.

Las líneas regionales de Odds-API.io requieren configurar ODDS_API_IO_KEY como secreto del servidor. Las cuotas se muestran con el nombre de la casa cuando el proveedor ofrece el mercado del partido.

El acceso alojado utiliza la identidad de ChatGPT proporcionada por Sites y el bucket R2 BUCKET. Cada cliente activa una sola prueba de 48 horas. La fecha de creación del objeto de R2 determina el vencimiento. Mi acceso muestra una referencia de cuenta. Para habilitar clientes verificados por el titular, configurar JC_PAID_ACCOUNT_REFS en el servidor con las referencias separadas por comas. El alojamiento independiente requiere una pasarela autenticada que elimine cabeceras de identidad del visitante y establezca la identidad verificada. La app no procesa pagos.
