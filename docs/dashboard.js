"use strict";
const el = id => document.getElementById(id);
const variables = {
  temperatura: {label:"Temperatura", unit:"°C", color:"#c96836", digits:2},
  humedad: {label:"Humedad", unit:"%", color:"#2784bf", digits:2},
  presion: {label:"Presión", unit:"hPa", color:"#7968aa", digits:2}
};
const zona = "America/Guayaquil";
const hora = s => new Intl.DateTimeFormat("es-EC",{timeZone:zona,dateStyle:"short",timeStyle:"medium"}).format(s*1000);
const diaHora = new Intl.DateTimeFormat("en-CA",{timeZone:zona,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"});
const fmt = (x,d=1) => Number(x).toLocaleString("es-EC",{minimumFractionDigits:d,maximumFractionDigits:d});
const svgNS = "http://www.w3.org/2000/svg";
let muestras=[], filtradas=[], meta=1008, modo=el("modo").value, seleccionado=null, seguirUltima=true, consulta=0;
let mapa, marcador, halo, mapaFallido=false;
const coords=[-2.19616,-79.88621];
const publico=document.querySelector('meta[name="data-source"]')?.content==="snapshot";
let fechaPublicacion=null;

function tiempo(x){
  return (modo==="simulada"||modo==="demo") ? muestras[0].utc+(x.numero-1)*600 : x.utc;
}
function stats(valores){
  if(!valores.length)return null;
  return {min:Math.min(...valores),max:Math.max(...valores),media:valores.reduce((a,b)=>a+b,0)/valores.length};
}
function resumen(s,u){
  return s ? "Mín. "+fmt(s.min)+" "+u+" · Media "+fmt(s.media)+" "+u+" · Máx. "+fmt(s.max)+" "+u : "Sin lecturas";
}
function umbral(){
  const n=el("umbral").valueAsNumber;
  return Number.isFinite(n) ? n : 30;
}
function svg(tag,attrs={},texto){
  const x=document.createElementNS(svgNS,tag);
  Object.entries(attrs).forEach(([k,v])=>x.setAttribute(k,String(v)));
  if(texto!==undefined)x.textContent=texto;
  return x;
}
function line(parent,x1,y1,x2,y2,stroke="#dfe9e9",dash=""){
  parent.append(svg("line",{x1,y1,x2,y2,stroke,"stroke-dasharray":dash}));
}
function textSvg(parent,x,y,texto,anchor="middle"){
  parent.append(svg("text",{x,y,"text-anchor":anchor,fill:"#60767a","font-size":10},texto));
}
function actualizarCards(){
  const ultima=muestras.at(-1);
  for(const [key,id] of [["temperatura","temp"],["humedad","hr"],["presion","pres"]]){
    const v=variables[key];
    el(id).textContent=ultima?fmt(ultima[key],2)+" "+v.unit:"—";
    el(id+"Stats").textContent=resumen(stats(filtradas.map(x=>x[key])),v.unit);
  }
  const calientes=filtradas.filter(x=>x.temperatura>=umbral()).length;
  el("calor").textContent=filtradas.length?fmt(100*calientes/filtradas.length,1)+" %":"—";
  el("calorStats").textContent=calientes+" de "+filtradas.length+" tomas ≥ "+fmt(umbral())+" °C";
}
function elegir(numero,seguir=false){
  seleccionado=filtradas.find(x=>x.numero===numero)||filtradas.at(-1)||null;
  seguirUltima=seguir;
  el("muestra").disabled=!seleccionado;
  if(seleccionado){
    el("muestra").value=filtradas.indexOf(seleccionado)+1;
    el("muestraLabel").textContent="Toma "+seleccionado.numero+" · "+hora(tiempo(seleccionado));
  }else el("muestraLabel").textContent="Sin muestras";
  actualizarMapa();
  dibujarTendencia();
  marcarTabla();
}
function dibujarTendencia(){
  const root=el("trend"), key=el("variable").value, v=variables[key];
  root.replaceChildren(svg("title",{},v.label+" en el tiempo"));
  el("trendLegend").style.background=v.color;
  el("avgLegend").hidden=!el("media").checked;
  el("thresholdLegend").hidden=key!=="temperatura";
  const s=stats(filtradas.map(x=>x[key]));
  el("trendStats").textContent=resumen(s,v.unit);
  if(!s){textSvg(root,380,125,"Sin datos en este rango");return;}
  const x0=55,x1=744,y0=18,y1=225;
  const ini=tiempo(filtradas[0]),fin=tiempo(filtradas.at(-1));
  let min=s.min,max=s.max;
  if(key==="temperatura"){min=Math.min(min,umbral());max=Math.max(max,umbral());}
  const margen=Math.max((max-min)*0.10,key==="presion"?0.5:0.4);
  min-=margen;max+=margen;
  const x=(row,i)=>fin>ini?x0+(x1-x0)*(tiempo(row)-ini)/(fin-ini):x0+(x1-x0)*i/Math.max(1,filtradas.length-1);
  const y=value=>y1-(y1-y0)*(value-min)/(max-min);
  for(let j=0;j<=4;j++){
    const val=min+(max-min)*j/4,p=y(val);
    line(root,x0,p,x1,p);
    textSvg(root,x0-7,p+3,fmt(val,key==="presion"?1:0),"end");
  }
  for(let j=0;j<=4;j++){
    const ts=ini+(fin-ini)*j/4;
    const label=new Intl.DateTimeFormat("es-EC",{timeZone:zona,month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}).format(ts*1000);
    textSvg(root,x0+(x1-x0)*j/4,246,label,j===0?"start":j===4?"end":"middle");
  }
  if(key==="temperatura"){
    line(root,x0,y(umbral()),x1,y(umbral()),"#d84d43","5 4");
  }
  const points=filtradas.map((row,i)=>[x(row,i),y(row[key])]);
  // No se conectan artificialmente pausas de captura largas en series reales.
  const pausa=modo==="semana"?600:modo==="vscode"?15:Infinity;
  let path="";
  points.forEach(([px,py],i)=>{
    const corte=i===0||tiempo(filtradas[i])-tiempo(filtradas[i-1])>pausa;
    path+=(corte?" M":" L")+px+" "+py;
  });
  root.append(svg("path",{d:path,fill:"none",stroke:v.color,"stroke-width":2,"stroke-linejoin":"round"}));
  if(el("media").checked && filtradas.length>=12){
    let mediaPath="";
    let prev=-2;
    for(let i=11;i<filtradas.length;i++){
      const ventana=filtradas.slice(i-11,i+1);
      if(ventana.some((row,j)=>j&&tiempo(row)-tiempo(ventana[j-1])>pausa))continue;
      const m=ventana.reduce((a,row)=>a+row[key],0)/12;
      mediaPath+=(prev===i-1?" L":" M")+points[i][0]+" "+y(m);prev=i;
    }
    root.append(svg("path",{d:mediaPath,fill:"none",stroke:"#567a7e","stroke-width":1.5,"stroke-dasharray":"5 4"}));
  }
  if(seleccionado){
    const i=filtradas.indexOf(seleccionado);
    if(i>=0){
      const [px,py]=points[i];
      line(root,px,y0,px,y1,"#94aaa8","3 3");
      root.append(svg("circle",{cx:px,cy:py,r:5,fill:v.color,stroke:"#fff","stroke-width":2}));
    }
  }
  const nearest=e=>{
    const pos=root.getBoundingClientRect(), px=(e.clientX-pos.left)*760/pos.width;
    let best=0;points.forEach((p,i)=>{if(Math.abs(p[0]-px)<Math.abs(points[best][0]-px))best=i;});return best;
  };
  root.onpointermove=e=>{
    const row=filtradas[nearest(e)], tip=el("trendTip");
    tip.textContent="Toma "+row.numero+" · "+fmt(row[key],2)+" "+v.unit+" · "+hora(tiempo(row));
    tip.hidden=false;
    const pos=root.getBoundingClientRect();
    tip.style.left=Math.max(0,Math.min(e.clientX-pos.left+9,pos.width-tip.offsetWidth))+"px";
    tip.style.top="5px";
  };
  root.onpointerleave=()=>el("trendTip").hidden=true;
  root.onclick=e=>elegir(filtradas[nearest(e)].numero,false);
}

function histograma(key,id,summary){
  const data=filtradas.map(x=>x[key]), root=el(id), v=variables[key], s=stats(data);
  root.replaceChildren();
  if(!s){textSvg(root,250,110,"Sin datos");el(summary).textContent="";return;}
  const paso=key==="humedad"?5:key==="temperatura"?1:0.5;
  let inicio=Math.floor(s.min/paso)*paso;
  let fin=Math.ceil(s.max/paso)*paso;
  if(fin<=inicio)fin=inicio+paso;
  const bins=Math.max(1,Math.round((fin-inicio)/paso));
  const conteos=Array(bins).fill(0);
  data.forEach(a=>conteos[Math.min(bins-1,Math.max(0,Math.floor((a-inicio)/paso))) ]++);
  const ymax=Math.max(...conteos), x0=43,x1=485,y0=12,y1=185;
  const bw=(x1-x0)/bins;
  for(let j=0;j<=4;j++){
    const valor=Math.round(ymax*j/4), y=y1-(y1-y0)*valor/ymax;
    line(root,x0,y,x1,y);
    textSvg(root,x0-5,y+3,valor,"end");
  }
  textSvg(root,15,8,"n","start");
  conteos.forEach((n,i)=>{
    const bajo=inicio+i*paso,alto=bajo+paso,h=(y1-y0)*n/ymax;
    const barra=svg("rect",{x:x0+i*bw+2,y:y1-h,width:Math.max(1,bw-4),height:h,rx:2,fill:v.color,opacity:.85,tabindex:0,role:"img","aria-label":fmt(bajo)+" a "+fmt(alto)+" "+v.unit+": "+n+" lecturas"});
    barra.append(svg("title",{},fmt(bajo)+"–"+fmt(alto)+" "+v.unit+": "+n+" lecturas"));
    root.append(barra);
    if(bins<=8 || i%Math.ceil(bins/8)===0)textSvg(root,x0+i*bw,204,fmt(bajo,key==="presion"?1:0),"start");
  });
  textSvg(root,x1,204,fmt(fin,key==="presion"?1:0),"end");
  textSvg(root,(x0+x1)/2,226,v.unit);
  el(summary).textContent=data.length+" lecturas · "+resumen(s,v.unit);
}

function colorCalor(t){
  if(t>=umbral()+2)return "#c94543";
  if(t>=umbral())return "#eb824a";
  if(t>=umbral()-2)return "#f5d18b";
  if(t>=umbral()-5)return "#8dd8c5";
  return "#bfe2ef";
}
function diaYHora(ts){
  const partes=Object.fromEntries(diaHora.formatToParts(ts*1000).map(p=>[p.type,p.value]));
  return {dia:partes.year+"-"+partes.month+"-"+partes.day,hora:Number(partes.hour)};
}
function dibujarHeatmap(){
  const cont=el("heatmap");
  cont.replaceChildren();
  const celdas=new Map();
  filtradas.forEach(row=>{
    const {dia,hora:h}=diaYHora(tiempo(row));
    if(!celdas.has(dia))celdas.set(dia,Array.from({length:24},()=>[]));
    celdas.get(dia)[h].push(row);
  });
  function label(t,clase=""){const a=document.createElement("div");a.className="heat-label "+clase;a.textContent=t;cont.append(a);}
  label("Día / hora","day");
  for(let h=0;h<24;h++)label(String(h).padStart(2,"0"));
  for(const [dia,horas] of celdas){
    label(dia.split("-").slice(1).reverse().join("/"),"day");
    horas.forEach((rows,h)=>{
      const b=document.createElement("button");b.type="button";b.className="heatcell";
      if(!rows.length){b.disabled=true;b.textContent="·";b.title=dia+" "+h+":00 · Sin muestras";}
      else{
        const t=stats(rows.map(r=>r.temperatura)).media;
        b.textContent=fmt(t,1);b.style.background=colorCalor(t);
        if(t>=umbral()+2)b.style.color="#fff";
        b.title=dia+" "+String(h).padStart(2,"0")+":00 · "+fmt(t,2)+" °C media · "+rows.length+" tomas";
        b.setAttribute("aria-label",b.title);
        b.onclick=()=>elegir(rows.reduce((a,r)=>a.temperatura>r.temperatura?a:r).numero,false);
      }
      cont.append(b);
    });
  }
  el("heatNote").textContent=celdas.size?"Cada celda resume las mediciones disponibles en esa hora. Gris = sin registros. Al pulsar una celda se muestra su toma más cálida.":"Sin muestras para agrupar.";
}
function inicializarMapa(){
  if(!window.L)return;
  const fondo=el("map").querySelector(".map-fallback");
  if(fondo)fondo.remove();
  mapa=L.map("map",{scrollWheelZoom:false}).setView(coords,12);
  const teselas=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});
  teselas.on("tileerror",()=>{if(!mapaFallido){mapaFallido=true;L.control.attribution({prefix:"Mapa base no disponible"}).addTo(mapa);}});
  teselas.addTo(mapa);
  halo=L.circleMarker(coords,{radius:32,stroke:false,fillColor:"#218b91",fillOpacity:0.15,interactive:false}).addTo(mapa);
  marcador=L.circleMarker(coords,{radius:11,weight:3,color:"#fff",fillColor:"#218b91",fillOpacity:1}).addTo(mapa);
  marcador.bindTooltip("Guayaquil · estación simulada",{permanent:true,direction:"right",offset:[11,0]});
  marcador.bindPopup("Guayaquil · ubicación de referencia");
  el("centrar").onclick=()=>mapa.setView(coords,12);
}
function actualizarMapa(){
  const row=seleccionado;
  const hot=row&&row.temperatura>=umbral(), color=hot?"#dc5144":"#218b91";
  el("mapTemp").textContent=row?fmt(row.temperatura,2)+" °C":"—";
  el("mapDate").textContent=row?"Toma "+row.numero+" · "+hora(tiempo(row)):"Sin muestras";
  el("mapHeat").textContent=row?(hot?"Sobre el umbral":"Bajo el umbral"):"Sin datos";
  el("mapHeat").classList.toggle("hot",!!hot);
  if(marcador){
    marcador.setStyle({fillColor:row?color:"#8b9a9a"});
    halo.setStyle({fillColor:row?color:"#8b9a9a"});
    halo.setRadius(hot?44:30);
    marcador.setPopupContent(row?"<b>Guayaquil · toma "+row.numero+"</b><br>"+hora(tiempo(row))+"<br>"+fmt(row.temperatura,2)+" °C · "+fmt(row.humedad,2)+" % HR<br>"+fmt(row.presion,2)+" hPa":"Estación de referencia · sin datos");
  }
}
function marcarTabla(){
  el("tabla").querySelectorAll("tr").forEach(row=>row.classList.toggle("selected",Number(row.dataset.numero)===seleccionado?.numero));
}
function dibujarTabla(){
  const rows=filtradas.slice(-Number(el("cantidad").value)).reverse();
  el("historySummary").textContent=rows.length+" registros mostrados de "+filtradas.length+" en el rango";
  el("tabla").replaceChildren(...rows.map(row=>{
    const tr=document.createElement("tr");tr.dataset.numero=row.numero;
    for(const value of [row.numero,hora(tiempo(row)),hora(row.utc),fmt(row.temperatura,2),fmt(row.humedad,2),fmt(row.presion,2)])tr.insertCell().textContent=value;
    const estado=document.createElement("span");estado.className="status-pill"+(row.temperatura>=umbral()?" hot":"");
    estado.textContent=row.temperatura>=umbral()?"Calor":"Bajo umbral";tr.insertCell().append(estado);
    tr.onclick=()=>elegir(row.numero,false);return tr;
  }));
  marcarTabla();
}
function render(){
  const max=Number(el("rango").value);
  filtradas=max?muestras.slice(-max):muestras;
  el("progreso").max=meta;el("progreso").value=muestras.length;
  const ultima=muestras.at(-1);
  const atrasada=!publico&&ultima&&muestras.length<meta&&Date.now()/1000-ultima.utc>(modo==="semana"?600:120);
  el("estado").textContent=muestras.length+" / "+meta+" lecturas · "+(!ultima?"Esperando ESP32":muestras.length>=meta?"Completa":publico?"Avance al exportar":atrasada?"Datos atrasados":"En captura");
  el("periodo").textContent=filtradas.length?(modo==="simulada"||modo==="demo"?"Tiempo simulado · ":"Recepción · ")+hora(tiempo(filtradas[0]))+" – "+hora(tiempo(filtradas.at(-1))):"Sin lecturas";
  el("muestra").max=Math.max(1,filtradas.length);
  actualizarCards();
  elegir(seguirUltima?filtradas.at(-1)?.numero:seleccionado?.numero,seguirUltima);
  histograma("temperatura","histTemp","histTempStats");
  histograma("humedad","histHum","histHumStats");
  histograma("presion","histPres","histPresStats");
  dibujarHeatmap();
  dibujarTabla();
}
async function actualizar(){
  const actual=el("modo").value, turno=++consulta;
  try{
    const url=publico?"datos/"+encodeURIComponent(actual)+".json":"api.php?modo="+encodeURIComponent(actual);
    const r=await fetch(url,{cache:"no-store"});
    if(!r.ok)throw Error("API");
    const datos=await r.json();
    if(turno!==consulta||actual!==el("modo").value)return;
    if(modo!==actual){modo=actual;seleccionado=null;seguirUltima=true;}
    muestras=datos.muestras;meta=datos.meta;fechaPublicacion=datos.exportada_utc||null;
    el("conexion").classList.remove("error");
    el("conexion").replaceChildren(document.createElement("i"),document.createTextNode(publico?"MySQL · exportado "+(fechaPublicacion?hora(fechaPublicacion):""):"MySQL conectado"));
    el("exportar").disabled=!muestras.length;
    render();
  }catch(e){
    if(turno!==consulta)return;
    el("conexion").classList.add("error");
    el("conexion").replaceChildren(document.createElement("i"),document.createTextNode(publico?"Exportación no disponible":"MySQL sin conexión"));
    el("estado").textContent="No se pudo actualizar · último dato conservado";
  }
}
function exportar(){
  if(!muestras.length)return;
  const iso=s=>new Date(s*1000).toISOString();
  const filas=[["modo","numero","muestra_utc","recibida_utc","humedad_pct","temperatura_c","presion_hpa"],...muestras.map(x=>[modo,x.numero,iso(tiempo(x)),iso(x.utc),x.humedad,x.temperatura,x.presion])];
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([filas.map(f=>f.join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  link.download="estacion-"+modo+".csv";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
el("modo").onchange=actualizar;
el("rango").onchange=render;
el("umbral").onchange=render;
el("variable").onchange=dibujarTendencia;
el("media").onchange=dibujarTendencia;
el("muestra").oninput=()=>{const row=filtradas[Number(el("muestra").value)-1];if(row)elegir(row.numero,false);};
el("ultima").onclick=()=>elegir(filtradas.at(-1)?.numero,true);
el("cantidad").onchange=dibujarTabla;
el("exportar").onclick=exportar;
inicializarMapa();
actualizar();
setInterval(actualizar,publico?60000:10000);
