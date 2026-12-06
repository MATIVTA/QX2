// Elimina SOLO los 5 canales teoria-X (autorizado por Matias; respaldo ya guardado).
const H={Authorization:`Bot ${process.env.DISCORD_TOKEN}`};
const API='https://discord.com/api/v10';
const G='1520940076614553650';
const T={m1:'1520940559806627981',m2:'1520940573291188275',ciencias:'1520940585714716673',lenguaje:'1520940603742097448',historia:'1520940616694108372'};
(async()=>{
 for(const [k,id] of Object.entries(T)){
  const g=await fetch(`${API}/channels/${id}`,{headers:H});const c=await g.json();
  if(!/teoria-/.test(c.name||'')){console.log(k,'nombre inesperado, no se borra',c.name);continue;}
  const d=await fetch(`${API}/channels/${id}`,{method:'DELETE',headers:H});console.log(k,c.name,'DELETE',d.status);
 }
 const r=await fetch(`${API}/guilds/${G}/channels`,{headers:H});const cs=await r.json();
 console.log('quedan teoria:',cs.filter(c=>/teoria/.test(c.name)).length,'canales total',cs.length);
})();
