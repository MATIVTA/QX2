// Actualiza el texto de #bienvenida (webhook) para el ranking abierto.
const H={Authorization:`Bot ${process.env.DISCORD_TOKEN}`,'Content-Type':'application/json'};
const API='https://discord.com/api/v10';
const G='1520940076614553650',CH='1520968403853250600',MID='1521007255540076659';
(async()=>{
 const m=await (await fetch(`${API}/channels/${CH}/messages/${MID}`,{headers:H})).json();
 const wl=await (await fetch(`${API}/guilds/${G}/webhooks`,{headers:H})).json();
 const wh=wl.find(w=>w.id===m.webhook_id);
 console.log('webhook',!!wh,'token',!!(wh&&wh.token));
 const e=m.embeds[0];
 let d=e.description;
 const a=d.replace(/tus pruebas y, si quieres aparecer en el ranking del desaf\u00edo, el rol Ranking\./,'las pruebas que vas a rendir.')
  .replace(/y mira c\u00f3mo te fue contra la comunidad\./,'y mira c\u00f3mo te fue contra la comunidad. Cada acierto suma puntos en <#1578990584977301615>.');
 console.log('cambio',a!==d);
 e.description=a;
 const r=await fetch(`${API}/webhooks/${wh.id}/${wh.token}/messages/${MID}`,{method:'PATCH',headers:H,body:JSON.stringify({embeds:[e]})});
 console.log('PATCH',r.status);
})();
