#include <WiFi.h>
#include <Wire.h>
#include <DHT.h>
#include <Adafruit_BMP085.h>
#include <SPI.h>
#include <Adafruit_ILI9341.h>
#include <Adafruit_FT6206.h>
#include <esp_http_client.h>
#include <esp_crt_bundle.h>
#include <time.h>

DHT dht(4, DHT22);
Adafruit_BMP085 bmp;
Adafruit_ILI9341 tft(5, 16, 17);
Adafruit_FT6206 tactil;
String url, clave, modo;
int numero, meta;

const uint16_t FONDO=0x1126, PANEL=0x1AA9, TEXTO=ILI9341_WHITE;
const uint16_t GRIS=0xBDF7, CALOR=0xFC88, HUMEDAD=0x4E1F, PRESION=0xB49F, VERDE=0x46D0;
bool tieneTactil=false, hayDatos=false, pulsado=false, vistaGrafica=false, pantallaLista=false;
float ultT=0, ultH=0, ultP=0;
int ultimaMuestra=0;
const int VENTANA=24;
float historialT[VENTANA], historialH[VENTANA];
int cantidad=0;

void texto(int x,int y,const String &s,uint16_t color,uint8_t size=1) {
  tft.setCursor(x,y);
  tft.setTextColor(color);
  tft.setTextSize(size);
  tft.print(s);
}

void encabezado(const String &titulo) {
  tft.fillScreen(FONDO);
  tft.fillRect(0,0,320,38,PANEL);
  texto(12,8,titulo,TEXTO,2);
  texto(12,25,"GUAYAQUIL  |  DATOS SIMULADOS",VERDE);
}

void botones() {
  tft.fillRoundRect(10,202,145,30,6,vistaGrafica?PANEL:VERDE);
  tft.fillRoundRect(165,202,145,30,6,vistaGrafica?VERDE:PANEL);
  texto(24,212,"MEDICIONES",vistaGrafica?TEXTO:FONDO,2);
  texto(180,212,"TENDENCIAS",vistaGrafica?FONDO:TEXTO,2);
}

void tarjeta(int y,const String &label,const String &valor,uint16_t color) {
  tft.fillRoundRect(10,y,300,45,6,PANEL);
  tft.fillRect(10,y+5,3,35,color);
  texto(21,y+7,label,GRIS);
  texto(21,y+20,valor,color,2);
}

void renderPantalla() {
  pantallaLista=true;
  encabezado(vistaGrafica?"TENDENCIAS":"ESTACION IoT");
  if(!hayDatos) {texto(14,60,"Esperando la primera muestra",GRIS);botones();return;}
  if(!vistaGrafica) {
    tarjeta(43,"TEMPERATURA",String(ultT,1)+" C",ultT>=30?ILI9341_RED:CALOR);
    tarjeta(92,"HUMEDAD RELATIVA",String(ultH,1)+" %",HUMEDAD);
    tarjeta(141,"PRESION BAROMETRICA",String(ultP,1)+" hPa",PRESION);
  }else{
    texto(14,45,"TEMPERATURA (20-35 C)",CALOR);
    texto(14,111,"HUMEDAD (50-90 %)",HUMEDAD);
    tft.drawRect(12,59,296,47,GRIS);
    tft.drawRect(12,125,296,47,GRIS);
    for(int i=1;i<cantidad;i++){
      int x0=13+(i-1)*293/(VENTANA-1),x1=13+i*293/(VENTANA-1);
      int t0=104-constrain((historialT[i-1]-20)*44/15,0.0,44.0);
      int t1=104-constrain((historialT[i]-20)*44/15,0.0,44.0);
      int h0=170-constrain((historialH[i-1]-50)*44/40,0.0,44.0);
      int h1=170-constrain((historialH[i]-50)*44/40,0.0,44.0);
      tft.drawLine(x0,t0,x1,t1,CALOR);
      tft.drawLine(x0,h0,x1,h1,HUMEDAD);
    }
    texto(14,179,"Ultimas "+String(cantidad)+" tomas",GRIS);
  }
  texto(12,192,"Muestra "+String(ultimaMuestra)+"/"+String(meta)+"  |  "+modo,VERDE);
  botones();
}

void mostrar(const String &mensaje) {
  hayDatos=false; pantallaLista=false;
  encabezado("ESTACION IoT");
  tft.setCursor(14,65);
  tft.setTextColor(TEXTO);
  tft.setTextSize(2);
  tft.print(mensaje);
  botones();
}

void registrarPantalla(float t,float h,float p){
  ultT=t;ultH=h;ultP=p;ultimaMuestra=numero;hayDatos=true;
  if(cantidad==VENTANA){
    for(int i=1;i<VENTANA;i++){historialT[i-1]=historialT[i];historialH[i-1]=historialH[i];}
    cantidad--;
  }
  historialT[cantidad]=t;historialH[cantidad]=h;cantidad++;
  if(pantallaLista && !vistaGrafica){
    // Actualizar Ãºnicamente las cifras para evitar parpadeo y conservar los botones disponibles.
    tft.setTextSize(2);
    tft.setTextColor(ultT>=30?ILI9341_RED:CALOR,PANEL);
    tft.setCursor(21,63); tft.print(String(ultT,1)+" C       ");
    tft.setTextColor(HUMEDAD,PANEL);tft.setCursor(21,112);tft.print(String(ultH,1)+" %       ");
    tft.setTextColor(PRESION,PANEL);tft.setCursor(21,161);tft.print(String(ultP,1)+" hPa     ");
    tft.setTextSize(1);tft.setTextColor(VERDE,FONDO);tft.setCursor(12,192);
    tft.print("Muestra "+String(ultimaMuestra)+"/"+String(meta)+"  |  "+modo+"    ");
    tft.setTextColor(TEXTO);
  }else renderPantalla();
}

void atenderTactil(){
  if(!tieneTactil)return;
  bool ahora=tactil.touched();
  if(ahora && !pulsado){
    TS_Point p=tactil.getPoint();
    // Coordenadas FT6206 convertidas al eje horizontal de la pantalla.
    int x=p.y, y=240-p.x;
    if(y>=196 && y<=239){
      bool nueva=x>=160;
      if(nueva!=vistaGrafica){vistaGrafica=nueva;renderPantalla();}
      Serial.printf("Vista tactil: %s\n",vistaGrafica?"Tendencias":"Mediciones");
    }
  }
  pulsado=ahora;
}

void esperarPantalla(unsigned long ms){
  unsigned long inicio=millis();
  while(millis()-inicio<ms){atenderTactil();delay(20);}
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
      esperarPantalla(50);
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
  SPI.begin(18,19,23,5);
  tft.begin();
  tft.setRotation(1);
  tieneTactil=tactil.begin(40);
  Serial.println(tieneTactil?"Pantalla tactil FT6206 lista":"FT6206 no disponible");
  if (!bmp.begin()) { mostrar("Revisar BMP180"); while(true) delay(1000); }
  mostrar("Estacion ambiental\nConfigurar por serial");
  Serial.println("Introducir en una linea: URL_HTTPS CLAVE demo|semana|simulada|vscode");
  Serial.println("Escribe vista para ver los sensores sin conectar un servidor.");
  while (url.isEmpty()) {
    if (!Serial.available()) { esperarPantalla(50); continue; }
    String linea=Serial.readStringUntil('\n');
    linea.trim();
    if (linea=="vista") { modo="vista"; numero=1; meta=288; return; }
    if (linea=="local semana" || linea=="local demo" || linea=="local simulada" || linea=="local vscode") {
      modo=linea.substring(6); url="local"; break;
    }
    int a=linea.indexOf(' '), b=linea.lastIndexOf(' ');
    if (a<9 || b<=a+1 || !linea.startsWith("https://")) continue;
    modo=linea.substring(b+1);
    if (modo!="demo" && modo!="semana" && modo!="simulada" && modo!="vscode") continue;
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
      if (url!="local" && numero<=meta) esperarPantalla(1000UL*espera);
      break;
    }
    esperarPantalla(5000);
  }
}

void loop() {
  if(numero>meta) { esperarPantalla(1000); return; }
  if (url=="local" && modo!="demo") {
    Serial.println("ESTACION_TURNO "+String(numero));
    unsigned long ultimoAviso=millis();
    while (true) {
      if (Serial.available() && Serial.readStringUntil('\n').equals("MEDIR "+String(numero))) break;
      if (modo=="vscode" && millis()-ultimoAviso>=5000) {
        Serial.println("ESTACION_TURNO "+String(numero));
        ultimoAviso=millis();
      }
      esperarPantalla(20);
    }
  }
  float base=dht.readHumidity(), t=dht.readTemperature(), p=bmp.readPressure()/100.0f;
  if(!isfinite(base)||!isfinite(t)||p<300||p>1100) {
    mostrar("Revisar sensores"); delay(2500); return;
  }
  // El DHT22 aporta la referencia. El ciclo diario sintetico varia la humedad enviada.
  float fase=TWO_PI*(numero-1)/144.0f;
  float h=constrain(base+11*sin(fase)+2*sin(3*fase),0.0,100.0);
  t=constrain(t-3.5*sin(fase),-40.0,80.0);
  String datos="numero="+String(numero)+"&temperatura="+String(t,2)+"&humedad="+String(h,2)+"&presion="+String(p,2);
  registrarPantalla(t,h,p);
  if (modo=="vista") { Serial.println(datos); numero++; esperarPantalla(2500); return; }
  while(true) {
    String respuesta;
    if(solicitar(url,datos,respuesta) && respuesta=="{\"confirmada\":"+String(numero)+"}") break;
    esperarPantalla(5000);
  }
  Serial.printf("MySQL confirma %d/%d, humedad %.2f %%\n",numero,meta,h);
  numero++;
  if(numero<=meta && (modo=="demo" || url!="local")) esperarPantalla(modo=="demo"?2500UL:(modo=="simulada"?10000UL:(modo=="vscode"?2500UL:180000UL)));
}
