#include <WiFi.h>
#include <Wire.h>
#include <DHT.h>
#include <Adafruit_BMP085.h>
#include <Adafruit_SSD1306.h>
#include <esp_http_client.h>
#include <esp_crt_bundle.h>
#include <time.h>

DHT dht(4, DHT22);
Adafruit_BMP085 bmp;
Adafruit_SSD1306 oled(128, 64, &Wire, -1);
String url, clave, modo;
int numero, meta;

void mostrar(const String &texto) {
  oled.clearDisplay();
  oled.setCursor(0, 0);
  oled.print(texto);
  oled.display();
}

esp_err_t recibir(esp_http_client_event_t *evento) {
  if (evento->event_id == HTTP_EVENT_ON_DATA && evento->user_data) {
    String *respuesta = static_cast<String *>(evento->user_data);
    if (respuesta->length() + evento->data_len < 256)
      respuesta->concat(static_cast<const char *>(evento->data), evento->data_len);
  }
  return ESP_OK;
}

bool solicitar(const String &ruta, const String &datos, String &respuesta) {
  if (url == "local") {
    Serial.println(datos.isEmpty() ? "ESTACION_SIGUIENTE" : "ESTACION_DATOS " + datos);
    unsigned long inicio = millis();
    while (millis() - inicio < 60000) {
      if (Serial.available()) {
        respuesta = Serial.readStringUntil('\n');
        respuesta.trim();
        if (respuesta.startsWith("OK ")) { respuesta.remove(0,3); return true; }
      }
      delay(50);
    }
    return false;
  }
  esp_http_client_config_t cfg = {};
  cfg.url = ruta.c_str();
  cfg.crt_bundle_attach = esp_crt_bundle_attach;
  cfg.event_handler = recibir;
  cfg.user_data = &respuesta;
  cfg.timeout_ms = 15000;
  cfg.disable_auto_redirect = true;
  auto cliente = esp_http_client_init(&cfg);
  if (!cliente) return false;
  if (datos.length()) {
    esp_http_client_set_method(cliente, HTTP_METHOD_POST);
    esp_http_client_set_header(cliente, "Content-Type", "application/x-www-form-urlencoded");
    esp_http_client_set_header(cliente, "X-Device-Key", clave.c_str());
    esp_http_client_set_post_field(cliente, datos.c_str(), datos.length());
  }
  esp_err_t err = esp_http_client_perform(cliente);
  int status = esp_http_client_get_status_code(cliente);
  esp_http_client_cleanup(cliente);
  if (err != ESP_OK || status != 200) Serial.printf("Reintento HTTP %d (%s)\n", status, esp_err_to_name(err));
  return err == ESP_OK && status == 200;
}

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);
  dht.begin();
  if (!oled.begin(SSD1306_SWITCHCAPVCC,0x3c)) { Serial.println("Fallo OLED"); while(true) delay(1000); }
  oled.setTextColor(SSD1306_WHITE);
  oled.setTextSize(1);
  if (!bmp.begin()) { mostrar("Revisar BMP180"); while(true) delay(1000); }
  mostrar("Estacion ambiental\nConfigurar por serial");
  Serial.println("Introducir en una linea: URL_HTTPS CLAVE demo|semana");
  Serial.println("Escribe vista para ver los sensores sin conectar un servidor.");
  while (url.isEmpty()) {
    if (!Serial.available()) { delay(50); continue; }
    String linea=Serial.readStringUntil('\n');
    linea.trim();
    if (linea=="vista") { modo="vista"; numero=1; meta=288; return; }
    if (linea=="local semana" || linea=="local demo") {
      modo=linea.substring(6); url="local"; break;
    }
    int a=linea.indexOf(' '), b=linea.lastIndexOf(' ');
    if (a<9 || b<=a+1 || !linea.startsWith("https://")) continue;
    modo=linea.substring(b+1);
    if (modo!="demo" && modo!="semana") continue;
    clave=linea.substring(a+1,b);
    url=linea.substring(0,a)+"/api.php?modo="+modo;
  }
  meta = modo=="demo" ? 288 : 1008;
  if (url!="local") {
  WiFi.begin("Wokwi-GUEST","",6);
  WiFi.setAutoReconnect(true);
  while(WiFi.status()!=WL_CONNECTED) delay(250);
  configTime(0,0,"time.google.com","pool.ntp.org");
  }
  // El TLS verifica la cadena y el nombre del servidor.
  while (true) {
    String respuesta;
    int espera=0;
    if (solicitar(url+"&siguiente=1","",respuesta) &&
        sscanf(respuesta.c_str(),"%d %d",&numero,&espera)==2 && numero>=1) {
      if (numero<=meta) delay(1000UL*espera);
      break;
    }
    delay(5000);
  }
}

void loop() {
  if(numero>meta) { mostrar("Serie completa\n"+String(meta)+" lecturas"); delay(60000); return; }
  float base=dht.readHumidity(), t=dht.readTemperature(), p=bmp.readPressure()/100.0f;
  if(!isfinite(base)||!isfinite(t)||p<300||p>1100) {
    mostrar("Revisar sensores"); delay(2500); return;
  }
  // El DHT22 aporta la referencia. El ciclo diario sintetico varia la humedad enviada.
  float fase=TWO_PI*(numero-1)/144.0f;
  float h=constrain(base+11*sin(fase)+2*sin(3*fase),0.0,100.0);
  t=constrain(t-3.5*sin(fase),-40.0,80.0);
  String datos="numero="+String(numero)+"&temperatura="+String(t,2)+"&humedad="+String(h,2)+"&presion="+String(p,2);
  mostrar("ESTACION / "+modo+"\n\nHR "+String(h,1)+" %\nT  "+String(t,1)+" C\nP  "+String(p,1)+" hPa\n\nMuestra "+String(numero)+"/"+meta);
  if (modo=="vista") { Serial.println(datos); numero++; delay(2500); return; }
  while(true) {
    String respuesta;
    if(solicitar(url,datos,respuesta) && respuesta=="{\"confirmada\":"+String(numero)+"}") break;
    delay(5000);
  }
  Serial.printf("MySQL confirma %d/%d, humedad %.2f %%\n",numero,meta,h);
  numero++;
  if(numero<=meta) delay(modo=="demo"?2500UL:600000UL);
}
