import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';


const modo=process.argv[2] ?? 'semana';
if(!['semana','demo','simulada'].includes(modo)) throw Error('Elige semana, demo o simulada');
const archivo=nombre=>new URL(nombre,import.meta.url);
const key=(await readFile(archivo('.env'),'utf8')).match(/^DEVICE_KEY=(.+)$/m)[1].trim();
const api='http://127.0.0.1:8088/api.php?modo='+modo;
const pausa=ms=>new Promise(r=>setTimeout(r,ms));

async function adquirir(){
  const navegador=await chromium.launch({channel:'chrome',headless:process.env.ESTACION_VISIBLE!=='1',args:['--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  try {
    const pagina=await navegador.newPage();
    await pagina.goto('https://wokwi.com/projects/new/esp32');
    for(const nombre of ['sketch.ino','diagram.json']){
      await pagina.getByRole('button',{name:nombre,exact:true}).click();
      const editor=pagina.getByRole('textbox').first();
      await editor.focus();
      await pagina.keyboard.press('Control+a');
      await pagina.keyboard.insertText(await readFile(archivo('../firmware/'+nombre),'utf8'));
    }
    const grupo=pagina.getByRole('button',{name:'Library Manager'}).locator('..');
    await grupo.getByRole('button').last().click();
    await pagina.getByRole('menuitem',{name:'New file...'}).click();
    const dialogo=pagina.getByRole('dialog');
    await dialogo.getByRole('textbox').fill('libraries.txt');
    await dialogo.getByRole('button',{name:'Create',exact:true}).click();
    await dialogo.waitFor({state:'hidden'});
    await pagina.getByRole('button',{name:'libraries.txt',exact:true}).click();
    await pagina.getByRole('textbox').first().focus();
    await pagina.keyboard.press('Control+a');
    await pagina.keyboard.insertText(await readFile(archivo('../firmware/libraries.txt'),'utf8'));
    await pagina.getByRole('button',{name:'sketch.ino',exact:true}).click();
    await pagina.getByRole('button',{name:'Start the simulation'}).click();
    const consola=pagina.getByRole('tabpanel');
    await consola.getByText(/Introducir en una linea/).first().waitFor({timeout:480000});
    const entrada=consola.getByRole('textbox');
    async function enviar(texto){ await entrada.fill(texto); await entrada.press('Enter'); }
    await enviar('local '+modo);
    let anterior='', ultimaActividad=Date.now(), proxima=0;
    const periodo=modo==='semana'?180000:10000;
    while(true){
      const salida=await consola.innerText();
      const eventos=[...salida.matchAll(/ESTACION_TURNO (\d+)|ESTACION_SIGUIENTE|ESTACION_DATOS (numero=\d+&temperatura=-?[\d.]+&humedad=[\d.]+&presion=[\d.]+)/g)];
      const evento=eventos.at(-1);
      // Incluye contexto para volver a confirmar una retransmisión idéntica.
      const firma=evento?salida.slice(Math.max(0,evento.index-100),evento.index+evento[0].length):'';
      if(evento && firma!==anterior){
        let respuesta;
        if(evento[1]){
          await pausa(Math.max(0,proxima-Date.now()));
          await enviar('MEDIR '+evento[1]);
          proxima=Date.now()+periodo;
          anterior=firma; ultimaActividad=Date.now();
          continue;
        }
        if(evento[2]){
          const r=await fetch(api,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','X-Device-Key':key},body:evento[2],redirect:'error'});
          if(!r.ok)throw Error('MySQL HTTP '+r.status);
          respuesta=await r.text();
          console.log(new Date().toISOString(),modo,respuesta);
        }else{
          const r=await fetch(api+'&siguiente=1');
          if(!r.ok)throw Error('Consulta HTTP '+r.status);
          respuesta=await r.text();
          proxima=Date.now()+1000*Number(respuesta.trim().split(/\s+/)[1]);
        }
        await enviar('OK '+respuesta);
        if(evento[2] && JSON.parse(respuesta).confirmada===(modo==='demo'?288:1008)) return;
        anterior=firma; ultimaActividad=Date.now();
      }
      if(Date.now()-ultimaActividad>15*60*1000)throw Error('Simulación sin respuesta durante 15 min');
      await pausa(modo==='demo'?750:300);
    }
  }finally{ await navegador.close(); }
}
while(true){
  try{
    const r=await fetch(api+'&siguiente=1');
    if(!r.ok)throw Error('Consulta HTTP '+r.status);
    if(parseInt(await r.text(),10)>(modo==='demo'?288:1008))break;
    await adquirir();break;
  }catch(e){console.error(new Date().toISOString(),e.message);await pausa(30000);}
}
