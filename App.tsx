import React, { useState, useEffect, useRef } from 'react'

// ─── SUPABASE ─────────────────────────────────────────────────────────────────
const SUPA_URL = "https://jxgxiwvixdibyzmilqio.supabase.co";
const SUPA_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp4Z3hpd3ZpeGRpYnl6bWlscWlvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgxOTkyNDUsImV4cCI6MjA5Mzc3NTI0NX0.kB95RvYigZR0xJSJmMje7ZuDvcAxBV04zhy2p3lqwyk";

const H = {
  "apikey": SUPA_KEY,
  "Authorization": `Bearer ${SUPA_KEY}`,
  "Content-Type": "application/json",
  "Prefer": "return=representation",
};

const db = {
  async get(table: string, order = "created_at", asc = true) {
    try {
      const r = await fetch(`${SUPA_URL}/rest/v1/${table}?order=${order}.${asc?"asc":"desc"}`, { headers: H });
      return r.ok ? r.json() : [];
    } catch { return []; }
  },
  async insert(table: string, row: any) {
    try {
      const r = await fetch(`${SUPA_URL}/rest/v1/${table}`, { method:"POST", headers:H, body:JSON.stringify(row) });
      if (!r.ok) { console.error(await r.text()); return null; }
      const d = await r.json(); return Array.isArray(d) ? d[0] : d;
    } catch(e) { console.error(e); return null; }
  },
  async update(table: string, id: string, patch: any) {
    try {
      const r = await fetch(`${SUPA_URL}/rest/v1/${table}?id=eq.${id}`, { method:"PATCH", headers:H, body:JSON.stringify(patch) });
      if (!r.ok) { console.error(await r.text()); return null; }
      const d = await r.json(); return Array.isArray(d) ? d[0] : d;
    } catch(e) { console.error(e); return null; }
  },
  async delete(table: string, id: string) {
    try { await fetch(`${SUPA_URL}/rest/v1/${table}?id=eq.${id}`, { method:"DELETE", headers:H }); } catch {}
  },
};

// ─── PALETTE ──────────────────────────────────────────────────────────────────
const C: any = {
  white:"#FFFFFF", bg:"#F2F6F5",
  emerald:"#1DBD8E", teal:"#0FA69D", tealDark:"#028183",
  navy:"#004C94", blue:"#006ECF", skyBlue:"#3C93FA",
  coral:"#F24F4F", gold:"#EEB72B", purple:"#9151B8",
  green:"#73CC80", peach:"#FF8F5C",
  textDark:"#1A2B3C", textMid:"#52647A", textLight:"#8fa5bb",
  border:"#E2EAF0", borderMid:"#C8D8E8",
};

// ─── UTILS ────────────────────────────────────────────────────────────────────
let _id = Date.now();
const uid = () => String(++_id);
const shuffle = (arr: any[]) => { const a=[...arr]; for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
const winRate = (p: any) => p.played===0?0:Math.round((p.wins/p.played)*100);
const totalPts = (p: any) => p.americana_pts||0;
const sortPlayers = (pl: any[]) => [...pl].sort((a,b)=>totalPts(b)-totalPts(a)||b.wins-a.wins||winRate(b)-winRate(a));
const fmtTime = (s: number) => `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
const weekKey = () => { const dt=new Date(); const day=dt.getDay(); const diff=dt.getDate()-day+(day===0?-6:1); const mon=new Date(dt); mon.setDate(diff); return mon.toISOString().slice(0,10); };

const buildFixedPairs = (ids: string[], type: string, manualMap: any) => {
  if (type==="manual_fixed") {
    const assigned=new Set<string>(); const pairs: any[]=[];
    ids.forEach(id=>{ if(assigned.has(id))return; const pid=manualMap[id]; if(pid&&ids.includes(pid)&&!assigned.has(pid)){pairs.push({p1:id,p2:pid});assigned.add(id);assigned.add(pid);} });
    return pairs;
  }
  const sh=shuffle([...ids]); const pairs: any[]=[];
  for(let i=0;i+1<sh.length;i+=2)pairs.push({p1:sh[i],p2:sh[i+1]});
  return pairs;
};

const rotatePairs = (pairs: any[], roundNum: number) => {
  if(pairs.length<=1)return pairs;
  const offset=(roundNum-1)%pairs.length;
  return [...pairs.slice(offset),...pairs.slice(0,offset)];
};

const buildCourts = (participantIds: string[], amType: string, fixedPairs: any[], roundNum: number) => {
  const n=participantIds.length; const courtCount=Math.floor(n/4);
  const active=participantIds.slice(0,courtCount*4); const waiting=participantIds.slice(courtCount*4);
  const courts: any[]=[];
  if(amType==="random_all"){
    const sh=shuffle(active);
    for(let i=0;i<courtCount;i++){const g=sh.slice(i*4,i*4+4);courts.push({team1_ids:[g[0],g[1]],team2_ids:[g[2],g[3]],pts1:0,pts2:0,sets1:0,sets2:0,winner:null,status:"pending"});}
  } else {
    const pairs=fixedPairs.filter(p=>active.includes(p.p1)&&active.includes(p.p2));
    const rPairs=roundNum===1?pairs:rotatePairs(pairs,roundNum);
    for(let i=0;i+1<rPairs.length;i+=2)courts.push({team1_ids:[rPairs[i].p1,rPairs[i].p2],team2_ids:[rPairs[i+1].p1,rPairs[i+1].p2],pts1:0,pts2:0,sets1:0,sets2:0,winner:null,status:"pending"});
  }
  return {courts,waiting};
};

const AMERICANA_TYPES = [
  {id:"random_all",   icon:"🌀", label:"Parejas Aleatorias Totales",  desc:"Cambias de pareja en cada ronda.",         color:C.teal},
  {id:"random_fixed", icon:"🎲", label:"Parejas Fijas Aleatorias",    desc:"El algoritmo asigna tu pareja al inicio.", color:C.blue},
  {id:"manual_fixed", icon:"👫", label:"Parejas Fijas Manuales",      desc:"Tú eliges tu pareja para toda la reta.",   color:C.purple},
];
const FORMATS = [
  {id:"americana", icon:"🌀", label:"Americana",       desc:"Rondas 12-15 min · Puntos acumulados · Rotación", color:C.teal},
  {id:"express",   icon:"🎾", label:"Set Exprés",      desc:"1 set a 6 games · Golden Point · Tie-break a 7",  color:C.blue},
  {id:"official",  icon:"🏆", label:"Partido Oficial", desc:"Mejor de 3 sets · Reglamento FIP",                color:C.gold},
];

// ─── ROOT APP ─────────────────────────────────────────────────────────────────
export default function PadelApp() {
  const [players,  setPlayers]  = useState<any[]>([]);
  const [retas,    setRetas]    = useState<any[]>([]);
  const [rounds,   setRounds]   = useState<any[]>([]);
  const [courts,   setCourts]   = useState<any[]>([]);
  const [view,     setView]     = useState("ranking");
  const [activeId, setActiveId] = useState<string|null>(null);
  const [loading,  setLoading]  = useState(true);
  const [toast,    setToast]    = useState<any>(null);

  const showToast = (msg: string, err=false) => { setToast({msg,err}); setTimeout(()=>setToast(null),2800); };

  useEffect(()=>{
    async function load(){
      setLoading(true);
      try {
        const [pl,re,ro,co] = await Promise.all([
          db.get("players","americana_pts",false),
          db.get("retas","created_at",false),
          db.get("rounds","round_num",true),
          db.get("courts","created_at",true),
        ]);
        setPlayers(pl||[]); setRetas(re||[]); setRounds(ro||[]); setCourts(co||[]);
      } catch { showToast("Error conectando",true); }
      setLoading(false);
    }
    load();
  },[]);

  // ── Players ──
  const addPlayer = async (name: string) => {
    if(players.length>=100){showToast("Máximo 100",true);return;}
    if(players.find(p=>p.name.toLowerCase()===name.toLowerCase())){showToast("Ya existe",true);return;}
    const p = await db.insert("players",{name,wins:0,losses:0,played:0,draws:0,americana_pts:0});
    if(p){setPlayers(prev=>sortPlayers([...prev,p]));showToast(`✓ ${name} agregada`);}
    else showToast("Error al agregar",true);
  };

  const deletePlayer = async (id: string) => {
    await db.delete("players",id);
    setPlayers(prev=>prev.filter(p=>p.id!==id));
    showToast("Jugadora eliminada");
  };

  const updatePlayerStats = async (id: string, patch: any) => {
    const u = await db.update("players",id,patch);
    if(u) setPlayers(prev=>sortPlayers(prev.map(p=>p.id===id?{...p,...patch}:p)));
  };

  // ── Retas ──
  const createReta = async (retaData: any) => {
    const r = await db.insert("retas",{
      name:retaData.name, format:retaData.format,
      americana_type:retaData.amType||null,
      round_duration_min:retaData.roundDur||null,
      num_rounds:retaData.numRounds||null,
      status:"active", week_key:weekKey(),
      participant_ids:retaData.participantIds,
      fixed_pairs:retaData.fixedPairs||[],
    });
    if(!r){showToast("Error creando reta",true);return;}

    if(retaData.format==="americana"){
      const {courts:cd,waiting}=buildCourts(retaData.participantIds,retaData.amType,retaData.fixedPairs||[],1);
      const round=await db.insert("rounds",{reta_id:r.id,round_num:1,status:"pending",waiting_ids:waiting});
      if(round){
        const cs=await Promise.all(cd.map((c:any)=>db.insert("courts",{...c,reta_id:r.id,round_id:round.id})));
        setRounds(prev=>[...prev,round]);
        setCourts(prev=>[...prev,...cs.filter(Boolean)]);
      }
    }
    setRetas(prev=>[r,...prev]);
    setActiveId(r.id);
    setView("active");
    showToast(`🎾 ${r.name} creada`);
  };

  // ── Rounds ──
  const startRound = async (roundId: string) => {
    const u=await db.update("rounds",roundId,{status:"active",started_at:new Date().toISOString()});
    if(u) setRounds(prev=>prev.map(r=>r.id===roundId?{...r,...u}:r));
  };

  const addNextRound = async (retaId: string) => {
    const reta=retas.find(r=>r.id===retaId); if(!reta)return;
    const retaRounds=rounds.filter(r=>r.reta_id===retaId);
    const nextNum=retaRounds.length+1;
    if(nextNum>reta.num_rounds){showToast("Ya se jugaron todas las rondas",true);return;}
    const {courts:cd,waiting}=buildCourts(reta.participant_ids,reta.americana_type,reta.fixed_pairs||[],nextNum);
    const round=await db.insert("rounds",{reta_id:retaId,round_num:nextNum,status:"pending",waiting_ids:waiting});
    if(!round){showToast("Error creando ronda",true);return;}
    const cs=await Promise.all(cd.map((c:any)=>db.insert("courts",{...c,reta_id:retaId,round_id:round.id})));
    setRounds(prev=>[...prev,round]);
    setCourts(prev=>[...prev,...cs.filter(Boolean)]);
    showToast(`🎾 Ronda ${nextNum} generada`);
  };

  // ── Courts ──
  const recordResult = async (courtId: string, roundId: string|null, retaId: string, winner: string, pts1: string, pts2: string, team1Ids: string[], team2Ids: string[]) => {
    const patch={winner,status:"done",pts1:parseInt(pts1)||0,pts2:parseInt(pts2)||0};
    await db.update("courts",courtId,patch);
    setCourts(prev=>prev.map(c=>c.id===courtId?{...c,...patch}:c));

    const winIds=winner==="team1"?team1Ids:team2Ids;
    const loseIds=winner==="team1"?team2Ids:team1Ids;
    const wPts=parseInt(winner==="team1"?pts1:pts2)||0;
    const lPts=parseInt(winner==="team1"?pts2:pts1)||0;

    for(const id of winIds){const p=players.find((x:any)=>x.id===id);if(p)await updatePlayerStats(id,{wins:p.wins+1,played:p.played+1,americana_pts:(p.americana_pts||0)+wPts});}
    for(const id of loseIds){const p=players.find((x:any)=>x.id===id);if(p)await updatePlayerStats(id,{losses:p.losses+1,played:p.played+1,americana_pts:(p.americana_pts||0)+lPts});}

    if(roundId){
      const allCourts=courts.map(c=>c.id===courtId?{...c,...patch}:c).filter(c=>c.round_id===roundId);
      if(allCourts.length&&allCourts.every((c:any)=>c.winner)){
        await db.update("rounds",roundId,{status:"done"});
        setRounds(prev=>prev.map(r=>r.id===roundId?{...r,status:"done"}:r));
        const reta=retas.find(r=>r.id===retaId);
        if(reta){
          const done=rounds.filter(r=>r.reta_id===retaId&&r.status==="done").length+1;
          if(done>=reta.num_rounds){await db.update("retas",retaId,{status:"done"});setRetas(prev=>prev.map(r=>r.id===retaId?{...r,status:"done"}:r));}
        }
      }
    }
    showToast("💾 Resultado guardado");
  };

  const addClassicCourts = async (retaId: string) => {
    const reta=retas.find(r=>r.id===retaId); if(!reta)return;
    const sh=shuffle(reta.participant_ids);
    const cc=Math.floor(sh.length/4);
    const cs=[];
    for(let i=0;i<cc;i++){
      const g=sh.slice(i*4,i*4+4);
      const c=await db.insert("courts",{reta_id:retaId,round_id:null,team1_ids:[g[0],g[1]],team2_ids:[g[2],g[3]],pts1:0,pts2:0,sets1:0,sets2:0,winner:null,status:"pending"});
      if(c)cs.push(c);
    }
    setCourts(prev=>[...prev,...cs]);
  };

  const activeReta=retas.find(r=>r.id===activeId);
  const sorted=sortPlayers(players);

  const NAV=[
    {id:"ranking",   ic:"🏆", lb:"Ranking"},
    {id:"nueva",     ic:"➕", lb:"Nueva Reta"},
    {id:"historial", ic:"📋", lb:"Historial"},
    {id:"jugadoras", ic:"👥", lb:"Jugadoras"},
  ];

  if(loading) return(
    <div style={{minHeight:"100vh",background:C.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16,fontFamily:"'Nunito','Segoe UI',sans-serif"}}>
      <div style={{fontSize:52}}>🎾</div>
      <div style={{fontSize:18,fontWeight:900,color:C.textDark}}>Padel Retas</div>
      <div style={{fontSize:13,color:C.textMid}}>Conectando a Supabase...</div>
      <div style={{width:40,height:40,border:`4px solid ${C.border}`,borderTop:`4px solid ${C.emerald}`,borderRadius:"50%",animation:"spin 0.9s linear infinite"}}/>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );

  return(
    <div style={{minHeight:"100vh",background:C.bg,fontFamily:"'Nunito','Segoe UI',sans-serif",color:C.textDark}}>
      <link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&display=swap" rel="stylesheet"/>

      {toast&&(
        <div style={{position:"fixed",top:16,left:"50%",transform:"translateX(-50%)",background:toast.err?C.coral:C.emerald,color:"#fff",padding:"10px 22px",borderRadius:100,fontWeight:700,fontSize:13,zIndex:1000,boxShadow:"0 4px 20px rgba(0,0,0,0.2)",whiteSpace:"nowrap",maxWidth:"90vw",textAlign:"center"}}>
          {toast.msg}
        </div>
      )}

      <div style={{background:C.white,borderBottom:`1px solid ${C.border}`,position:"sticky",top:0,zIndex:50}}>
        <div style={{maxWidth:700,margin:"0 auto",padding:"14px 16px 0"}}>
          <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:14}}>
            <div style={{background:`linear-gradient(135deg,${C.emerald},${C.teal})`,borderRadius:14,width:44,height:44,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,boxShadow:`0 4px 12px ${C.emerald}40`}}>🎾</div>
            <div>
              <div style={{fontSize:20,fontWeight:900,lineHeight:1}}>Padel Retas</div>
              <div style={{fontSize:11,color:C.textLight,fontWeight:600}}>{players.length} jugadoras · {retas.length} retas · <span style={{color:C.emerald}}>● Supabase</span></div>
            </div>
          </div>
          <div style={{display:"flex"}}>
            {NAV.map((n:any)=>{
              const active=view===n.id||(view==="active"&&n.id==="historial");
              return(
                <button key={n.id} onClick={()=>setView(n.id)} style={{flex:1,background:"transparent",border:"none",borderBottom:`3px solid ${active?C.emerald:"transparent"}`,color:active?C.emerald:C.textMid,padding:"8px 4px",fontSize:11,fontWeight:800,cursor:"pointer",display:"flex",flexDirection:"column" as any,alignItems:"center",gap:2,fontFamily:"inherit"}}>
                  <span style={{fontSize:15}}>{n.ic}</span><span>{n.lb}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div style={{maxWidth:700,margin:"0 auto",padding:"20px 16px 80px"}}>
        {view==="ranking"   && <RankingView   players={sorted} onDelete={deletePlayer}/>}
        {view==="nueva"     && <NuevaRetaView players={players} onCreate={createReta} showToast={showToast}/>}
        {view==="historial" && <HistorialView retas={retas} rounds={rounds} onOpen={(id:string)=>{setActiveId(id);setView("active");}}/>}
        {view==="jugadoras" && <JugadorasView players={players} onAdd={addPlayer} onDelete={deletePlayer}/>}
        {view==="active"&&activeReta&&(
          activeReta.format==="americana"
            ?<AmericanaView reta={activeReta} players={players} rounds={rounds.filter((r:any)=>r.reta_id===activeReta.id)} courts={courts} onBack={()=>setView("historial")} onStartRound={startRound} onNextRound={()=>addNextRound(activeReta.id)} onResult={recordResult} showToast={showToast}/>
            :<ClassicView   reta={activeReta} players={players} courts={courts.filter((c:any)=>c.reta_id===activeReta.id)} onBack={()=>setView("historial")} onResult={recordResult} showToast={showToast} onAddCourts={()=>addClassicCourts(activeReta.id)}/>
        )}
      </div>
    </div>
  );
}

// ─── RANKING ──────────────────────────────────────────────────────────────────
function RankingView({players,onDelete}:any){
  const medals=[{c:C.gold,ic:"🥇"},{c:"#94a3b8",ic:"🥈"},{c:C.peach,ic:"🥉"}];
  return(
    <div>
      <SH icon="🏆" title="Ranking General" sub="Sincronizado con Supabase"/>
      {players.length===0&&(<div style={{textAlign:"center",padding:"40px 20px",color:C.textMid}}><div style={{fontSize:48,marginBottom:12}}>👥</div><div style={{fontSize:15,fontWeight:800,color:C.textDark}}>Sin jugadoras todavía</div><div style={{fontSize:13,marginTop:6}}>Ve a Jugadoras y agrega tu equipo</div></div>)}
      {players.length>=3&&(
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:10,marginBottom:20}}>
          {[players[1],players[0],players[2]].map((p:any,i:number)=>{
            const rank=i===0?2:i===1?1:3; const m=medals[rank-1]; const hs=[76,96,58];
            return(<div key={p.id} style={{textAlign:"center"}}><div style={{fontSize:11,fontWeight:800,color:C.textLight,marginBottom:4}}>#{rank}</div><div style={{background:`linear-gradient(135deg,${m.c},${m.c}bb)`,borderRadius:14,height:hs[i],display:"flex",flexDirection:"column" as any,alignItems:"center",justifyContent:"center",boxShadow:"0 4px 16px rgba(0,0,0,0.12)"}}><div style={{fontSize:20}}>{m.ic}</div><div style={{fontSize:12,fontWeight:900,color:"#fff",marginTop:2}}>{p.name}</div><div style={{fontSize:10,color:"rgba(255,255,255,0.85)"}}>{totalPts(p)} pts</div></div></div>);
          })}
        </div>
      )}
      <div style={{display:"flex",flexDirection:"column" as any,gap:8}}>
        {players.map((p:any,i:number)=>{
          const wr=winRate(p); const bc=wr>=65?C.emerald:wr>=45?C.gold:C.coral;
          return(<div key={p.id} style={{background:C.white,border:`1px solid ${C.border}`,borderRadius:14,padding:"12px 16px",display:"flex",alignItems:"center",gap:12,boxShadow:"0 2px 8px rgba(0,0,0,0.04)"}}><div style={{width:26,textAlign:"center",fontSize:12,fontWeight:800,color:i<3?C.emerald:C.textLight}}>#{i+1}</div><Av name={p.name}/><div style={{flex:1}}><div style={{fontSize:14,fontWeight:800}}>{p.name}</div><div style={{marginTop:5,height:4,background:C.bg,borderRadius:10,overflow:"hidden"}}><div style={{height:"100%",width:`${wr}%`,background:bc,borderRadius:10}}/></div><div style={{fontSize:10,color:C.textLight,marginTop:2}}>{wr}% · {p.played} partidos</div></div><div style={{display:"flex",gap:6}}><Chip val={totalPts(p)} label="PTS" color={C.teal}/><Chip val={p.wins} label="G" color={C.emerald}/><Chip val={p.losses} label="P" color={C.coral}/></div><button onClick={()=>onDelete(p.id)} style={{background:"none",border:"none",color:C.textLight,cursor:"pointer",fontSize:14,padding:4}}>✕</button></div>);
        })}
      </div>
    </div>
  );
}

// ─── NUEVA RETA ───────────────────────────────────────────────────────────────
function NuevaRetaView({players,onCreate,showToast}:any){
  const [step,setStep]=useState(1);
  const [format,setFormat]=useState<string|null>(null);
  const [name,setName]=useState(`Reta ${new Date().toLocaleDateString("es-MX",{weekday:"long",day:"numeric",month:"short"})}`);
  const [amType,setAmType]=useState("random_all");
  const [roundDur,setRoundDur]=useState(12);
  const [numRounds,setNumRounds]=useState(3);
  const [selected,setSelected]=useState<string[]>([]);
  const [search,setSearch]=useState("");
  const [manualPairs,setManualPairs]=useState<any>({});
  const [saving,setSaving]=useState(false);

  const remainder=selected.length%4;
  const courtCount=Math.floor(selected.length/4);
  const canCreate=selected.length>=8;

  const togglePlayer=(id:string)=>setSelected(prev=>{
    if(prev.includes(id))return prev.filter(x=>x!==id);
    if(prev.length>=24){showToast("Máximo 24",true);return prev;}
    return [...prev,id];
  });

  const handleCreate=async()=>{
    if(!canCreate){showToast(`Faltan ${8-selected.length} jugadoras`,true);return;}
    setSaving(true);
    const fixedPairs=(format==="americana"&&amType!=="random_all")?buildFixedPairs(selected,amType,manualPairs):[];
    await onCreate({name,format,amType,roundDur,numRounds,participantIds:[...selected],fixedPairs});
    setSaving(false);
  };

  const filtered=players.filter((p:any)=>p.name.toLowerCase().includes(search.toLowerCase()));

  return(
    <div>
      <SH icon="➕" title="Nueva Reta" sub={`Paso ${step} de ${format==="americana"&&amType==="manual_fixed"?4:3}`}/>
      {step===1&&(<div><Lbl>Formato de juego</Lbl><div style={{display:"flex",flexDirection:"column" as any,gap:10,marginBottom:20}}>{FORMATS.map((f:any)=>{const sel=format===f.id;return(<button key={f.id} onClick={()=>setFormat(f.id)} style={{background:sel?`${f.color}12`:C.white,border:`2px solid ${sel?f.color:C.border}`,borderRadius:14,padding:"14px 16px",display:"flex",alignItems:"center",gap:14,cursor:"pointer",textAlign:"left" as any}}><span style={{fontSize:28,width:36,textAlign:"center" as any}}>{f.icon}</span><div style={{flex:1}}><div style={{fontSize:15,fontWeight:800,color:sel?f.color:C.textDark}}>{f.label}</div><div style={{fontSize:12,color:C.textMid,marginTop:2}}>{f.desc}</div></div><RDot checked={sel} color={f.color}/></button>);})}</div><PBtn disabled={!format} onClick={()=>setStep(2)}>Siguiente →</PBtn></div>)}

      {step===2&&(<div><Lbl>Nombre</Lbl><input value={name} onChange={e=>setName(e.target.value)} style={iSt}/>{format==="americana"&&(<><Lbl>Tipo de Americana</Lbl><div style={{display:"flex",flexDirection:"column" as any,gap:8,marginBottom:16}}>{AMERICANA_TYPES.map((t:any)=>{const sel=amType===t.id;return(<button key={t.id} onClick={()=>setAmType(t.id)} style={{background:sel?`${t.color}10`:C.white,border:`2px solid ${sel?t.color:C.border}`,borderRadius:12,padding:"12px 14px",display:"flex",alignItems:"center",gap:12,cursor:"pointer",textAlign:"left" as any}}><span style={{fontSize:22}}>{t.icon}</span><div style={{flex:1}}><div style={{fontSize:13,fontWeight:800,color:sel?t.color:C.textDark}}>{t.label}</div><div style={{fontSize:11,color:C.textMid}}>{t.desc}</div></div><RDot checked={sel} color={t.color}/></button>);})}</div><div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}><div><Lbl style={{marginTop:0}}>Duración</Lbl><div style={{display:"flex",gap:8}}>{[12,15].map(d=><button key={d} onClick={()=>setRoundDur(d)} style={{flex:1,background:roundDur===d?`${C.teal}15`:C.white,border:`2px solid ${roundDur===d?C.teal:C.border}`,borderRadius:10,padding:"10px",fontWeight:800,fontSize:15,color:roundDur===d?C.teal:C.textMid,cursor:"pointer",fontFamily:"inherit"}}>{d} min</button>)}</div></div><div><Lbl style={{marginTop:0}}>Rondas</Lbl><div style={{display:"flex",gap:6}}>{[2,3,4,5].map(n=><button key={n} onClick={()=>setNumRounds(n)} style={{flex:1,background:numRounds===n?`${C.blue}15`:C.white,border:`2px solid ${numRounds===n?C.blue:C.border}`,borderRadius:10,padding:"10px",fontWeight:800,fontSize:15,color:numRounds===n?C.blue:C.textMid,cursor:"pointer",fontFamily:"inherit"}}>{n}</button>)}</div></div></div></>)}<div style={{display:"flex",gap:8,marginTop:16}}><SBtn onClick={()=>setStep(1)}>← Atrás</SBtn><PBtn onClick={()=>setStep(3)}>Siguiente →</PBtn></div></div>)}

      {step===3&&(<div><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}><Lbl style={{marginBottom:0,marginTop:0}}>Jugadoras · <span style={{color:remainder>0?C.gold:selected.length<8?C.coral:C.emerald}}>{selected.length}</span>/24</Lbl><input placeholder="Buscar..." value={search} onChange={e=>setSearch(e.target.value)} style={{fontSize:12,padding:"6px 12px",border:`1px solid ${C.border}`,borderRadius:100,outline:"none",fontFamily:"inherit",color:C.textDark,width:120}}/></div>{selected.length>0&&(<div style={{background:remainder>0?`${C.gold}12`:selected.length<8?`${C.coral}10`:`${C.emerald}10`,border:`1px solid ${remainder>0?C.gold:selected.length<8?C.coral:C.emerald}40`,borderRadius:10,padding:"10px 14px",marginBottom:12,fontSize:12,fontWeight:700,color:remainder>0?C.gold:selected.length<8?C.coral:C.emerald}}>{selected.length<8&&`Selecciona ${8-selected.length} más`}{selected.length>=8&&remainder>0&&`⚠️ ${remainder} en espera`}{selected.length>=8&&remainder===0&&`✓ ${courtCount} canchas · Todas entran`}</div>)}<div style={{display:"flex",gap:6,marginBottom:10,flexWrap:"wrap" as any}}><PillB label="8 aleatorias" onClick={()=>setSelected(shuffle(players.map((p:any)=>p.id)).slice(0,8))} color={C.teal}/><PillB label="12 aleatorias" onClick={()=>{if(players.length>=12)setSelected(shuffle(players.map((p:any)=>p.id)).slice(0,12));else showToast("No hay suficientes",true);}} color={C.blue}/><PillB label="Limpiar" onClick={()=>setSelected([])} color={C.coral}/></div><div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(145px,1fr))",gap:8,marginBottom:20}}>{filtered.map((p:any)=>{const sel=selected.includes(p.id);return(<button key={p.id} onClick={()=>togglePlayer(p.id)} style={{background:sel?`${C.emerald}12`:C.white,border:`2px solid ${sel?C.emerald:C.border}`,borderRadius:12,padding:"10px 12px",cursor:"pointer",textAlign:"left" as any}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}><span style={{fontSize:13,fontWeight:800,color:sel?C.emerald:C.textDark}}>{p.name}</span>{sel&&<span style={{color:C.emerald,fontWeight:900}}>✓</span>}</div><div style={{fontSize:10,color:C.textLight,marginTop:2}}>{totalPts(p)} pts</div></button>);})}</div><div style={{display:"flex",gap:8}}><SBtn onClick={()=>setStep(2)}>← Atrás</SBtn><PBtn disabled={!canCreate||saving} onClick={()=>{if(format==="americana"&&amType==="manual_fixed")setStep(4);else handleCreate();}}>{saving?"Guardando...":format==="americana"&&amType==="manual_fixed"?"Elegir Parejas →":"🎾 Crear Reta"}</PBtn></div></div>)}

      {step===4&&(<div><Lbl>Elige tu pareja</Lbl><div style={{display:"flex",flexDirection:"column" as any,gap:8,marginBottom:20}}>{selected.map(id=>{const p=players.find((x:any)=>x.id===id);const partnerId=manualPairs[id];return(<div key={id} style={{background:C.white,border:`1px solid ${partnerId?C.emerald:C.border}`,borderRadius:12,padding:"10px 14px",display:"flex",alignItems:"center",gap:10}}><Av name={p?.name||"?"}/><div style={{flex:1,fontWeight:800,fontSize:14}}>{p?.name}</div><select value={partnerId||""} onChange={e=>{const np=e.target.value;setManualPairs((prev:any)=>{const next={...prev};if(prev[id])delete next[prev[id]];if(np){next[id]=np;next[np]=id;}else delete next[id];return next;});}} style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:8,padding:"7px 10px",fontSize:12,fontFamily:"inherit",color:C.textDark,outline:"none"}}><option value="">Sin pareja</option>{selected.filter(x=>x!==id).map(x=>{const pl=players.find((p:any)=>p.id===x);return<option key={x} value={x}>{pl?.name}</option>;})}</select>{partnerId&&<span style={{color:C.emerald,fontWeight:900}}>✓</span>}</div>);})}</div><div style={{display:"flex",gap:8}}><SBtn onClick={()=>setStep(3)}>← Atrás</SBtn><PBtn disabled={saving} onClick={handleCreate}>{saving?"Guardando...":"🎾 Crear Reta"}</PBtn></div></div>)}
    </div>
  );
}

// ─── AMERICANA VIEW ───────────────────────────────────────────────────────────
function AmericanaView({reta,players,rounds,courts,onBack,onStartRound,onNextRound,onResult,showToast}:any){
  const [activeIdx,setActiveIdx]=useState(rounds.length>0?rounds.length-1:0);
  const round=rounds[activeIdx];
  const getName=(id:string)=>players.find((p:any)=>p.id===id)?.name||"?";
  const amType=AMERICANA_TYPES.find(t=>t.id===reta.americana_type);
  const doneRounds=rounds.filter((r:any)=>r.status==="done").length;
  const roundCourts=round?courts.filter((c:any)=>c.round_id===round.id):[];
  const retaRanking=reta.participant_ids.map((id:string)=>{
    const p=players.find((x:any)=>x.id===id); let pts=0;
    courts.filter((c:any)=>c.reta_id===reta.id&&c.winner).forEach((c:any)=>{if(c.team1_ids?.includes(id))pts+=c.pts1||0;if(c.team2_ids?.includes(id))pts+=c.pts2||0;});
    return{id,name:p?.name||"?",pts};
  }).sort((a:any,b:any)=>b.pts-a.pts);

  return(<div><BkBtn onClick={onBack}/><div style={{background:`linear-gradient(135deg,${C.teal},${C.navy})`,borderRadius:18,padding:"18px",marginBottom:20,color:"#fff"}}><div style={{fontSize:10,fontWeight:800,opacity:0.7,letterSpacing:"1px",marginBottom:4}}>{amType?.icon} AMERICANA · {amType?.label}</div><div style={{fontSize:20,fontWeight:900}}>{reta.name}</div><div style={{fontSize:12,opacity:0.8,marginTop:4}}>{reta.participant_ids?.length} jugadoras · {reta.round_duration_min} min/ronda · {reta.num_rounds} rondas</div><div style={{marginTop:14}}><div style={{display:"flex",justifyContent:"space-between",fontSize:11,opacity:0.8,marginBottom:6}}><span>Progreso</span><span>{doneRounds}/{reta.num_rounds} rondas</span></div><div style={{height:6,background:"rgba(255,255,255,0.25)",borderRadius:10,overflow:"hidden"}}><div style={{height:"100%",width:`${reta.num_rounds?(doneRounds/reta.num_rounds)*100:0}%`,background:C.emerald,borderRadius:10}}/></div></div></div>
  <div style={{display:"flex",gap:6,marginBottom:16,overflowX:"auto" as any,paddingBottom:4}}>{rounds.map((rd:any,i:number)=>(<button key={rd.id} onClick={()=>setActiveIdx(i)} style={{flexShrink:0,background:activeIdx===i?C.emerald:C.white,border:`1px solid ${activeIdx===i?C.emerald:C.border}`,borderRadius:100,padding:"6px 16px",fontSize:12,fontWeight:800,color:activeIdx===i?"#fff":C.textMid,cursor:"pointer",fontFamily:"inherit"}}>Ronda {rd.round_num}{rd.status==="done"?" ✓":""}</button>))}{rounds.length<reta.num_rounds&&(rounds.length===0||rounds[rounds.length-1]?.status==="done")&&(<button onClick={async()=>{await onNextRound();setActiveIdx(rounds.length);}} style={{flexShrink:0,background:`${C.blue}15`,border:`1px solid ${C.blue}`,borderRadius:100,padding:"6px 16px",fontSize:12,fontWeight:800,color:C.blue,cursor:"pointer",fontFamily:"inherit"}}>+ Ronda {rounds.length+1}</button>)}</div>
  {round&&(<div><div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}><div style={{fontSize:15,fontWeight:900}}>Ronda {round.round_num}</div>{round.status==="pending"&&<button onClick={()=>onStartRound(round.id)} style={{background:`linear-gradient(135deg,${C.emerald},${C.teal})`,color:"#fff",border:"none",borderRadius:100,padding:"7px 18px",fontSize:12,fontWeight:800,cursor:"pointer",fontFamily:"inherit"}}>▶ Iniciar</button>}{round.status==="active"&&<Bdg color={C.gold}>⏱ En juego</Bdg>}{round.status==="done"&&<Bdg color={C.emerald}>✓ Terminada</Bdg>}</div>{round.waiting_ids?.length>0&&<div style={{background:`${C.gold}15`,border:`1px solid ${C.gold}40`,borderRadius:10,padding:"10px 14px",marginBottom:12,fontSize:12,color:C.gold,fontWeight:700}}>⏳ En espera: {round.waiting_ids.map((id:string)=>getName(id)).join(", ")}</div>}<div style={{display:"flex",flexDirection:"column" as any,gap:12}}>{roundCourts.map((court:any,ci:number)=>(<CourtCard key={court.id} court={court} idx={ci} getName={getName} roundStatus={round.status} duration={reta.round_duration_min} onResult={(w:string,p1:string,p2:string)=>onResult(court.id,round.id,reta.id,w,p1,p2,court.team1_ids,court.team2_ids)}/>))}</div></div>)}
  {retaRanking.some((r:any)=>r.pts>0)&&(<div style={{marginTop:24}}><div style={{fontSize:14,fontWeight:900,marginBottom:10}}>📊 Ranking de esta reta</div><div style={{display:"flex",flexDirection:"column" as any,gap:6}}>{retaRanking.map((r:any,i:number)=>(<div key={r.id} style={{background:C.white,border:`1px solid ${C.border}`,borderRadius:10,padding:"10px 14px",display:"flex",alignItems:"center",gap:10}}><span style={{fontSize:13,fontWeight:800,color:i===0?C.gold:C.textLight,width:24}}>#{i+1}</span><span style={{flex:1,fontSize:14,fontWeight:700}}>{r.name}</span><span style={{fontSize:17,fontWeight:900,color:C.teal}}>{r.pts}</span><span style={{fontSize:10,color:C.textLight}}>pts</span></div>))}</div></div>)}
  </div>);
}

// ─── COURT CARD ───────────────────────────────────────────────────────────────
function CourtCard({court,idx,getName,roundStatus,duration,onResult}:any){
  const [pts1,setPts1]=useState(String(court.pts1||""));
  const [pts2,setPts2]=useState(String(court.pts2||""));
  const [timer,setTimer]=useState((duration||12)*60);
  const [running,setRunning]=useState(false);
  const [timeUp,setTimeUp]=useState(false);
  const ref=useRef<any>(null);
  const done=!!court.winner;
  useEffect(()=>{if(running&&timer>0){ref.current=setInterval(()=>{setTimer((t:number)=>{if(t<=1){clearInterval(ref.current);setRunning(false);setTimeUp(true);return 0;}return t-1;});},1000);}return()=>clearInterval(ref.current);},[running]);
  const submit=()=>{const p1=parseInt(pts1)||0,p2=parseInt(pts2)||0;onResult(p1>=p2?"team1":"team2",String(p1),String(p2));};
  const tc=timer<60?C.coral:timer<180?C.gold:C.emerald;
  return(<div style={{background:C.white,border:`2px solid ${done?C.emerald:timeUp?C.gold:C.border}`,borderRadius:16,overflow:"hidden",boxShadow:"0 2px 10px rgba(0,0,0,0.05)"}}><div style={{background:done?`${C.emerald}12`:timeUp?`${C.gold}12`:`${C.blue}08`,padding:"10px 16px",display:"flex",justifyContent:"space-between",alignItems:"center"}}><span style={{fontSize:11,fontWeight:800,color:done?C.emerald:C.blue,letterSpacing:"1px"}}>CANCHA {idx+1}</span><div style={{display:"flex",alignItems:"center",gap:8}}>{!done&&(<><span style={{fontSize:18,fontWeight:900,color:tc}}>{fmtTime(timer)}</span>{roundStatus==="active"&&!timeUp&&<button onClick={()=>setRunning((r:boolean)=>!r)} style={{background:running?`${C.coral}20`:`${C.emerald}20`,border:`1px solid ${running?C.coral:C.emerald}`,borderRadius:100,padding:"3px 10px",fontSize:11,fontWeight:800,color:running?C.coral:C.emerald,cursor:"pointer",fontFamily:"inherit"}}>{running?"⏸":"▶"}</button>}{timeUp&&<span style={{fontSize:11,fontWeight:800,color:C.gold}}>⏰ TIEMPO</span>}</>)}{done&&<span style={{fontSize:11,fontWeight:800,color:C.emerald}}>✓ Listo</span>}</div></div><div style={{padding:"14px 16px"}}><div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:8,alignItems:"center",marginBottom:14}}><div style={{textAlign:"left" as any}}><div style={{fontSize:14,fontWeight:800,color:court.winner==="team1"?C.emerald:done?C.textLight:C.textDark}}>{getName(court.team1_ids?.[0])}</div><div style={{fontSize:12,color:C.textMid}}>& {getName(court.team1_ids?.[1])}</div>{court.winner==="team1"&&<div style={{fontSize:10,color:C.emerald,fontWeight:800,marginTop:3}}>GANADORAS ✓</div>}</div><div style={{textAlign:"center" as any}}>{done?<div style={{fontSize:22,fontWeight:900}}>{court.pts1}<span style={{color:C.textLight,margin:"0 6px",fontSize:16}}>—</span>{court.pts2}</div>:<span style={{fontSize:11,fontWeight:800,color:C.textLight}}>VS</span>}</div><div style={{textAlign:"right" as any}}><div style={{fontSize:14,fontWeight:800,color:court.winner==="team2"?C.emerald:done?C.textLight:C.textDark}}>{getName(court.team2_ids?.[0])}</div><div style={{fontSize:12,color:C.textMid}}>{getName(court.team2_ids?.[1])} &</div>{court.winner==="team2"&&<div style={{fontSize:10,color:C.emerald,fontWeight:800,marginTop:3}}>GANADORAS ✓</div>}</div></div>{!done&&(<div><div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:8,marginBottom:10}}><input type="number" min="0" value={pts1} onChange={e=>setPts1(e.target.value)} placeholder="0" style={{border:`2px solid ${C.emerald}50`,borderRadius:10,padding:"10px",textAlign:"center" as any,fontSize:22,fontWeight:900,color:C.emerald,fontFamily:"inherit",background:`${C.emerald}08`,outline:"none"}}/><span style={{color:C.textLight,fontWeight:900,fontSize:18,alignSelf:"center"}}>—</span><input type="number" min="0" value={pts2} onChange={e=>setPts2(e.target.value)} placeholder="0" style={{border:`2px solid ${C.coral}50`,borderRadius:10,padding:"10px",textAlign:"center" as any,fontSize:22,fontWeight:900,color:C.coral,fontFamily:"inherit",background:`${C.coral}08`,outline:"none"}}/></div><button onClick={submit} style={{width:"100%",background:`linear-gradient(135deg,${C.emerald},${C.teal})`,color:"#fff",border:"none",borderRadius:10,padding:"12px",fontSize:13,fontWeight:900,cursor:"pointer",fontFamily:"inherit"}}>💾 Registrar Resultado</button></div>)}</div></div>);
}

// ─── CLASSIC VIEW ─────────────────────────────────────────────────────────────
function ClassicView({reta,players,courts,onBack,onResult,showToast,onAddCourts}:any){
  const [adding,setAdding]=useState(false);
  const getName=(id:string)=>players.find((p:any)=>p.id===id)?.name||"?";
  const fmt2=FORMATS.find(f=>f.id===reta.format);
  return(<div><BkBtn onClick={onBack}/><div style={{background:`linear-gradient(135deg,${C.navy},${C.blue})`,borderRadius:18,padding:"18px",marginBottom:20,color:"#fff"}}><div style={{fontSize:10,fontWeight:800,opacity:0.7,letterSpacing:"1px",marginBottom:4}}>{fmt2?.icon} {fmt2?.label}</div><div style={{fontSize:20,fontWeight:900}}>{reta.name}</div><div style={{fontSize:12,opacity:0.8,marginTop:4}}>{reta.participant_ids?.length} jugadoras</div></div>{courts.length===0?(<div style={{textAlign:"center",padding:"40px 20px",background:C.white,borderRadius:16,border:`1px solid ${C.border}`}}><div style={{fontSize:48,marginBottom:12}}>{fmt2?.icon}</div><div style={{fontSize:15,fontWeight:800,marginBottom:20}}>{fmt2?.label}</div><button onClick={async()=>{setAdding(true);await onAddCourts();setAdding(false);}} style={{background:`linear-gradient(135deg,${C.emerald},${C.teal})`,color:"#fff",border:"none",borderRadius:12,padding:"13px 28px",fontSize:14,fontWeight:900,cursor:"pointer",fontFamily:"inherit"}}>{adding?"Generando...":"🎲 Sortear Canchas"}</button></div>):(<div style={{display:"flex",flexDirection:"column" as any,gap:12}}>{courts.map((c:any,i:number)=>(<div key={c.id} style={{background:C.white,border:`2px solid ${c.winner?C.emerald:C.border}`,borderRadius:16,overflow:"hidden"}}><div style={{background:c.winner?`${C.emerald}12`:`${C.blue}08`,padding:"8px 16px",fontSize:11,fontWeight:800,color:c.winner?C.emerald:C.blue,letterSpacing:"1px"}}>CANCHA {i+1}{c.winner?" · ✓":""}</div><div style={{padding:"14px 16px"}}><div style={{display:"grid",gridTemplateColumns:"1fr auto 1fr",gap:8,alignItems:"center",marginBottom:c.winner?0:12}}><div><div style={{fontSize:14,fontWeight:800,color:c.winner==="team1"?C.emerald:c.winner?C.textLight:C.textDark}}>{getName(c.team1_ids?.[0])}</div><div style={{fontSize:12,color:C.textMid}}>& {getName(c.team1_ids?.[1])}</div></div><div style={{textAlign:"center" as any}}>{c.winner?<div style={{fontSize:20,fontWeight:900}}>{c.sets1||0}<span style={{color:C.textLight,margin:"0 8px"}}>—</span>{c.sets2||0}</div>:<span style={{fontSize:11,fontWeight:800,color:C.textLight}}>VS</span>}</div><div style={{textAlign:"right" as any}}><div style={{fontSize:14,fontWeight:800,color:c.winner==="team2"?C.emerald:c.winner?C.textLight:C.textDark}}>{getName(c.team2_ids?.[0])}</div><div style={{fontSize:12,color:C.textMid}}>{getName(c.team2_ids?.[1])} &</div></div></div>{!c.winner&&(<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}><button onClick={()=>onResult(c.id,null,reta.id,"team1","0","0",c.team1_ids,c.team2_ids)} style={{background:`${C.emerald}15`,border:`1px solid ${C.emerald}40`,borderRadius:10,padding:"10px",fontSize:12,fontWeight:800,color:C.emerald,cursor:"pointer",fontFamily:"inherit"}}>🏆 Gana Eq. 1</button><button onClick={()=>onResult(c.id,null,reta.id,"team2","0","0",c.team1_ids,c.team2_ids)} style={{background:`${C.coral}10`,border:`1px solid ${C.coral}40`,borderRadius:10,padding:"10px",fontSize:12,fontWeight:800,color:C.coral,cursor:"pointer",fontFamily:"inherit"}}>🏆 Gana Eq. 2</button></div>)}</div></div>))}</div>)}</div>);
}

// ─── HISTORIAL ────────────────────────────────────────────────────────────────
function HistorialView({retas,rounds,onOpen}:any){
  if(!retas.length)return(<div style={{textAlign:"center",padding:"60px 20px"}}><div style={{fontSize:56,marginBottom:12}}>🎾</div><div style={{fontSize:16,fontWeight:800}}>Sin retas todavía</div><div style={{fontSize:13,color:C.textMid,marginTop:6}}>Crea la primera en "Nueva Reta"</div></div>);
  const byWeek:any={};
  retas.forEach((r:any)=>{if(!byWeek[r.week_key])byWeek[r.week_key]=[];byWeek[r.week_key].push(r);});
  const weeks=Object.keys(byWeek).sort((a,b)=>b.localeCompare(a));
  return(<div><SH icon="📋" title="Historial" sub={`${retas.length} retas · Supabase`}/>{weeks.map((wk:string)=>(<div key={wk} style={{marginBottom:24}}><div style={{fontSize:11,fontWeight:800,color:C.textLight,letterSpacing:"1px",textTransform:"uppercase" as any,marginBottom:10}}>Semana del {wk}</div><div style={{display:"flex",flexDirection:"column" as any,gap:8}}>{byWeek[wk].map((r:any)=>{const f=FORMATS.find(x=>x.id===r.format);const at=AMERICANA_TYPES.find(x=>x.id===r.americana_type);const rr=rounds.filter((x:any)=>x.reta_id===r.id);const dR=rr.filter((x:any)=>x.status==="done").length;return(<button key={r.id} onClick={()=>onOpen(r.id)} style={{background:C.white,border:`1px solid ${C.border}`,borderRadius:14,padding:"14px 16px",textAlign:"left" as any,cursor:"pointer",width:"100%",boxShadow:"0 2px 8px rgba(0,0,0,0.04)"}}><div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}><div style={{fontSize:15,fontWeight:800}}>{r.name}</div><Bdg color={r.status==="done"?C.emerald:C.blue}>{r.status==="done"?"✓ Terminada":"Activa"}</Bdg></div><div style={{fontSize:11,color:C.textMid}}>{f?.icon} {f?.label}{at?` · ${at.icon} ${at.label}`:""} · 👥 {r.participant_ids?.length}{r.format==="americana"?` · ${dR}/${r.num_rounds} rondas`:""}</div></button>);})}</div></div>))}</div>);
}

// ─── JUGADORAS ────────────────────────────────────────────────────────────────
function JugadorasView({players,onAdd,onDelete}:any){
  const [name,setName]=useState("");
  const [saving,setSaving]=useState(false);
  const doAdd=async()=>{if(!name.trim()||saving)return;setSaving(true);await onAdd(name.trim());setName("");setSaving(false);};
  return(<div><SH icon="👥" title="Jugadoras" sub={`${players.length}/100 · Supabase`}/><div style={{display:"flex",gap:8,marginBottom:20}}><input value={name} onChange={e=>setName(e.target.value)} onKeyDown={(e:any)=>{if(e.key==="Enter")doAdd();}} placeholder="Nombre de nueva jugadora" style={{...iSt,flex:1,marginBottom:0}}/><button onClick={doAdd} disabled={!name.trim()||saving} style={{background:name.trim()&&!saving?`linear-gradient(135deg,${C.emerald},${C.teal})`:C.bg,color:name.trim()&&!saving?"#fff":C.textLight,border:"none",borderRadius:12,padding:"0 20px",fontWeight:800,fontSize:13,cursor:name.trim()&&!saving?"pointer":"default",fontFamily:"inherit",whiteSpace:"nowrap" as any}}>{saving?"...":"+ Agregar"}</button></div>{players.length===0&&<div style={{textAlign:"center",padding:"30px",color:C.textMid,fontSize:13}}>Agrega tu primera jugadora arriba 👆</div>}<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",gap:8}}>{players.map((p:any)=>(<div key={p.id} style={{background:C.white,border:`1px solid ${C.border}`,borderRadius:12,padding:"12px 14px",display:"flex",alignItems:"center",gap:10,boxShadow:"0 2px 6px rgba(0,0,0,0.04)"}}><Av name={p.name}/><div style={{flex:1,minWidth:0}}><div style={{fontSize:13,fontWeight:800,whiteSpace:"nowrap" as any,overflow:"hidden",textOverflow:"ellipsis"}}>{p.name}</div><div style={{fontSize:10,color:C.textLight}}>{totalPts(p)} pts · {p.wins}G · {p.losses}P</div></div><button onClick={()=>onDelete(p.id)} style={{background:"none",border:"none",color:C.textLight,cursor:"pointer",fontSize:14,padding:4}}>✕</button></div>))}</div></div>);
}

// ─── SHARED ───────────────────────────────────────────────────────────────────
function SH({icon,title,sub}:any){return(<div style={{marginBottom:20}}><div style={{display:"flex",alignItems:"center",gap:10}}><span style={{fontSize:22}}>{icon}</span><span style={{fontSize:20,fontWeight:900,color:C.textDark}}>{title}</span></div>{sub&&<div style={{fontSize:12,color:C.textMid,marginTop:3,marginLeft:32}}>{sub}</div>}</div>);}
function Av({name}:any){return(<div style={{width:34,height:34,borderRadius:"50%",background:`linear-gradient(135deg,${C.emerald},${C.blue})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,fontWeight:900,color:"#fff",flexShrink:0}}>{(name||"?")[0].toUpperCase()}</div>);}
function Chip({val,label,color}:any){return(<div style={{textAlign:"center" as any,background:`${color}12`,borderRadius:8,padding:"4px 8px",minWidth:34}}><div style={{fontSize:14,fontWeight:900,color,lineHeight:1}}>{val}</div><div style={{fontSize:9,color,fontWeight:700,opacity:0.7}}>{label}</div></div>);}
function Bdg({children,color}:any){return(<span style={{background:`${color}20`,color,borderRadius:100,padding:"3px 10px",fontSize:10,fontWeight:800,whiteSpace:"nowrap" as any}}>{children}</span>);}
function RDot({checked,color}:any){return(<div style={{width:20,height:20,borderRadius:"50%",border:`2px solid ${checked?color:C.borderMid}`,background:checked?color:"transparent",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>{checked&&<div style={{width:7,height:7,borderRadius:"50%",background:"#fff"}}/>}</div>);}
function PillB({label,onClick,color}:any){return(<button onClick={onClick} style={{background:`${color}12`,border:`1px solid ${color}40`,borderRadius:100,padding:"5px 12px",fontSize:11,fontWeight:700,color,cursor:"pointer",fontFamily:"inherit"}}>{label}</button>);}
function PBtn({children,onClick,disabled}:any){return(<button onClick={onClick} disabled={disabled} style={{flex:1,width:"100%",background:disabled?C.bg:`linear-gradient(135deg,${C.emerald},${C.teal})`,color:disabled?C.textLight:"#fff",border:"none",borderRadius:12,padding:"13px",fontSize:14,fontWeight:900,cursor:disabled?"not-allowed":"pointer",fontFamily:"inherit",boxShadow:disabled?"none":`0 4px 16px ${C.emerald}40`}}>{children}</button>);}
function SBtn({children,onClick}:any){return(<button onClick={onClick} style={{flex:1,background:C.white,color:C.textMid,border:`1px solid ${C.border}`,borderRadius:12,padding:"13px",fontSize:14,fontWeight:800,cursor:"pointer",fontFamily:"inherit"}}>{children}</button>);}
function BkBtn({onClick}:any){return(<button onClick={onClick} style={{display:"flex",alignItems:"center",gap:6,background:"none",border:"none",color:C.textMid,cursor:"pointer",fontSize:13,fontWeight:700,marginBottom:16,padding:0,fontFamily:"inherit"}}>← Volver</button>);}
function Lbl({children,style}:any){return<div style={{fontSize:11,fontWeight:800,color:C.textMid,letterSpacing:"0.5px",textTransform:"uppercase" as any,marginBottom:8,marginTop:16,...style}}>{children}</div>;}
const iSt:any={width:"100%",background:C.white,border:`1.5px solid ${C.border}`,borderRadius:12,padding:"12px 14px",fontSize:14,color:C.textDark,outline:"none",fontFamily:"inherit",boxSizing:"border-box",marginBottom:4};