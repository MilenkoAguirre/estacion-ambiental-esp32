# Estación ambiental con ESP32
Proyecto final de Advanced Computer Structures — Milenko Aguirre.

- [Dashboard público en GitHub Pages](https://milenkoaguirre.github.io/estacion-ambiental-esp32/)
- [Simulador en Wokwi](https://wokwi.com/projects/483889600551701505)
- [Programa Arduino](EstacionAmbiental/EstacionAmbiental.ino) · [Diagrama](firmware/diagram.json) · [Librerías](firmware/libraries.txt)
- [Guía de instalación y adquisición](ESTACION.md)

## Probar el ESP32
Pulsa ▶ en Wokwi, escribe `vista` en el monitor serie y pulsa Enter. La pantalla TFT ILI9341 táctil de 2,8 pulgadas visualiza temperatura (°C), humedad relativa (%) y presión (hPa). Pulsa **Mediciones** o **Tendencias** en la pantalla para alternar entre los indicadores y la gráfica reciente.

## Arquitectura y correspondencia con la consigna
El caso docente especifica BME280, ESP32, Wi-Fi, HTTP POST cada 10 minutos, PHP, MySQL y dashboard. Esta variante virtual combina DHT22 y BMP180. La presión se convierte de Pa a hPa. El firmware permite el envío HTTPS y la adquisición que se verificó localmente utiliza un puente serie que hace el POST a PHP. MySQL valida y guarda cada lectura con fecha de recepción, serie y número de muestra.

| Serie | Meta | Intervalo de captura actual |
|---|---:|---|
| Demostración acelerada | 288 | 2,5 s más latencia |
| Semana simulada | 1.008 | 10 s, con escala simulada de 10 min |
| VS Code | 1.008 | 2,5 s |
| Semanal | 1.008 | 3 min (las primeras muestras se adquirieron a 10 min) |

Todas las mediciones son simuladas. La temperatura y humedad varían mediante un ciclo sintético; la presión se lee del BMP180 virtual. La primera demostración tenía temperatura fija. El mapa señala la ubicación de referencia de Guayaquil, sin representar mediciones georreferenciadas reales.

El dashboard ofrece series separadas, filtros, tendencias con media móvil, histogramas, umbral de calor ajustable, mapa interactivo, mapa térmico por día/hora e historial descargable. En GitHub Pages se visualiza la última exportación desde MySQL y su fecha; el servidor local consulta PHP en directo. La publicación estática no necesita que la computadora esté encendida para consultar los datos ya publicados.

## Ejecutar desde VS Code
Instala Arduino CLI y el núcleo de Espressif, luego compila desde la raíz del repositorio:

```powershell
arduino-cli lib install "DHT sensor library" "Adafruit Unified Sensor" "Adafruit BMP085 Library" "Adafruit ILI9341" "Adafruit FT6206 Library" "Adafruit GFX Library" "Adafruit BusIO"
arduino-cli compile --fqbn esp32:esp32:esp32 --output-dir firmware/build EstacionAmbiental
```

Abre la carpeta `firmware` en VS Code y ejecuta **Wokwi: Start Simulator**. En modo `vista` puedes probar la TFT de forma independiente. Para capturar en MySQL, sigue la guía de instalación.

## Publicar datos nuevos
Con la base MySQL local en ejecución, usa `python servidor/exportar_web.py` para actualizar la copia estática de GitHub Pages en `docs/`. Publica los cambios de esa carpeta con Git. PHP, credenciales y los procesos de adquisición permanecen en el entorno local.
