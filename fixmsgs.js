// Estilo de embeds: bibliotecas (verde) y bienvenida (terracota). Edita en su lugar, no borra nada.
const H={Authorization:`Bot ${process.env.DISCORD_TOKEN}`,'Content-Type':'application/json'};
const API='https://discord.com/api/v10';
const G='1520940076614553650',CH='1520968403853250600',MID='1521007255540076659';
const FOOT='PAES X \u2022 Tu esfuerzo de hoy es tu cupo de ma\u00f1ana.';
const BIB={m1:['1579164808173854790','Matem\u00e1tica M1'],m2:['1579164878415990925','Matem\u00e1tica M2'],ciencias:['1579164922913234964','Ciencias'],lenguaje:['1579164970141090014','Lenguaje'],historia:['1579165014156247070','Historia y Ciencias Sociales']};
const BI={m1:'1579164808173854790',m2:'1579164878415990925',ciencias:'1579164922913234964',lenguaje:'1579164970141090014',historia:'1579165014156247070'};
const descr='Aqu\u00ed preparas la PAES con material ordenado y una comunidad que se ayuda. Empieza as\u00ed:\n\n'+
'**1.** Lee el reglamento en <#1520940535295250433>.\n'+
'**2.** Elige tus roles en <id:customize> (arriba de la lista de canales): las pruebas que vas a rendir.\n'+
`**3.** Entra a la biblioteca de tu materia (<#${BI.m1}>, <#${BI.m2}>, <#${BI.ciencias}>, <#${BI.lenguaje}> o <#${BI.historia}>): material oficial DEMRE y carpetas de preus, solo lectura.\n`+
'**4.** Haz el desaf\u00edo del d\u00eda en <#1531136613885673533> y mira c\u00f3mo te fue contra la comunidad. Cada acierto suma puntos en <#1578990584977301615>.\n\n'+
'Dudas o ideas: <#1520940545868828735>.';
(async()=>{
 for(const [k,[ch,nom]] of Object.entries(BIB)){
  const ms=await (await fetch(`${API}/channels/${ch}/messages?limit=20`,{headers:H})).json();
  const m=ms.find(x=>x.embeds&&x.embeds.length&&x.author&&x.author.bot&&!x.webhook_id);
  if(!m){console.log(k,'sin embed del bot');continue;}
  const e=m.embeds[0];
  console.log(k,'campos',(e.fields||[]).map(f=>f.name.length+':'+f.name.replace(/[^\p{L}\p{N} ]/gu,'').trim().slice(0,22)).join(' | '),'desc',(e.description||'').length,'author',JSON.stringify((e.author||{}).name),'title',JSON.stringify(e.title),'color',e.color);
  e.color=0x2E8B57;
  e.title=({m1:'\ud83d\udcd0',m2:'\ud83d\udcc8',ciencias:'\ud83e\uddea',lenguaje:'\ud83d\udcd6',historia:'\ud83c\udfdb\ufe0f'})[k]+' Biblioteca de '+nom;
  if(e.author) delete e.author;
  e.footer={text:FOOT};
  const r=await fetch(`${API}/channels/${ch}/messages/${m.id}`,{method:'PATCH',headers:H,body:JSON.stringify({embeds:[e]})});
  console.log(k,'PATCH',r.status);
 }
 const m=await (await fetch(`${API}/channels/${CH}/messages/${MID}`,{headers:H})).json();
 const wl=await (await fetch(`${API}/guilds/${G}/webhooks`,{headers:H})).json();
 const wh=wl.find(w=>w.id===m.webhook_id);
 if(!wh||!wh.token)throw new Error('sin token');
 const emb={title:'\ud83d\udc4b Bienvenido a PAES X',description:descr,color:0xC2593F,footer:{text:FOOT}};
 const r=await fetch(`${API}/webhooks/${wh.id}/${wh.token}/messages/${MID}`,{method:'PATCH',headers:H,body:JSON.stringify({embeds:[emb]})});
 console.log('bienvenida PATCH',r.status);
})();
