// Enlaza la tabla de transformacion especifica en las bibliotecas (edita embeds del bot en su lugar).
const H={Authorization:`Bot ${process.env.DISCORD_TOKEN}`,'Content-Type':'application/json'};
const API='https://discord.com/api/v10';
const GEN='https://demre.cl/paes/factores-seleccion/tabla-transformacion-puntajes';
const P={'1579164878415990925':'-paes-regular-p2026-m2','1579164922913234964':'-paes-regular-p2026-ciencias','1579164970141090014':'-paes-regular-p2026-competencia-lectora'};
(async()=>{
 for(const [ch,suf] of Object.entries(P)){
  const r=await fetch(`${API}/channels/${ch}/messages?limit=20`,{headers:H});const ms=await r.json();
  const m=ms.find(x=>x.embeds&&x.embeds.length&&x.author.bot&&!x.webhook_id)||ms.find(x=>x.embeds&&x.embeds.length);
  if(!m){console.log(ch,'sin mensaje');continue;}
  const s=JSON.stringify(m.embeds);
  const re=new RegExp(GEN.replace(/[.\/-]/g,'\\$&')+'(?![-a-z0-9])','g');
  const n=(s.match(re)||[]).length;
  const embeds=JSON.parse(s.replace(re,GEN+suf));
  const p=await fetch(`${API}/channels/${ch}/messages/${m.id}`,{method:'PATCH',headers:H,body:JSON.stringify({embeds})});
  console.log(ch,m.id,'reemplazos',n,'PATCH',p.status);
 }
})();
