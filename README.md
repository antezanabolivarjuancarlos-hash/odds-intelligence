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

## Mi boleto

El botón **Mi boleto** abre el lector al final de la aplicación. Admite una captura de hasta 15 MB, texto pegado o filas editables, con hasta 16 selecciones por revisión. El botón **+ Mi boleto** de una tendencia copia su línea y, si existe, la cuota reciente. Revisa los campos y la fecha de cada encuentro en Bolivia antes de pulsar **Analizar boleto**.

El reconocimiento óptico se ejecuta en el navegador con Tesseract.js 7 y el modelo en español. El servidor entrega los componentes desde una lista fija de recursos de jsDelivr y unpkg. El lector no envía la imagen ni el texto al servidor. Las consultas deportivas usan los partidos de la cartelera. Las capturas y las filas quedan en memoria hasta borrarlas o cerrar la página.

El análisis de previa usa un máximo de diez registros por serie. Requiere al menos cinco observaciones por serie y tres en la ventana de cinco. La estimación suaviza cada historial mediante (aciertos + 1) / (registros + 2). El escenario prudente toma la tasa más baja entre series y ventanas, menos cinco puntos porcentuales. El valor esperado porcentual es 100 × (probabilidad estimada × cuota decimal − 1). La estimación es exploratoria. Su calibración futura depende del mercado, de la cobertura y de factores que el historial reciente puede omitir.

En combinadas se presupone independencia entre partidos distintos. Las selecciones del mismo encuentro se evalúan por separado. Si falta cobertura o hay reglas ambiguas de devolución, el análisis explica por qué deja la estimación pendiente. La simulación permite quitar una fila sin modificar el boleto inicial.

## Lectura por zona

El lector compara hasta tres pasadas locales en español y puede aprovechar el lector nativo del dispositivo. Reconstruye las filas según la posición de cada palabra en la imagen, contrasta el orden de los rivales y separa cuotas, saldos, importes y posibles ganancias. Cuando las lecturas discrepan en la línea o en la cuota, la fila queda pendiente de confirmación. Una cuota suelta se puede asignar desde una fila sin precio.

- **Ajustar recorte** permite marcar solo una selección y releerla con los píxeles de la captura original. Conserva las demás filas.
- **Recortar y leer** procesa una zona en lugar del boleto completo. **Leer otra zona** añade una selección.
- **Cambiar lectura** recorre las propuestas completas para que puedas compararlas. **Ubicación del partido** corrige el orden cuando los rivales están encima o debajo del mercado.
- **¿Se cruzaron dos cuotas?** intercambia los dos precios elegidos. **Deshacer** recupera el estado anterior al último cambio de estructura o lectura.
- Comprueba las filas marcadas y pulsa **Confirmar fila**. Una selección pendiente no se consulta contra las fuentes ni se utiliza para estimar el valor conjunto.

La lectura automática puede fallar con imágenes borrosas o con abreviaturas desconocidas. Recorta el área de interés y confirma las cifras antes de analizar.

## Consultar una línea en el chat

En la ficha del encuentro, abre **Cuotas** y elige **Analizar en el chat** junto al precio. También puedes escribir «¿Barcelona supera los 4 córners?» y continuar con «¿Y si sube a 2,10?», «¿Cómo le fue de local?» o «¿Por qué podría fallar?». La conversación se guarda en memoria para cada partido abierto, con un máximo de doce partidos y doce preguntas por partido. **Limpiar chat** borra el diálogo del partido actual.

El asistente clasifica preguntas deportivas en español mediante vecinos próximos con palabras y fragmentos de palabras ponderados por TF-IDF. Si el navegador dispone de LanguageModel en español, se puede utilizar su modelo para interpretar preguntas ambiguas. La descarga opcional solo se inicia al pulsar el botón correspondiente. Las cifras y los mercados se validan contra la ficha. El asistente no necesita claves para el análisis local y no busca noticias por cuenta propia.

Las estimaciones del chat y del boleto usan el mismo cálculo histórico. Una cuota escrita en una pregunta se etiqueta como escenario. El valor esperado porcentual equivale a 100 × (estimación × cuota − 1). La cuota justa equivale a 1 dividido entre la estimación. El modelo no garantiza aciertos. Cuando faltan datos, la app indica si la selección solo permite consultar su frecuencia histórica.

## Fuentes y actualización de precios

El lector admite los formatos de marcador, resumen y detalle de ESPN para los deportes cubiertos. Si falla el servidor, el navegador puede consultar los datos públicos directamente usando identificadores del partido. Los ficheros de Football-Data son referencias de archivo. La conexión adicional de Odds-API.io usa el secreto de servidor ODDS_API_IO_KEY, respeta la cobertura contratada y consulta hasta diez casas. Puede haber encuentros sin cuotas o sin mercados de jugadores.

**Actualizar cuotas** repite la consulta. La ficha separa la hora de recepción de la hora del proveedor. Las consultas de precios previos vencen a los dos minutos o al inicio del partido. Un posible desajuste exige tres casas diferentes y una misma línea, selección y mercado. El mejor precio debe superar en al menos un 5 % la mediana del resto de precios comparables, con diferencias de tiempo inferiores a cinco minutos y menos de diez minutos de antigüedad. Los archivos no generan alertas de precios recientes. Comprueba las reglas y los precios en la casa antes de interpretar una diferencia.

El escáner intenta recuperar el motor y el diccionario de español si falla la conexión inicial. Comprueba la integridad de los componentes ejecutables y lee la captura en el dispositivo. Un encuadre borroso, una abreviatura ambigua o un boleto con varias columnas pueden exigir una corrección. Si dos lecturas discrepan, compara el recorte con la fila resaltada y confírmala antes de calcular el valor.
