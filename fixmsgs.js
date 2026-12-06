// Edita mensajes del bot en lugar (sin borrar nada). Modo ver: solo lectura.
const H={Authorization:`Bot ${process.env.DISCORD_TOKEN}`,'Content-Type':'application/json'};
const API='https://discord.com/api/v10';
const G='1520940076614553650';
const MODE=process.env.MODE||'ver';
const BIB={m1:'1579164808173854790',m2:'1579164878415990925',ciencias:'1579164922913234964',lenguaje:'1579164970141090014',historia:'1579165014156247070'};
const WEL='1520968403853250600';
const descr='Aquí preparas la PAES con material ordenado y una comunidad que se ayuda. Empieza así:\n\n'+
'**1.** Lee el reglamento en <#1520940535295250433>.\n'+
'**2.** Elige tus roles en <id:customize> (arriba de la lista de canales): tus pruebas y, si quieres aparecer en el ranking del desafío, el rol Ranking.\n'+
`**3.** Entra a la biblioteca de tu materia (<#${BIB.m1}>, <#${BIB.m2}>, <#${BIB.ciencias}>, <#${BIB.lenguaje}> o <#${BIB.historia}>): material oficial DEMRE y carpetas de preus, solo lectura.\n`+
'**4.** Haz el desafío del día en <#1531136613885673533> y mira cómo te fue contra la comunidad.\n\n'+
'Dudas o ideas: <#1520940545868828735>.';
const emb={author:{name:'PAES X'},title:'Bienvenido a PAES X',description:descr,color:0xB3283A,footer:{text:'PAES X \u2022 Tu esfuerzo de hoy es tu cupo de ma\u00f1ana.'}};
const j=async(u,o)=>{const r=await fetch(API+u,Object.assign({headers:H},o||{}));let t=null;try{t=await r.json()}catch(e){}return {s:r.status,t}};
(async()=>{
 const me=(await j('/users/@me')).t;
 const chs=(await j(`/guilds/${G}/channels`)).t;
 const ids=new Set(chs.map(c=>c.id));
 const teo=chs.filter(c=>/teoria-/.test(c.name));
 const sh=s=>String(s||'').slice(0,700).replace(/\n/g,'\\n');
 const botMsgs=async ch=>{const l=(await j(`/channels/${ch}/messages?limit=50`)).t;return Array.isArray(l)?l.filter(m=>m.author&&m.author.id===me.id):[]};
 const whc={};
 const wmsgs=async ch=>{const l=(await j(`/channels/${ch}/messages?limit=50`)).t;const out=[];if(!Array.isArray(l))return out;
  for(const m of l){if(!m.webhook_id)continue;
   if(!whc[m.webhook_id]){const w=(await j('/webhooks/'+m.webhook_id)).t;whc[m.webhook_id]=w&&w.token?w.token:null;console.log(' webhook',m.webhook_id,'token',whc[m.webhook_id]?'si':'no',w&&w.code?w.code:'')}
   const tok=whc[m.webhook_id];let full=m;
   if(tok){const g=await j(`/webhooks/${m.webhook_id}/${tok}/messages/${m.id}`);if(g.s===200)full=g.t;else console.log(' get',g.s)}
   out.push({id:m.id,wid:m.webhook_id,tok,m:full})}
  return out};
 const show=(nm,ws)=>{console.log(nm,'webhook msgs',ws.length);ws.forEach(w=>console.log(' ',w.id,'content:',sh(w.m.content),'| embeds:',(w.m.embeds||[]).map(e=>sh(e.title)+' / '+sh(e.description)).join(' ## ')))};
 const wel=await wmsgs(WEL);show('bienvenida',wel);
 const teom={};
 for(const c of teo){teom[c.id]=await wmsgs(c.id);show(c.name,teom[c.id])}
 if(MODE==='aplicar'){
  for(const c of teo){
   const k=Object.keys(BIB).find(x=>c.name.endsWith('teoria-'+x));if(!k)continue;
   for(const w of teom[c.id]){
    if(!w.tok){console.log(c.name,'sin token');continue}
    const fix=t=>t&&t.replace(/<#(\d+)>/g,(a,id)=>ids.has(id)?a:`<#${BIB[k]}>`);
    const body={allowed_mentions:{parse:[]}};let ch=false;
    if(w.m.content&&fix(w.m.content)!==w.m.content){body.content=fix(w.m.content);ch=true}
    if(w.m.embeds&&w.m.embeds.length){body.embeds=w.m.embeds.map(e=>{const o={...e};if(o.description&&fix(o.description)!==o.description){o.description=fix(o.description);ch=true}return o})}
    if(!ch){console.log(c.name,'sin cambios (no hay mencion rota <#id>)');continue}
    const r=await j(`/webhooks/${w.wid}/${w.tok}/messages/${w.id}`,{method:'PATCH',body:JSON.stringify(body)});console.log(c.name,'PATCH',r.s);
   }
  }
  if(wel.length===1&&wel[0].tok){const w=wel[0];const r=await j(`/webhooks/${w.wid}/${w.tok}/messages/${w.id}`,{method:'PATCH',body:JSON.stringify({content:'',embeds:[emb],allowed_mentions:{parse:[]}})});console.log('bienvenida PATCH',r.s)}
  else console.log('bienvenida: no edito (mensajes',wel.length,')');
 }
 const keyOf=n=>Object.keys(BIB).find(x=>n.endsWith('-'+x));
 const duda=chs.filter(c=>c.type===0&&/dudas-/.test(c.name)&&keyOf(c.name));
 const foro=chs.filter(c=>c.type===15&&/ejercicios-/.test(c.name)&&keyOf(c.name));
 console.log('dudas',duda.length,'foros',foro.length);
 for(const c of duda.concat(foro))console.log(' ',c.name,c.id,'type',c.type,'topic:',sh(c.topic));
 if(MODE==='dudas'){
  for(const d of duda){
   const k=keyOf(d.name);const f=foro.find(x=>keyOf(x.name)===k);
   if(!f){console.log('sin foro para',d.name);continue}
   const t='Dudas rápidas de 1 o 2 líneas. Para dudas con ejercicio o foto, usa el foro '+f.name.split('・').pop()+'.';
   let r=await j('/channels/'+d.id,{method:'PATCH',body:JSON.stringify({topic:t})});console.log(d.name,'topic',r.s);
   const ms=await botMsgs(d.id);
   const marker='dudas rápidas de 1 o 2 líneas';
   let pm=ms.find(m=>(m.content||'').includes(marker));
   if(!pm){
    const p=await j('/channels/'+d.id+'/messages',{method:'POST',body:JSON.stringify({content:'Este canal es para dudas rápidas de 1 o 2 líneas. Para dudas con ejercicio o foto, usa el foro <#'+f.id+'>.',allowed_mentions:{parse:[]}})});
    console.log(' mensaje',p.s);pm=p.t;
   }
   if(pm&&pm.id){const pr=await j('/channels/'+d.id+'/pins/'+pm.id,{method:'PUT'});console.log(' pin',pr.s)}
  }
  for(const f of foro){
   const k=keyOf(f.name);const d=duda.find(x=>keyOf(x.name)===k);
   const pre='Dudas con ejercicio o foto, y práctica. Para dudas rápidas de 1 o 2 líneas, usa '+(d?d.name.split('・').pop():'dudas')+'.';
   const old=f.topic||'';
   if(old.startsWith(pre)){console.log(f.name,'ya tiene el texto');continue}
   const nt=(pre+(old?'\n\n'+old:'')).slice(0,1024);
   const r=await j('/channels/'+f.id,{method:'PATCH',body:JSON.stringify({topic:nt})});console.log(f.name,'guidelines',r.s,r.s!==200?JSON.stringify(r.t).slice(0,200):'');
  }
 }

 if(MODE==='nuevo'){
  const gen=chs.find(c=>/general$/.test(c.name)&&c.type===0);
  let nc=chs.find(c=>/pedidos-de-material/.test(c.name));
  if(!nc){const r=await j(`/guilds/${G}/channels`,{method:'POST',body:JSON.stringify({name:'🙋・pedidos-de-material',type:0,parent_id:gen.parent_id,topic:'Pide lo que necesites y comparte lo que tengas.'})});console.log('crear canal',r.s,r.s!==201?JSON.stringify(r.t).slice(0,200):'');nc=r.t}
  else console.log('canal ya existe',nc.id);
  if(nc&&nc.id){
   const ms=await botMsgs(nc.id);const marker='Pide lo que necesites';
   let pm=ms.find(m=>(m.content||'').includes(marker));
   if(!pm){const p=await j(`/channels/${nc.id}/messages`,{method:'POST',body:JSON.stringify({content:'**Pide lo que necesites, comparte lo que tengas**\n\nAquí puedes pedir material, pruebas, libros o apuntes. Di qué materia o prueba buscas (ayuda a que te encuentren, pero no hace falta ser exacto). Si alguien lo tiene, que lo comparta. Comparte solo lo que se pueda compartir. Cuando te sirva, marca ✅.',allowed_mentions:{parse:[]}})});console.log('mensaje',p.s);pm=p.t}
   if(pm&&pm.id){const pr=await j(`/channels/${nc.id}/pins/${pm.id}`,{method:'PUT'});console.log('pin',pr.s,'canal',nc.id,'parent',nc.parent_id)}
  }
 }

 if(MODE==='deshacer'){
  for(const d of duda){
   const ms=await botMsgs(d.id);
   for(const m of ms.filter(m=>(m.content||'').includes('dudas rápidas de 1 o 2 líneas'))){const r=await fetch(`${API}/channels/${d.id}/messages/${m.id}`,{method:'DELETE',headers:H});console.log(d.name,'borrar puntero',r.status)}
   const r=await j('/channels/'+d.id,{method:'PATCH',body:JSON.stringify({topic:''})});console.log(d.name,'topic vacio',r.s);
  }
  for(const f of foro){
   const k=keyOf(f.name);const d=duda.find(x=>keyOf(x.name)===k);
   const pre='Dudas con ejercicio o foto, y práctica. Para dudas rápidas de 1 o 2 líneas, usa '+(d?d.name.split('・').pop():'dudas')+'.';
   const old=f.topic||'';
   if(!old.startsWith(pre)){console.log(f.name,'sin prefijo, no toco');continue}
   const nt=old.slice(pre.length).replace(/^\n\n/,'');
   const r=await j('/channels/'+f.id,{method:'PATCH',body:JSON.stringify({topic:nt})});console.log(f.name,'restaurado',r.s,'largo',nt.length);
  }
 }
})();
