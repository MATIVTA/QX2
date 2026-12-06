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
 const quien=async(nm,ch)=>{const l=(await j(`/channels/${ch}/messages?limit=20`)).t;if(!Array.isArray(l)){console.log(nm,'error',JSON.stringify(l).slice(0,100));return}console.log(nm,'msgs',l.length,'me',me.id,'|',l.map(m=>m.id+':'+(m.author.bot?m.author.username+'#'+m.author.id:'humano')+(m.webhook_id?'(wh)':'')+(m.pinned?'(pin)':'')+':'+sh(m.content).slice(0,60)+'|emb'+m.embeds.length).join(' ; '))};
 await quien('bienvenida',WEL);
 for(const c of teo)await quien(c.name,c.id);
 const wm=await botMsgs(WEL);
 console.log('bienvenida bot msgs:',wm.length);
 wm.forEach(m=>console.log(' ',m.id,'content:',sh(m.content),'| embeds:',m.embeds.map(e=>sh(e.title)+' / '+sh(e.description)).join(' ## ')));
 for(const c of teo){
  const k=Object.keys(BIB).find(x=>c.name.endsWith('teoria-'+x));
  const ms=await botMsgs(c.id);
  console.log('teoria',c.name,c.id,'key',k,'bot msgs',ms.length);
  for(const m of ms){
   console.log(' ',m.id,'content:',sh(m.content),'| embeds:',m.embeds.map(e=>sh(e.title)+' / '+sh(e.description)).join(' ## '));
   if(MODE!=='aplicar'||!k)continue;
   const fix=s=>s&&s.replace(/<#(\d+)>/g,(a,id)=>ids.has(id)?a:`<#${BIB[k]}>`);
   const body={allowed_mentions:{parse:[]}};
   let ch=false;
   if(m.content&&fix(m.content)!==m.content){body.content=fix(m.content);ch=true}
   if(m.embeds&&m.embeds.length){const es=m.embeds.map(e=>{const o={...e};if(o.description&&fix(o.description)!==o.description){o.description=fix(o.description);ch=true}return o});body.embeds=es}
   if(!ch){console.log('  sin cambios');continue}
   const r=await j(`/channels/${c.id}/messages/${m.id}`,{method:'PATCH',body:JSON.stringify(body)});
   console.log('  PATCH',r.s);
  }
 }
 if(MODE==="aplicar"){
  if(wm.length!==1){console.log('bienvenida: se esperaba 1 mensaje del bot, hay',wm.length,'; no edito');process.exit(1)}
  const r=await j(`/channels/${WEL}/messages/${wm[0].id}`,{method:'PATCH',body:JSON.stringify({content:'',embeds:[emb],allowed_mentions:{parse:[]}})});
  console.log('bienvenida PATCH',r.s);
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
})();
