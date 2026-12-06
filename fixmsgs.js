// Mueve el canal pedidos-de-material justo debajo de general (solo orden).
const H={Authorization:`Bot ${process.env.DISCORD_TOKEN}`,'Content-Type':'application/json'};
const API='https://discord.com/api/v10';
const G='1520940076614553650',CAT='1520940543977193472',PED='1579248731948060814',GEN='1520940545868828735';
async function list(){const r=await fetch(`${API}/guilds/${G}/channels`,{headers:H});const c=await r.json();return c.filter(x=>x.parent_id===CAT).sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id));}
const show=a=>a.map(x=>x.position+' '+x.name).join('\n');
(async()=>{
 let a=await list();console.log('ANTES\n'+show(a));
 const slots=a.map(x=>x.position).sort((p,q)=>p-q);
 const rest=a.filter(x=>x.id!==PED);const gi=rest.findIndex(x=>x.id===GEN);
 const ped=a.find(x=>x.id===PED);
 const order=[...rest.slice(0,gi+1),ped,...rest.slice(gi+1)];
 const body=order.map((x,i)=>({id:x.id,position:slots[i]}));
 const r=await fetch(`${API}/guilds/${G}/channels`,{method:'PATCH',headers:H,body:JSON.stringify(body)});
 console.log('PATCH',r.status);
 a=await list();console.log('DESPUES\n'+show(a));
})();
