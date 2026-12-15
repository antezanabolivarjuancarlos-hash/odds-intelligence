# Analista J.C.
Creado por Juan Carlos Antezana Bolivar.
Cartelera y análisis de fútbol, NBA, tenis y NFL, con horarios de Bolivia.

**[Abrir en el teléfono](https://odds-intelligence-jc-lab.adaptableloom32.chatgpt.site/)**

La versión actual del código está en la rama **main**. El archivo ZIP incluido en el repositorio corresponde a una edición anterior. Para usar la app actualizada en el móvil, abre el enlace de arriba.

## Acceso del creador

Entra con la cuenta de ChatGPT propietaria de la app. El indicador **Creador** de la cabecera confirma el acceso sin vencimiento en tus dispositivos. Si el teléfono abre una cuenta distinta, selecciona **Cerrar sesión o cambiar de cuenta** en [Mi acceso](https://odds-intelligence-jc-lab.adaptableloom32.chatgpt.site/acceso). Las pruebas de 48 horas y las cuentas habilitadas de los clientes conservan sus plazos.

## Instalar en el móvil

- **Android**. Abre el enlace en Chrome. En el menú ⋮ selecciona **Añadir a la pantalla principal** y confirma **Instalar** si aparece.
- **iPhone**. Abre el enlace en Safari, toca **Compartir** y **Agregar a inicio**. Activa **Abrir como app web** si aparece y toca **Agregar**.

Los partidos, las cuotas y los marcadores actualizados requieren internet.

## Navegación y privacidad

La portada permite probar gráficas con diez datos ficticios por deporte. La prueba de dos días comienza al activar el botón después de iniciar sesión. En «Ir a…» puedes saltar al boleto, al radar o al historial y compartir la dirección pública sin datos de sesión. En «Creador» → «Buscar clientes» hay enlaces públicos y borradores para revisar y copiar. Ningún botón envía mensajes automáticamente.

El historial nuevo se sincroniza con la cuenta autenticada. Cada lectura y escritura se autoriza en el servidor. Los registros de versiones anteriores se conservan separados porque el identificador del navegador no permite acreditar quién los creó. Si la conexión falla, usa «Reintentar» antes de cerrar la pestaña. Los cambios todavía sin sincronizar permanecen únicamente en la memoria de la pestaña.

El alojamiento debe autenticar las peticiones y sustituir las cabeceras de identidad externas antes de enviarlas al servidor. Mantén las credenciales y la habilitación de cuentas en la configuración del servidor. Los límites de frecuencia de esta versión se aplican por instancia. Al aumentar el tráfico, conviene complementar esos límites con controles globales del alojamiento.

## Mi boleto

El botón **Mi boleto** abre el lector al final de la aplicación. Admite una captura de hasta 15 MB, texto pegado o filas editables, con hasta 16 selecciones por revisión. El botón **+ Mi boleto** de una tendencia copia su línea y, si existe, la cuota reciente. Revisa los campos y la fecha de cada encuentro en Bolivia antes de pulsar **Analizar boleto**.

El lector reconoce texto en español en tu dispositivo. Revisa siempre la imagen y corrige las cifras antes de confirmar las selecciones.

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

El asistente responde preguntas en español a partir de las estadísticas del encuentro.

Las estimaciones del chat y del boleto usan el mismo cálculo histórico. Una cuota escrita en una pregunta se etiqueta como escenario. El valor esperado porcentual equivale a 100 × (estimación × cuota − 1). La cuota justa equivale a 1 dividido entre la estimación. El modelo no garantiza aciertos. Cuando faltan datos, la app indica si la selección solo permite consultar su frecuencia histórica.

## Fuentes y actualización de precios

Las fuentes disponibles varían según el deporte y la competición. La ficha identifica la casa y muestra cuándo se consultó la cuota. Algunos partidos carecen de precios o antecedentes suficientes.

**Actualizar cuotas** repite la consulta. La ficha separa la hora de recepción de la hora del proveedor. Las consultas de precios previos vencen a los dos minutos o al inicio del partido. Un posible desajuste exige tres casas diferentes y una misma línea, selección y mercado. El mejor precio debe superar en al menos un 5 % la mediana del resto de precios comparables, con diferencias de tiempo inferiores a cinco minutos y menos de diez minutos de antigüedad. Los archivos no generan alertas de precios recientes. Comprueba las reglas y los precios en la casa antes de interpretar una diferencia.

Al escanear una combinada, recorta los bordes y verifica la correspondencia entre cada partido y su cuota.

## Chat del partido y seguimiento de cuotas

Abre un encuentro y toca **Chat**. En **Elegir un mercado** aparecen las series que se han cargado para ese partido. También puedes enviar una gráfica al chat o escribir una pregunta. Prueba esta conversación en un partido que tenga datos de córners de Barcelona.

1. «¿Qué conviene más, Barcelona +4,5 córners a 1,70 o +5,5 a 2,05?»
2. «Explícame la segunda» y «¿Cuándo falló?»
3. «5 vs 5» contrasta los cinco encuentros más recientes con los cinco anteriores. Las ausencias de datos quedan fuera del denominador y conservan su posición en el periodo.
4. «¿Qué cuota necesito?» explica el equilibrio y, cuando hay precio, qué cambiaría con un acierto menos. «¿Y como local y como visitante?» permite revisar por separado ambas sedes cuando hay registros.

Las cuotas que escribes son simulaciones. Las publicadas se vinculan a la casa, el jugador o equipo, la dirección y la línea exacta. Una frecuencia de acierto histórica, una probabilidad estimada y un valor esperado son medidas distintas. El chat evalúa por separado selecciones de un mismo partido, ya que pueden depender entre sí. Los porcentajes son orientativos y ninguna selección tiene resultado garantizado.

Para ver **Movimiento de cuotas**, espera un momento y pulsa **Actualizar cuotas** dentro de la ficha. Se comparan las dos últimas lecturas válidas del mismo partido en la pestaña abierta. Un cambio de línea, fuente o casa queda fuera de la comparación. Los cambios de probabilidad exigida se expresan en puntos porcentuales. Una variación de precio por sí sola no demuestra un error.

El asistente estadístico interpreta preguntas en español en el dispositivo. En los navegadores compatibles puede usar un modelo de idioma local opcional para identificar la intención con las dos preguntas recientes y las opciones de la comparación. Los cálculos proceden de los datos de la ficha. El historial conserva hasta 12 intercambios por encuentro en la pestaña. **Nuevo tema** limpia el contexto de seguimiento y **Limpiar chat** borra la conversación del encuentro. **Copiar análisis** prepara el texto con la hora de consulta y los detalles desplegados.

## Pruebas del proyecto

Con Node.js 22 o posterior, ejecuta `node test.mjs` para comprobar las funciones de análisis y `node build.mjs` para generar la aplicación.

## Picks VIP por jornada

Abre **Picks VIP**, elige una fecha de Bolivia y filtra por deporte, competición o mercado. Se revisan fútbol, NBA, tenis y NFL. La primera tanda analiza hasta 24 partidos previos al inicio. Si ninguno supera el filtro se intenta otra tanda cuando haya más encuentros pendientes. Puedes pedir más partidos y actualizar las cuotas.

- **Valor VIP** muestra hasta una selección por encuentro en la vista actual. La casa, el mercado, el jugador o equipo, la línea y el sentido deben coincidir con la oferta. Solo se muestran partidos cuyo análisis terminó. Si ninguno cumple, esta lista queda vacía.
- **En revisión** explica los motivos de descarte de líneas con precio, por ejemplo una caída reciente, la sede o la falta de datos del jugador.
- **Sin cuota** reúne referencias estadísticas para las que falta un precio vigente. Las referencias de archivo tampoco sirven para decidir el valor actual.

### Cómo se calcula el valor

Cada serie debe tener al menos ocho datos de los diez últimos partidos y cuatro de los cinco más recientes. Se exige mayoría de aciertos en cada serie y ventana reciente. El cálculo suma un acierto y un fallo a cada serie y promedia las frecuencias ajustadas. El mínimo es 60 %. Cuando hay cuatro o más registros en la sede correspondiente, se descartan los casos con un tercio de aciertos o menos. Se revisa la disponibilidad de los jugadores y la caída de minutos en NBA.

El retorno esperado por unidad es la probabilidad estimada multiplicada por la cuota decimal menos uno. Para el escenario prudente se toma la menor de las siguientes probabilidades disponibles.

- La frecuencia ajustada más baja entre las series completas y recientes menos cinco puntos porcentuales.
- La estimación tras convertir un acierto en fallo en la serie que más influye.
- La probabilidad del modelo de marcadores para el mismo lado del resultado o total, cuando corresponde.

El retorno prudente debe alcanzar el 3 %. La cuota debe estar entre 1,40 y 3,00 y la diferencia absoluta entre la estimación y el inverso de la cuota debe ser inferior a 25 puntos porcentuales. El mínimo de la tarjeta es el primer precio de dos decimales que mantiene el margen prudente con los datos de la consulta. Las comprobaciones de disponibilidad y discrepancia siguen vigentes. Las capturas caducan en dos minutos o al comenzar el partido. Si la fuente indica su hora de actualización, el precio debe tener menos de una hora.

**Gráfica y chat** abre la selección exacta. **Ver argumento y riesgos** permite contrastar las dos muestras cuando existen, el último fallo, la sede y los escenarios. Los filtros son reglas de selección. Las probabilidades y los retornos son estimaciones y cada selección puede perder.

### Medir los resultados

Usa **Guardar VIP** en resultados y totales que la app puede resolver con el marcador final. Vuelve a la fecha y el deporte en **Cartelera** después del partido para actualizar el resultado. En **Mi historial** encontrarás **Mis VIP guardados** y la exportación CSV. El balance usa una unidad por selección y compara la proporción de aciertos con la media de probabilidades de las selecciones resueltas. Se separan pendientes y devoluciones. Solo se cuentan las selecciones nuevas que hayas guardado como VIP, sin modificar el precio original de un registro anterior. Es un balance personal de esa muestra.
