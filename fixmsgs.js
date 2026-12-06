// Actualiza el texto de #bienvenida (webhook) para el ranking abierto.
const H={Authorization:`Bot ${process.env.DISCORD_TOKEN}`,'Content-Type':'application/json'};
const API='https://discord.com/api/v10';
const G='1520940076614553650',CH='1520968403853250600',MID='1521007255540076659';
const BIB={m1:'1579164808173854790',m2:'1579164878415990925',ciencias:'1579164922913234964',lenguaje:'1579164970141090014',historia:'1579165014156247070'};
const descr='Aqu\u00ed preparas la PAES con material ordenado y una comunidad que se ayuda. Empieza as\u00ed:\n\n'+
'**1.** Lee el reglamento en <#1520940535295250433>.\n'+
'**2.** Elige tus roles en <id:customize> (arriba de la lista de canales): las pruebas que vas a rendir.\n'+
`**3.** Entra a la biblioteca de tu materia (<#${BIB.m1}>, <#${BIB.m2}>, <#${BIB.ciencias}>, <#${BIB.lenguaje}> o <#${BIB.historia}>): material oficial DEMRE y carpetas de preus, solo lectura.\n`+
'**4.** Haz el desaf\u00edo del d\u00eda en <#1531136613885673533> y mira c\u00f3mo te fue contra la comunidad. Cada acierto suma puntos en <#1578990584977301615>.\n\n'+
'Dudas o ideas: <#1520940545868828735>.';
(async()=>{
 const m=await (await fetch(`${API}/channels/${CH}/messages/${MID}`,{headers:H})).json();
 console.log('msg webhook_id',!!m.webhook_id,'embeds',(m.embeds||[]).length);
 const wl=await (await fetch(`${API}/guilds/${G}/webhooks`,{headers:H})).json();
 const wh=wl.find(w=>w.id===m.webhook_id);
 console.log('webhook',!!wh,'token',!!(wh&&wh.token));
 if(!wh||!wh.token)throw new Error('sin token');
 const emb={author:{name:'PAES X'},title:'Bienvenido a PAES X',description:descr,color:0xB3283A,footer:{text:'PAES X \u2022 Tu esfuerzo de hoy es tu cupo de ma\u00f1ana.'}};
 const r=await fetch(`${API}/webhooks/${wh.id}/${wh.token}/messages/${MID}`,{method:'PATCH',headers:H,body:JSON.stringify({embeds:[emb]})});
 console.log('PATCH',r.status);
})();
