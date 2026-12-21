# Estación ambiental con ESP32

El ESP32 lee temperatura y humedad de referencia del DHT22 y presión del BMP180. Sobre la humedad de referencia aplica un ciclo sintético reproducible de 144 muestras con amplitudes de 11 y 2 puntos porcentuales. El valor resultante aparece en el TFT ILI9341 táctil y viaja por HTTPS a PHP y MySQL. La temperatura también sigue un ciclo diario simulado de ±3,5 °C respecto del DHT22, en sentido opuesto al ciclo principal de humedad. La presión conserva el valor del BMP180. Las muestras anteriores a este cambio mantienen la temperatura original.

## Abrir el laboratorio

**Ejecución automática en esta computadora.** Con Docker Desktop, Node.js y Google Chrome instalados, entra en `Proyecto_IoT/servidor` y ejecuta `.\iniciar.ps1`, `npm ci --ignore-scripts` y `node adquirir.mjs semana`. Para la semana simulada ejecuta `node adquirir.mjs simulada` en otra terminal. Para la serie rápida usa `node adquirir.mjs demo` en otra terminal. El programa abre Chrome sin ventana, carga el circuito en el editor web y devuelve al ESP32 la confirmación de MySQL después de cada muestra. El transporte de esta ejecución es monitor serie de Wokwi → proceso local → PHP → MySQL. La clave queda en la computadora. No necesita dominio, túnel ni token de Wokwi CI. El programa reintenta los fallos y retoma la secuencia de MySQL. Usa una sola instancia por modo.

**Ver el circuito.** Para ejecutar el mismo programa con el TFT ILI9341 táctil a la vista establece `$env:ESTACION_VISIBLE='1'` antes de iniciarlo. El dashboard muestra el histórico independientemente de cómo se abrió Chrome.

**Conexión directa opcional por Wi-Fi y HTTPS.** Esta variante introduce en el simulador una clave de escritura del laboratorio. La ejecución automática anterior evita ese paso.

1. Desde la raíz del curso ejecuta en PowerShell `& .\Proyecto_IoT\servidor\iniciar.ps1 -Internet`. Se requiere Docker Desktop en ejecución. El volumen de MySQL conserva las muestras al detener los contenedores.
2. Abre [el editor ESP32](https://wokwi.com/projects/new/esp32). En las pestañas existentes reemplaza el contenido de `sketch.ino` y `diagram.json` por sus homónimos de `firmware`. En la flecha junto a las pestañas elige **Upload file(s)** y selecciona `firmware/libraries.txt`. Inicia la simulación con ▶. Para guardar un enlace editable inicia sesión en Wokwi.
3. En PowerShell ejecuta `& .\Proyecto_IoT\servidor\conectar.ps1 semana`. Pega el portapapeles en la entrada del monitor serie y pulsa Enter. La línea contiene una clave de escritura para este laboratorio. Mantenla fuera del código compartido y de las capturas.
4. Abre [el dashboard local](http://localhost:8088) y selecciona la serie correspondiente. Para compartirlo mientras el túnel esté activo, usa la URL HTTPS que imprime el script. La pantalla TFT ILI9341 táctil muestra la muestra en curso y el monitor serie confirma su escritura en MySQL.

## Calendario

| Modo | Muestras | Cadencia | Tiempo que representa |
|---|---:|---|---|
| demo | 288 | Pausa de 2,5 segundos entre envíos más tiempo de red | Dos días modelados en intervalos de diez minutos |
| semana | 1.008 | Una toma cada 3 minutos desde el cambio de cadencia | Tiempo de recepción real; se conservan las fechas anteriores |
| simulada | 1.008 | Una toma cada 10 segundos | Siete días modelados en pasos de diez minutos |

Para la demostración abre otra pestaña de la estación y ejecuta `conectar.ps1 demo`. Cada modo tiene su propia serie en MySQL. Al reiniciar, el ESP32 consulta el número siguiente y reanuda la serie. Durante una interrupción se conserva lo recibido y la serie semanal muestra el hueco de tiempo real. Si el navegador suspende Wokwi o el equipo entra en reposo, la adquisición se interrumpe. Mantén la pestaña activa, Docker y la computadora encendidos. El dashboard se puede cerrar.

Las fechas de recepción se conservan en UTC y se muestran en hora de Guayaquil. En la demo, la hora de muestra se calcula desde la primera recepción y el número de secuencia. Para detener el servicio usa `docker compose -p estacion-iot --profile internet stop` desde `servidor`. Si cambia el túnel, vuelve a ejecutar el script de conexión y reinicia el ESP32.

## Alojamiento

El túnel temporal permite probar el circuito sin comprar un dominio. Para la presentación, un plan de Morphosis con PHP, PDO MySQL, MySQL persistente y HTTPS puede alojar la aplicación. Configura las variables privadas del servidor y adapta el host MySQL a su proveedor antes de migrar. El túnel local depende de la computadora y de la disponibilidad del servicio de prueba. [Documentación de Cloudflare](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

## Lecturas directas desde VS Code

La serie **VS Code · en directo** registra hasta 1.008 lecturas de la pantalla TFT ILI9341 táctil, con una espera de 2,5 segundos entre tomas. Tiene su propia numeración y muestra la hora de recepción. La serie semanal y la semana simulada conservan su histórico.

- Ejecuta `python -m pip install --target .deps pyserial==3.5` desde `servidor` una sola vez.
- Inicia la base de datos con `./iniciar.ps1`. Abre `publicacion/firmware` en VS Code, inicia Wokwi con el firmware compilado y deja visible su pestaña. La configuración `wokwi.toml` habilita RFC2217 en el puerto 4000.
- Ejecuta `python adquirir_vscode.py` desde `servidor`. El puente selecciona el modo `local vscode` automáticamente, sincroniza la numeración con PHP, guarda las mediciones en MySQL y confirma cada lectura en el terminal serie.
- Selecciona **VS Code · en directo** en el dashboard. Si el simulador está en modo `vista`, reinícialo para que pueda aceptar el modo de adquisición.
- Tras apagar la computadora, vuelve a iniciar los servicios, el puente y el simulador. La secuencia continúa desde MySQL.

Documentación de la comunicación serie: https://docs.wokwi.com/vscode/project-config#serial-port-forwarding

## Dashboard público

GitHub Pages sirve una copia de solo lectura de las cuatro series exportadas de MySQL. Al publicar una actualización, ejecuta `python servidor/exportar_web.py` y registra los cambios de la carpeta `docs/` en GitHub. El encabezado indica cuándo se exportaron los datos. El dashboard local conserva su consulta PHP en directo.
