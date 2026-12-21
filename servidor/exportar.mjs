import {chromium} from 'playwright-core';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';

const modo=process.argv[2] ?? 'demo';
if(!['demo','semana','simulada','vscode'].includes(modo))throw Error('Modo inválido');
const ruta=n=>fileURLToPath(new URL(n,import.meta.url));
const navegador=await chromium.launch({channel:'chrome',headless:true});
try{
  const pagina=await navegador.newPage({viewport:{width:1180,height:900}});
  await pagina.goto('http://127.0.0.1:8088');
  await pagina.locator('#modo').selectOption(modo);
  await pagina.waitForFunction(()=>!document.querySelector('#exportar').disabled);
  const descarga=pagina.waitForEvent('download');
  await pagina.getByRole('button',{name:'Descargar serie completa (CSV)'}).click();
  const csv=ruta('../datos/estacion-'+modo+'.csv');
  await (await descarga).saveAs(csv);
  const filas=(await readFile(csv,'utf8')).trim().split(/\r?\n/).slice(1);
  filas.forEach((fila,i)=>{
    const [serie,numero,muestra,recibida,h,t,p]=fila.split(',');
    if(serie!==modo || Number(numero)!==i+1 || !Date.parse(muestra) || !Date.parse(recibida) || ![h,t,p].every(x=>Number.isFinite(Number(x))))throw Error('Fila inválida '+(i+1));
  });
  await pagina.screenshot({path:ruta('../evidencias/dashboard-'+modo+'.png'),fullPage:true});
  console.log(filas.length+' muestras exportadas ('+modo+')');
}finally{await navegador.close()}
