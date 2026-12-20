# Estación ambiental con ESP32
Proyecto final de Advanced Computer Structures. Milenko Aguirre.

[Abrir el simulador público en Wokwi](https://wokwi.com/projects/483889600551701505)

## Probar la estación
En Wokwi pulsa ▶, escribe `vista` en el monitor serie y pulsa Enter. El OLED muestra temperatura (°C), humedad relativa (%) y presión barométrica (hPa). La vista previa avanza cada 2,5 segundos. Puedes variar la presión con el control del BMP180.

[Programa Arduino para el ESP32](EstacionAmbiental/EstacionAmbiental.ino) · [Circuito](firmware/diagram.json) · [Librerías Arduino](firmware/libraries.txt) · [Guía de instalación y adquisición](ESTACION.md)

## Correspondencia con la consigna
Según el apéndice del caso de la estación IoT, pp. 2–4, y la presentación de la semana 1:

| Función | Implementación |
|---|---|
| Medir tres variables | El caso físico usa BME280. La simulación usa DHT22 y BMP180. La presión se convierte de Pa a hPa dividiendo por 100. |
| Procesar en el ESP32 | El programa Arduino lee los sensores, calcula los ciclos simulados y actualiza la pantalla SSD1306. |
| Transmitir cada 10 minutos | Modo semanal con POST por Wi-Fi/HTTPS disponible. La adquisición local demostrada usa monitor serie y un proceso Node que realiza el POST a PHP. |
| Validar y almacenar | PHP valida los rangos, autentica escrituras y usa consultas preparadas. MySQL guarda la hora de recepción y evita duplicados por serie y número. |
| Visualizar indicadores e historial | El dashboard muestra las tres variables y permite elegir cuántas filas consultar y descargar la serie en CSV. |

[Serie acelerada de 288 muestras](datos/demo.csv). Corresponde a la primera ejecución, cuando la temperatura estaba fija. La versión actual varía automáticamente temperatura y humedad respecto del DHT22. El BMP180 conserva la presión seleccionada. Todos los datos son simulados. La serie semanal acumula hasta 1.008 muestras; las interrupciones quedan visibles en la hora de recepción.

## Simular desde Visual Studio Code
Desde la raíz del repositorio, con Arduino CLI y el paquete de placas de Espressif instalados, ejecuta los comandos de abajo. En VS Code abre la carpeta `firmware`, selecciona **Wokwi: Start Simulator** en la paleta de comandos y escribe `vista` en el monitor serie.

```powershell
arduino-cli lib install "DHT sensor library" "Adafruit Unified Sensor" "Adafruit BMP085 Library" "Adafruit SSD1306" "Adafruit GFX Library" "Adafruit BusIO"
arduino-cli compile --fqbn esp32:esp32:esp32 --output-dir firmware/build EstacionAmbiental
```
