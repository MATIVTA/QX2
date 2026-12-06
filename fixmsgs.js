// Respaldo de teoria-X, cobertura en biblioteca y busqueda de menciones. Solo lectura + subir respaldo a #ranking-datos.
const H={Authorization:`Bot ${process.env.DISCORD_TOKEN}`};
const API='https://discord.com/api/v10';
const G='1520940076614553650',RD='1579093155679051976';
const T={m1:'1520940559806627981',m2:'1520940573291188275',ciencias:'1520940585714716673',lenguaje:'1520940603742097448',historia:'1520940616694108372'};
const B={m1:'1579164808173854790',m2:'1579164878415990925',ciencias:'1579164922913234964',lenguaje:'1579164970141090014',historia:'1579165014156247070'};
const get=async u=>{const r=await fetch(API+u,{headers:H});if(!r.ok)return {err:r.status};return r.json();};
const txt=m=>{let s=(m.content||'');for(const e of (m.embeds||[]))s+='\n[EMBED] '+JSON.stringify(e);for(const a of (m.attachments||[]))s+='\n[ADJUNTO] '+a.url;return s;};
const urls=s=>[...new Set((s.match(/https?:\/\/[^\s)"\\<>\]]+/g)||[]).map(u=>u.replace(/[.,;]+$/,'')))];
(async()=>{
 let backup='RESPALDO teoria-X '+new Date().toISOString()+'\n';const miss={};
 for(const k of Object.keys(T)){
  const ms=await get(`/channels/${T[k]}/messages?limit=100`);
  if(ms.err){console.log(k,'err',ms.err);continue;}
  backup+=`\n===== teoria-${k} (${T[k]}) mensajes: ${ms.length} =====\n`;
  let all='';
  for(const m of ms.reverse()){const t=txt(m);all+=t;backup+=`\n--- msg ${m.id} autor webhook:${!!m.webhook_id} pinned:${m.pinned}\n${t}\n`;}
  const bm=await get(`/channels/${B[k]}/messages?limit=100`);
  const ball=bm.err?'':bm.map(txt).join('\n');
  const u=urls(all);miss[k]=u.filter(x=>!ball.includes(x));
  console.log(k,'msgs',ms.length,'chars',all.length,'urls',u.length,'faltan_en_biblioteca',miss[k].length);
 }
 console.log('FALTAN',JSON.stringify(miss));
 // menciones
 const chs=await get(`/guilds/${G}/channels`);
 const ids=Object.values(T);
 for(const c of chs.filter(c=>[0,5,15].includes(c.type)&&!ids.includes(c.id)&&c.id!=='1521319129313841214')){
  const ms=await get(`/channels/${c.id}/messages?limit=100`);if(ms.err)continue;
  for(const m of ms){const t=txt(m);if(ids.some(i=>t.includes(i))||/teor[ií]a-/i.test(t))console.log('MENCION en',c.name,m.id);}
 }
 const nm=chs.filter(c=>ids.includes(c.id)).map(c=>c.name+' parent:'+c.parent_id);console.log('teoria canales',nm.join(' | '));
 const fd=new FormData();fd.append('payload_json',JSON.stringify({content:'Respaldo privado del contenido de los 5 canales teoria-X (antes de eliminarlos).'}));
 fd.append('files[0]',new Blob([backup],{type:'text/plain'}),'respaldo-teoria-X.txt');
 const r=await fetch(`${API}/channels/${RD}/messages`,{method:'POST',headers:H,body:fd});const j=await r.json();console.log('UPLOAD',r.status,j.id,(j.attachments||[]).length,backup.length);
})();
