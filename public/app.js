{
const LS="bbc-live";
let L={};try{L=JSON.parse(localStorage.getItem(LS))||{}}catch(e){}
// Adressen räcker för att ladda om: ?c=kod&t=lag för lagen, #c=kod&host=nyckel för värden. localStorage är bara en bekvämlighet.
const urlOf=()=>L.code?(L.key?"#c="+L.code+"&host="+L.key:"?c="+L.code+"&t="+encodeURIComponent(L.team||"")):L.prefill?"?c="+L.prefill:"";
const saveL=()=>{try{localStorage.setItem(LS,JSON.stringify(L))}catch(e){}try{history.replaceState(null,"",location.pathname+urlOf())}catch(e){}};
addEventListener("hashchange",()=>location.reload());
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $=id=>document.getElementById(id);
let ME={},ws=null,V=null,online=false,retry=0,tab=null,hostBar=0,confirmKey=null,SW=null,wd=0,okT=null,sending=null,P={k:"",v:{}},seq=0,resend=false,pd=false,pdT=0,pq=[],pendingCreate=false;
const CID=Math.random().toString(36).slice(2,12);
{const u=new URLSearchParams(location.search),h=new URLSearchParams(location.hash.slice(1));
const hc=(h.get("c")||"").toUpperCase(),uc=(u.get("c")||"").toUpperCase();
if(h.get("host")&&hc){const n={code:hc,key:h.get("host")};if(L.key&&L.code!==hc)SW=n;else L=n}
else if(/^[A-Z0-9]{6}$/.test(uc)){const ut=u.get("t");
if(!L.code){if(ut===null)L.prefill=uc;else L={code:uc,team:ut||null}}
else if(L.code!==uc)SW={code:uc,team:ut||null};
else if(!L.key&&!L.team&&ut)L.team=ut}
saveL()}
function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,3000)}
// Servern svarar på varje meddelande. Uteblir svaret är anslutningen död fast den ser öppen ut.
function send(m,ok){if(ws&&ws.readyState===1){ws.send(JSON.stringify(m));okT=ok||null;
if(!wd)wd=setTimeout(()=>{wd=0;okT=null;toast("Inget svar från spelet. Ansluter igen, kontrollera att det gick fram.");connect();render()},5000);return true}toast("Ingen anslutning just nu. Försök igen om en stund.");return false}
function connect(){
clearTimeout(wd);wd=0;if(!L.code)return;online=false;try{ws&&ws.close()}catch(e){}
const s=new WebSocket((location.protocol==="https:"?"wss://":"ws://")+location.host+"/ws/"+L.code);ws=s;
setTimeout(()=>{if(ws===s&&s.readyState===0)connect()},8000);
s.onopen=()=>{if(ws!==s)return;retry=0;online=true;resend=true;send({t:"hello",key:L.key||undefined,team:L.team||undefined});render()};
s.onmessage=e=>{if(ws!==s)return;clearTimeout(wd);wd=0;if(pd){pq.push(()=>s.onmessage(e));return}let m;try{m=JSON.parse(e.data)}catch(x){return}
if(m.t==="err"){okT=null;sending=null;toast(m.msg);if(m.fatal){L={};saveL();s.close();render()}return}
if(m.t==="draft"){onDraft(m);return}
if(m.t!=="state")return;const pt=me(),was=V?V.started:true;V=m;if(okT){toast(okT);okT=null}
if(m.role!=="host"){if(L.team&&!m.teams.some(t=>t.id===L.team)){L.team=null;L.person=null;saveL()}if(m.team&&!L.team){L.team=m.team;L.person=null;saveL()}}
if(m.raw)keep(m.raw);
const t=me();if(resend&&t&&t.bars){resend=false;if(P.k===dk(t))for(const i in P.v)pushDraft(t,i)}
if(t&&sending!==t.id+":"+t.leg)sending=null;
render();if(pt&&t&&pt.id===t.id&&t.bars&&t.leg>pt.leg){if(tab==="bar")scrollTo(0,0);popOrder(t,pt)}else if(!was&&m.started&&t&&t.bars)popStart(t)};
s.onclose=e=>{if(ws!==s)return;online=false;if(e.code===4404){toast(e.reason||"Spelet finns inte");L={};saveL();V=null;render();return}
render();setTimeout(()=>{if(ws===s)connect()},Math.min(8000,600*2**retry++))}}
// Uppdateringar väntar medan ett finger är nere. Annars byts knappen ut under trycket och trycket går förlorat.
function pdEnd(ms){clearTimeout(pdT);pdT=setTimeout(()=>{pd=false;const a=pq;pq=[];a.forEach(f=>f())},ms)}
addEventListener("pointerdown",()=>{pd=true;pdEnd(2000)},true);
for(const k of ["pointerup","pointercancel"])addEventListener(k,()=>{if(pd)pdEnd(60)},true);
function wake(){if(document.hidden||!L.code)return;if(!ws||ws.readyState>1)connect();else if(ws.readyState===1)send({t:"hello",key:L.key||undefined,team:L.team||undefined})}
document.addEventListener("visibilitychange",wake);addEventListener("online",wake);
const rd=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const BK=()=>LS+"-bk-"+L.code,SN=()=>LS+"-sn-"+L.code,dn=t=>t.bars.filter(B=>B.done).length;
// Sparar läget innan lag eller beställningar försvann. De fem senaste kopiorna behålls.
function keep(raw){try{const p=rd(BK());
if(p&&p.teams&&p.teams.some(t=>{const n=raw.teams.find(x=>x.id===t.id);return !n||dn(n)<dn(t)}))localStorage.setItem(SN(),JSON.stringify([{at:Date.now(),g:p},...(rd(SN())||[])].slice(0,5)));
localStorage.setItem(BK(),JSON.stringify(raw))}catch(x){}}
// Påbörjad beställning ligger på servern. P.v är egna tryck som servern inte har bekräftat än.
const dk=t=>t.id+":"+t.cur;
function draftOf(t){const s=t.bars[t.cur].draft||[],own=P.k===dk(t)?P.v:{};return V.dr.map((_,i)=>own[i]?own[i].n:s[i]||0)}
function pushDraft(t,i){if(ws&&ws.readyState===1)send({t:"draft",bar:t.cur,i:+i,n:P.v[i].n,id:CID,s:P.v[i].s})}
function setDraft(t,i,n){if(P.k!==dk(t))P={k:dk(t),v:{}};P.v[i]={n,s:++seq};pushDraft(t,i)}
function onDraft(m){const t=me();if(!t||!t.bars||m.team!==t.id||m.bar!==t.cur)return;
const before=draftOf(t).join();t.bars[t.cur].draft=m.cnt;
if(m.id===CID)for(const i in P.v)if(P.v[i].s<=m.s)delete P.v[i];
if(draftOf(t).join()===before)return;
if(confirmKey==="order"+t.cur){confirmKey=null;toast("Beställningen ändrades av någon i laget");render()}else paintDraft()}
const sumOf=d=>d.reduce((s,n,i)=>s+n*V.dr[i][1],0);
// Uppdaterar siffrorna på plats, så att knapparna inte byts ut mitt under ett tryck.
function paintDraft(){const t=me();if(!t||tab!=="bar"||!$("dt"))return;const d=draftOf(t),T=sumOf(d);
d.forEach((n,i)=>{$("dc"+i).textContent=n});$("dt").textContent=T+" cl";const b=$("dord");if(b)b.disabled=!T}
const me=()=>V&&V.teams.find(t=>t.id===L.team);
const sv=n=>n==null?"–":n>0?"+"+n:String(n);
function tabsHtml(list){const n=$("tabs");n.hidden=false;n.innerHTML='<div class="w">'+list.map(([k,l])=>`<button data-tab="${k}" class="${tab===k?"on":""}">${l}</button>`).join("")+"</div>"}
const dirty={};
function render(){
const ae=document.activeElement,fid=ae&&ae.id&&ae.tagName==="INPUT"?ae.id:null,sel=fid&&ae.type==="text"?[ae.selectionStart,ae.selectionEnd]:null;
renderInner();
for(const id in dirty){const n=$(id);if(n)n.value=dirty[id]}
if(fid){const n=$(fid);if(n){n.focus();if(sel)n.setSelectionRange(sel[0],sel[1])}}}
function renderInner(){
$("hc").innerHTML=L.code?`${online?"":"<s>ansluter …</s>"}${esc(L.code)}`:"";
const app=$("app");
if(SW&&!L.code){const s=SW;SW=null;if(s.key||s.team){L=s;saveL();connect()}else{L.prefill=s.code;saveL()}}
if(SW){$("tabs").hidden=true;app.innerHTML=viewSwitch();return}
if(!L.code){$("tabs").hidden=true;app.innerHTML=viewStart();return}
if(!V){$("tabs").hidden=true;app.innerHTML=`<h1>Ansluter …</h1>${L.key?leaveHtml("Avbryt"):`<button class="link" data-act="leave">Avbryt</button>`}`;return}
if(L.key){tab=["lag","barer","st","mer"].includes(tab)?tab:"lag";tabsHtml([["lag","Lag"],["barer","Barer"],["st","Ställning"],["mer","Inbjudan"]]);
app.innerHTML=tab==="lag"?hostTeams():tab==="barer"?hostBars():tab==="st"?standings():hostMore();if(tab==="mer")drawQR();return}
const t=me();
if(!t){$("tabs").hidden=true;app.innerHTML=viewPickTeam();return}
if(!t.bars){$("tabs").hidden=true;app.innerHTML=`<h1>Ansluter …</h1>`;return}
tab=["bar","facit","st","info"].includes(tab)?tab:"bar";
tabsHtml([["bar","Bar"],["facit","Facit"],["st","Ställning"],["info","Lag & regler"]]);
app.innerHTML=tab==="bar"?viewBar(t):tab==="facit"?viewFacit(t):tab==="st"?standings():viewInfo(t)}
const hostLink=()=>location.origin+"/#c="+L.code+"&host="+L.key;
function viewSwitch(){return `<h1>Byta spel?</h1><p class="lead">Du är ${L.key?"värd för":"med i"} ${esc(L.code)}. Länken du öppnade gäller ${esc(SW.code)}.</p>
${L.key?`<p class="mut">Byter du raderas värdnyckeln till ${esc(L.code)} från den här telefonen. Kopiera värdlänken först om du vill kunna komma tillbaka.</p><button class="btn o" data-copy="${esc(hostLink())}">Kopiera värdlänk</button>`:""}
<button class="btn" data-act="swno">Stanna i ${esc(L.code)}</button><button class="btn r" data-act="swgo">Byt till ${esc(SW.code)}</button>`}
function leaveHtml(label){return confirmKey==="lv"?`<div class="confirm"><p><b>Lämna värdläget?</b> Värdnyckeln raderas från den här telefonen. Kopiera värdlänken först om du vill kunna komma tillbaka.</p><button class="btn o" data-copy="${esc(hostLink())}">Kopiera värdlänk</button><div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-act="leave">Lämna</button></div></div>`:`<button class="link" data-act="cf" data-k="lv">${label}</button>`}
const MB={},touched={};
function resetEd(k){delete ME[k];delete MB[k];delete touched[k]}
// Visa serverns namn, men behåll de fält som användaren själv har ändrat.
function syncEd(key,init,resizable){const a=ME[key],base=MB[key];
if(!a||!touched[key]||(!resizable&&a.length!==init.length)){ME[key]=init.slice();MB[key]=init.slice();delete touched[key]}
else if(base.length===init.length&&a.length===init.length){a.forEach((v,i)=>{if(v===base[i])a[i]=init[i]});MB[key]=init.slice()}
return ME[key]}
function memEd(key,init,resizable){const a=syncEd(key,init,resizable);
return `<div class="mem">${a.map((v,i)=>`<div class="mrow"><label class="mi" for="${key}-m${i}">${i+1}</label><input id="${key}-m${i}" data-mk="${key}" data-mi="${i}" value="${esc(v)}" maxlength="24" placeholder="Namn" autocomplete="off">${resizable&&a.length>1?`<button type="button" class="mx" data-mdel="${key}" data-mi="${i}" aria-label="Ta bort person ${i+1}">×</button>`:""}</div>`).join("")}</div>${resizable&&a.length<20?`<button type="button" class="link" data-madd="${key}">+ Lägg till person</button>`:""}`}
// Barer, rutt och motståndare. t.order är lagets väg: vilken bar det är på i varje runda.
const barName=b=>V.names[b]||"Bar "+(b+1);
const whereText=t=>!V.started?"väntar på start":t.cur>=V.bars?"klart":"på "+barName(t.cur);
const rivals=(t,b)=>{const r=t.order.indexOf(b);return V.teams.filter(x=>x.id!==t.id&&x.order&&x.order[r]===b).map(x=>x.name)};
const listText=a=>a.length<2?a.join(""):a.slice(0,-1).join(", ")+" och "+a[a.length-1];
const meetText=(t,b)=>{if(isFinal(b))return "Sista baren. Alla lag möts här";const r=rivals(t,b);return r.length?"Ni möter "+listText(r):"Inget annat lag här den här rundan"};
const routeHtml=t=>!t.order?"":`<h2>Er rutt</h2><div class="lines">${t.order.map((b,i)=>{const s=t.bars[b].done?"klar":b===t.cur?"nu":"";return `<div class="rt ${b===t.cur?"on":""}"><span><b>${i+1}. ${esc(barName(b))}</b><small>${esc(meetText(t,b))}</small></span><span class="mut">${s}</span></div>`}).join("")}</div>`;
const cntText=c=>c.map((n,i)=>n?`${n} ${V.dr[i][0].toLowerCase()} ${V.dr[i][1]} cl`:"").filter(Boolean).join(", ")||"inget";
function rulesHtml(){return `<div class="rules"><p>Varje person i laget får en gåta per bar. Svaret är ett antal cl, och lagets mål är summan av alla svar.</p><p>Laget beställer så nära målet som möjligt. Ni får beställa vad ni vill och hur mycket ni vill, men målet går alltid att nå med högst en alkoholdryck per person.</p><p>${V.dr.map(d=>`${esc(d[0])} ${d[1]} cl`).join(" · ")}</p><p>Avvikelse per person = |beställt − rätt svar| ÷ antal personer. Exakt rätt ger −1 slag, upp till 5 cl ger 0, sedan +1 slag för varje påbörjad 5 cl.</p><p>Kreativast beställning på varje bar ger −2 slag. Arrangören kan också ge extra slag för lekar och straff.</p><p>Varje lag får en egen rutt mellan barerna, så att ni så långt det går möter ett nytt lag på varje bar.</p><p>Beställningen räknas direkt och öppnar nästa bar. Lägst antal slag efter ${V.bars} barer vinner.</p></div>`}
function viewInfo(t){return `<h1>${esc(t.name)}</h1>${routeHtml(t)}<h2>Lagmedlemmar</h2>
<form data-members="own">${memEd("own",t.members,false)}<button class="btn o">Spara namn</button></form>
<p class="mut" style="margin-top:8px">Fler eller färre personer? Be arrangören ändra laget.</p>
<h2>Regler</h2>${rulesHtml()}<button class="link" data-act="leaveteam">Byt lag</button>`}
function viewFacit(t){const done=(t.order||[]).map(b=>({B:t.bars[b],b})).filter(x=>x.B.done);
if(!done.length)return `<h1>Facit</h1><p class="mut">Här visas er beställning och era slag för varje bar ni har klarat. Rätt svar visas när alla lag har klarat baren.</p>`;
return `<h1>Facit</h1><div class="tot" style="padding-top:0"><span>Totalt</span><b>${sv(t.total)} slag</b></div>
${done.reverse().map(({B,b})=>`<h2>${esc(barName(b))}</h2>
<ol class="rq">${B.qs.map((q,i)=>`<li><span class="who">${esc(t.members[i]||"")}</span>${esc(q)}${B.facit?` <span class="a">${B.facit[i]}</span>`:""}</li>`).join("")}</ol>
${B.facit?`<div class="kv3"><span>Rätt svar totalt</span><b>${B.par} cl</b></div>`:`<p class="mut">Rätt svar visas när alla lag har klarat ${esc(barName(b))}.</p>`}
<div class="kv3"><span>Ni beställde</span><b>${B.total} cl</b></div>
<div class="kv3 mut"><span>${esc(cntText(B.cnt))}</span><span></span></div>
${B.kreativ?`<div class="kv3"><span>Kreativast beställning</span><b>−2</b></div>`:""}${B.ovr?`<div class="kv3"><span>Extra slag</span><b>${sv(B.ovr)}</b></div>`:""}
<div class="kv3 big3"><span>Slag</span><b>${sv(B.slag)}</b></div>`).join("")}`}
function viewStart(){return `<h1>Lös gåtan.<br>Beställ rätt.</h1>
<p class="lead">Barrunda där gåtorna bestämmer hur många centiliter laget ska beställa.</p>
<form id="joinf"><div class="field"><label for="codein">Spelkod</label><input class="codein" id="codein" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(L.prefill||"")}"></div><button class="btn">Gå med</button></form>
<h2>Arrangör</h2><button class="btn o" data-act="create" ${pendingCreate?"disabled":""}>${pendingCreate?"Skapar …":"Skapa nytt spel"}</button>`}
function teamForm(label){return `<form id="newteam"><div class="field"><label for="tn">Lagnamn</label><input id="tn" maxlength="30" required autocomplete="off"></div><div class="field"><label>Lagmedlemmar</label></div>${memEd("new",["","","","",""],true)}<button class="btn">${label}</button></form>`}
function viewPickTeam(){return `<h1>Välj lag</h1>
<div>${V.teams.map(t=>`<button class="pick" data-join="${esc(t.id)}"><span>${esc(t.name)}</span><span>${t.size} pers</span></button>`).join("")||`<p class="mut">Inga lag ännu.</p>`}</div>
<h2>Nytt lag</h2>${teamForm("Skapa lag")}<button class="link" data-act="leave">Lämna spelet</button>`}
function viewLobby(t){return `<h1>Väntar på start</h1><p class="lead">Ni är med som ${esc(t.name)}. Värden startar när alla lag är här. Då får ni er första bar och ser vilket lag ni möter.</p>
<h2>Lag som är med (${V.teams.length})</h2><div class="lines">${V.teams.map(x=>`<div class="rt ${x.id===t.id?"on":""}"><span><b>${esc(x.name)}</b></span><span class="mut">${x.size} pers</span></div>`).join("")}</div>`}
function viewBar(t){
if(!V.started)return viewLobby(t);
if(t.cur>=V.bars)return `<h1>Rundan är klar.</h1><div class="tot"><span>${esc(t.name)}</span><b>${sv(t.total)} slag</b></div><button class="btn o" data-tab="facit">Se facit</button>`;
const B=t.bars[t.cur];
const d=draftOf(t);
const T=sumOf(d),ck="order"+t.cur;
return `<div class="barno"><b>Bar ${t.leg+1} av ${V.bars}</b><span>${esc(t.name)}</span></div>
<h1 class="place">${esc(barName(t.cur))}</h1><p class="mut">${esc(meetText(t,t.cur))}.</p>
${B.qs.map((q,i)=>`<div class="riddle ${i<B.qs.length-1?"sub":""}"><div class="num">${i+1}</div><div><div class="who">${esc(t.members[i]||"")}</div><div class="q">${esc(q)}</div></div></div>`).join("")}
<p class="mut" style="margin-top:14px">Varje svar är ett antal cl. Summan av alla svar är ert mål.</p>
<h2>Beställning</h2>
${V.dr.map((x,i)=>`<div class="step"><span>${esc(x[0])}<small>${x[1]} cl${x[3]?" · delas av laget":""}</small></span><button data-dd="${i}" data-d="-1" aria-label="Minska ${esc(x[0])} ${x[1]} cl">−</button><b id="dc${i}">${d[i]}</b><button data-dd="${i}" data-d="1" aria-label="Öka ${esc(x[0])} ${x[1]} cl">+</button></div>`).join("")}
<div class="sum"><div class="tot"><span>Totalt</span><b id="dt">${T} cl</b></div>
<div class="mut">Målet går att nå med högst ${B.n} ${B.n===1?"alkoholdryck":"alkoholdrycker"}.</div></div>
${confirmKey===ck?`<div class="confirm"><p><b>Lägga ${T} cl?</b> Beställningen räknas direkt och kan inte ändras.${t.leg+1<V.bars?" Nästa bar öppnas.":""}</p><div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-act="order">Lägg</button></div></div>`
:sending===t.id+":"+t.leg?`<button class="btn r" id="dord" disabled>Skickar …</button>`:`<button class="btn r" id="dord" data-act="cf" data-k="${ck}" ${T?"":"disabled"}>Lägg beställning</button>`}`}
// Placeringen räknas på snitt per klar bar, så att tempot inte påverkar. Lag utan klar bar ligger sist utan placering.
const barsDone=t=>t.slag.filter(s=>s!=null).length;
const cmpAvg=(a,b)=>a.total*barsDone(b)-b.total*barsDone(a);
// Slag i den ordning laget besökte barerna: kolumn 1 är lagets första bar, vilken den än är.
const bySlag=t=>t.order?t.order.map(b=>t.slag[b]):Array.from({length:V.bars},()=>null);
function standings(){const pl=V.teams.filter(barsDone).sort(cmpAvg),r=[...pl,...V.teams.filter(t=>!barsDone(t))];
const av=t=>{const n=Math.round(t.total/barsDone(t)*10)/10;return (n>0?"+":n<0?"−":"")+String(Math.abs(n)).replace(".",",")};
return `<h1>Ställning</h1>${r.length?`<table style="--n:${V.bars}"><thead><tr><th></th><th>Lag</th>${Array.from({length:V.bars},(_,b)=>`<th class="s" style="grid-column:${b+2}">${b+1}</th>`).join("")}<th class="t">Tot</th></tr></thead><tbody>
${r.map(t=>{const n=barsDone(t);return `<tr class="${t.id===L.team?"me":""}"><td>${n?1+pl.filter(x=>cmpAvg(x,t)<0).length:"–"}</td><td>${esc(t.name)}<small>${esc(whereText(t))}${n?` · snitt ${av(t)}`:""}</small></td>${bySlag(t).map((s,b)=>`<td class="s" style="grid-column:${b+2}">${s==null?"":sv(s)}</td>`).join("")}<td class="t">${n?sv(t.total):"–"}</td></tr>`}).join("")}</tbody></table>
<p class="mut" style="margin-top:12px">Lägst snitt per klar bar leder, så snabba och långsamma lag jämförs lika. När alla är klara vinner lägst antal slag. Lag utan klar bar får placering efter sin första beställning.</p>`:`<p class="mut">Inga lag ännu.</p>`}`}
function hostTeams(){return `<h1>Lag <span class="mut" style="font-size:20px">${V.teams.length}</span></h1>
${V.started?"":`<p class="mut">Spelet har inte startat. Välj barer och starta när alla lag är med.</p><button class="btn o" data-tab="barer">Till barer och start</button>`}
<div>${V.teams.map(t=>`<details class="tc"><summary><span><b>${esc(t.name)}</b><br><span class="mut">${t.size} pers · ${esc(whereText(t))}</span></span><span class="st"><b>${sv(t.total)}</b> slag</span></summary><div>
<form data-rename="${esc(t.id)}" class="row"><div class="field" style="margin:0"><label for="rn-${esc(t.id)}">Namn</label><input id="rn-${esc(t.id)}" name="n" value="${esc(t.name)}" maxlength="30"></div><button class="btn sm o" style="flex:none">Spara</button></form>
<div class="field"><label>Lagmedlemmar</label></div><form data-members="t-${esc(t.id)}" data-team="${esc(t.id)}">${memEd("t-"+t.id,t.members,true)}<button class="btn o">Spara medlemmar</button></form>
<p class="mut" style="margin-top:8px">Ändrat antal slumpar om gåtorna på barer som inte är klara.</p>
${confirmKey==="rt"+t.id?`<div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-resetteam="${esc(t.id)}">Nollställ</button></div>`:`<button class="link" data-act="cf" data-k="rt${esc(t.id)}">Nollställ lagets poäng</button><br>`}
${confirmKey==="del"+t.id?`<div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-del="${esc(t.id)}">Ta bort</button></div>`:`<button class="link" data-act="cf" data-k="del${esc(t.id)}">Ta bort laget</button>`}
</div></details>`).join("")||`<p class="mut" style="margin-top:12px">Lagen skapar sig själva när de går med. Du kan också lägga till dem här.</p>`}</div>
<h2>Lägg till lag</h2>${teamForm("Lägg till")}
<h2>Hela spelet</h2>
${confirmKey==="ra"?`<div class="confirm"><p><b>Nollställa alla lags poäng?</b> Beställningar, bonusar och extra slag raderas. Lagen och gåtorna finns kvar.</p><div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-act="resetAll">Nollställ</button></div></div>`:`<button class="btn o" data-act="cf" data-k="ra">Nollställ alla poäng</button>`}
${confirmKey==="ct"?`<div class="confirm"><p><b>Ta bort alla lag?</b> Allt raderas och lagen får gå med igen.</p><div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-act="clearTeams">Ta bort alla</button></div></div>`:`<button class="btn o" data-act="cf" data-k="ct">Ta bort alla lag</button>`}`}
// Barlistan. Före start går det att lägga till och ta bort barer. Efter start bara byta namn.
function barEd(){const names=V.raw.names,open=!V.started,a=syncEd("bars",names,open);
return `<form data-bars="1"><div class="mem">${a.map((v,i)=>`<div class="mrow bar ${V.raw.picked&&!V.raw.picked.includes(i)?"off":""}"><label class="mi" for="bars-m${i}">${i+1}</label><input id="bars-m${i}" data-mk="bars" data-mi="${i}" value="${esc(v)}" maxlength="30" placeholder="Barens namn" autocomplete="off">${open?`<button type="button" class="mx" data-mdel="bars" data-mi="${i}" ${a.length>1?"":"disabled"} aria-label="Ta bort bar ${i+1}">×</button>`:""}</div>`).join("")}</div>${open&&a.length<8?`<button type="button" class="link" data-madd="bars">+ Lägg till bar</button>`:""}<button class="btn ${touched.bars?"":"o"}">Spara barer</button></form>`}
// Rutan som visas när laget har lagt en beställning eller spelet startar.
function pop(html){const p=$("pop");p.innerHTML=`<div class="popbox" role="dialog" aria-modal="true" aria-labelledby="popt">${html}<button class="btn r" data-act="popok">OK</button></div>`;p.hidden=false;p.querySelector("button").focus()}
function popOrder(t,pt){const b=pt.order[pt.leg],B=t.bars[b];
pop(`<div class="popok">✓</div><h2 id="popt">Beställningen är lagd</h2><p>${B?B.total+" cl på "+esc(barName(b)):""}</p>${t.cur>=V.bars?`<p class="popnext">Rundan är klar.<br><b>${sv(t.total)} slag</b> totalt.</p>`:`<p class="popnext">Nästa bar<br><b>${esc(barName(t.cur))}</b><span>${esc(meetText(t,t.cur))}</span></p>`}`)}
function popStart(t){pop(`<div class="popok">▶</div><h2 id="popt">Spelet har startat</h2><p class="popnext">Er första bar<br><b>${esc(barName(t.cur))}</b><span>${esc(meetText(t,t.cur))}</span></p>`)}
const isFinal=b=>V.fin&&b===V.bars-1;
const finalSelect=(sel,pre)=>`<select id="finalbar" data-final="1">${pre?`<option value="" ${sel==null?"selected":""}>Slumpas</option>`:""}${V.raw.names.map((n,i)=>`<option value="${i}" ${i===sel?"selected":""}>${esc(n)}</option>`).join("")}</select>`;
function hostSetup(){const N=V.raw.names.length,n=V.bars,T=V.teams.length,miss=V.miss||[],m=miss[n-1]||0,rot=V.fin?n-1:n;
const best=miss.map((x,i)=>x?0:i+1).reduce((x,y)=>Math.max(x,y),0);
const warn=T<2?"Det behövs minst två lag för att ha någon att möta.":m?`Med ${T} lag och ${n} barer går det inte alltid att möta ett nytt lag. Det saknas ${m===1?"en gång":m+" gånger"} totalt.${best&&best<n?` Med högst ${best} ${best===1?"bar":"barer"} går det.`:" Fler lag hjälper."}`:"";
const how=!V.fin?(n<N?`${n} av ${N} barer slumpas fram när spelet startar.`:"Alla barer i listan spelas."):rot?`${rot} ${rot===1?"bar slumpas":"barer slumpas"} fram och lagen möter ett nytt lag på varje. Sist möts alla lag på samma bar.`:"Alla lag möts på en bar.";
return `<h1>Barer</h1><h2>Antal barer i spelet</h2><div class="seg" style="grid-template-columns:repeat(${N},1fr)">${Array.from({length:N},(_,i)=>`<button data-nbars="${i+1}" class="${i+1===n?"on":""}">${i+1}</button>`).join("")}</div>
<p class="mut" style="margin-top:8px">${how}</p>
${V.fin?`<div class="field"><label for="finalbar">Sista baren, där alla lag möts</label>${finalSelect(V.raw.finalPick,true)}</div><p class="mut" style="margin-top:8px">Går att ändra under spelet.</p>`:""}
<h2>Barlista</h2>${barEd()}
<h2>Starta</h2><p style="margin-top:12px">${T} lag · ${n} ${n===1?"bar":"barer"}</p>${warn?`<p class="err">${warn}</p>`:`<p class="mut">Alla lag möter ett nytt lag på varje bar${V.fin&&rot?" innan den sista":""}.</p>`}
${confirmKey==="go"?`<div class="confirm"><p><b>Starta med ${T} lag och ${n} ${n===1?"bar":"barer"}?</b> Barerna ${n<N?"slumpas och ":""}delas ut till lagen. Lag som kommer senare får en egen rutt.</p><div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-act="start">Starta</button></div></div>`:`<button class="btn r" data-act="cf" data-k="go" ${T&&!touched.bars?"":"disabled"}>Starta spelet</button>${touched.bars?`<p class="mut" style="margin-top:8px">Spara barerna först.</p>`:""}`}`}
function planHtml(){return `<h2>Schema</h2>${Array.from({length:V.bars},(_,r)=>`<details class="tc"><summary><b>Runda ${r+1}</b></summary><div class="lines">${V.names.map((n,b)=>{const ts=V.teams.filter(t=>t.order&&t.order[r]===b);return ts.length?`<div class="rt"><span><b>${esc(n)}</b><small>${esc(listText(ts.map(t=>t.name)))}</small></span></div>`:""}).join("")}</div></details>`).join("")}`}
function hostBars(){if(!V.started)return hostSetup();if(hostBar>=V.bars)hostBar=0;const b=hostBar,fb=V.bars-1;
const been=V.fin?V.teams.filter(t=>t.order&&t.order.slice(0,-1).some(x=>V.names[x]===V.names[fb]&&t.bars[x].done)).length:0;
return `${V.fin?`<div class="field" style="margin-top:20px"><label for="finalbar">Sista baren, där alla lag möts</label>${finalSelect(V.raw.picked[fb],false)}</div><p class="mut" style="margin-top:8px">Väljer du en bar som redan ingår byter den plats med den sista. Lagen ser ändringen direkt.</p>`:""}
<h1>${esc(barName(b))}${isFinal(b)?` <span class="mut" style="font-size:18px">sista</span>`:""}</h1><div class="seg" style="grid-template-columns:repeat(${V.bars},1fr)">${Array.from({length:V.bars},(_,i)=>`<button data-hb="${i}" class="${i===b?"on":""}">${i+1}</button>`).join("")}</div>
<div style="margin-top:8px">${V.teams.map(t=>{const B=t.bars[b];const st=B.done?`<b>${sv(B.slag)}</b> slag`:b===t.cur?"här nu":"runda "+(t.order.indexOf(b)+1);
return `<details class="tc"><summary><span><b>${esc(t.name)}</b><br><span class="mut">par ${B.par} · beställt ${B.total} cl</span></span><span class="st">${st}</span></summary><div>
<ol class="rq">${B.qs.map((q,i)=>`<li><span class="who">${esc(t.members[i]||"")}</span>${esc(q)} <span class="a">${B.facit[i]}</span></li>`).join("")}</ol>
<p class="mut">Till exempel ${esc(B.combo)}</p>
${V.dr.map((x,i)=>`<div class="step"><span>${esc(x[0])}<small>${x[1]} cl</small></span><button data-hc="${esc(t.id)}" data-i="${i}" data-d="-1" aria-label="Minska">−</button><b>${B.cnt[i]}</b><button data-hc="${esc(t.id)}" data-i="${i}" data-d="1" aria-label="Öka">+</button></div>`).join("")}
<label class="chk"><input type="checkbox" data-kr="${esc(t.id)}" ${B.kreativ?"checked":""}> Kreativast beställning, −2</label>
<div class="step"><span>Extra slag<small>lek, straff, korrigering</small></span><button data-ov="${esc(t.id)}" data-d="-1" aria-label="Ta bort slag">−</button><b>${sv(B.ovr)}</b><button data-ov="${esc(t.id)}" data-d="1" aria-label="Lägg till slag">+</button></div>
<div class="kv2">Slag på baren: <b>${sv(B.slag)}</b></div>
${B.done?`<button class="btn o" data-reopen="${esc(t.id)}">Öppna baren igen</button>`:`<button class="btn o" data-setdone="${esc(t.id)}" ${B.total?"":"disabled"}>Registrera beställningen åt laget</button>`}
<div class="row" style="margin-top:4px">${B.done?"":`<button class="link" data-redraw="${esc(t.id)}">Slumpa om gåtorna</button>`}
${confirmKey==="rb"+t.id+b?`<button class="link err" data-resetbar="${esc(t.id)}">Bekräfta nollställning</button>`:`<button class="link" data-act="cf" data-k="rb${esc(t.id)}${b}">Nollställ baren</button>`}</div>
</div></details>`}).join("")||`<p class="mut">Inga lag ännu.</p>`}</div>
${planHtml()}<h2>Barnamn</h2>${V.raw.picked.length<V.raw.names.length?`<p class="mut" style="margin-top:8px">Nedtonade barer spelas inte.</p>`:""}${barEd()}
${V.teams.some(t=>barsDone(t))?"":confirmKey==="un"?`<div class="confirm"><p><b>Avbryta starten?</b> Rutterna tas bort. Du kan ändra barer och starta igen.</p><div class="row"><button class="btn o" data-act="nocf">Nej</button><button class="btn r" data-act="unstart">Avbryt starten</button></div></div>`:`<button class="link" data-act="cf" data-k="un">Avbryt starten</button>`}`}
// En sparad kopia: lag som har förlorat något sedan dess kan återställas var för sig.
function snapHtml(s){const w=new Date(s.at).toLocaleTimeString("sv-SE"),now=id=>V.raw.teams.find(x=>x.id===id);
const lost=s.g.teams.filter(t=>{const n=now(t.id);return !n||dn(n)<dn(t)}),k="sn"+s.at;
return `<details class="tc"><summary><span><b>Kl ${w}</b><br><span class="mut">${s.g.teams.length} lag i kopian</span></span><span class="st">${lost.length?`<b>${lost.length}</b> att återställa`:"inget saknas"}</span></summary><div>
${lost.map(t=>{const n=now(t.id),c=k+t.id;return confirmKey===c?`<div class="confirm"><p><b>Återställa ${esc(t.name)}?</b> ${n?"Lagets läge nu ersätts. ":""}Andra lag påverkas inte.</p><div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-rteam="${esc(t.id)}" data-rat="${s.at}">Återställ</button></div></div>`:`<button class="pick" data-act="cf" data-k="${esc(c)}"><span>${esc(t.name)}</span><span>${n?`${dn(n)} → ${dn(t)}`:`borttaget · ${dn(t)}`} av ${V.bars} barer</span></button>`}).join("")}
${confirmKey===k?`<div class="confirm"><p><b>Återställa hela spelet till kl ${w}?</b> Alla lags beställningar sedan dess försvinner.</p><div class="row"><button class="btn o" data-act="nocf">Avbryt</button><button class="btn r" data-restore="${s.at}">Återställ allt</button></div></div>`:`<button class="link" data-act="cf" data-k="${k}">Återställ hela spelet</button>`}
</div></details>`}
function hostMore(){const link=location.origin+"/?c="+L.code,hl=hostLink(),sn=rd(SN())||[];
return `<div class="code-big">${esc(L.code)}</div><p class="mut">Lagen går in på ${esc(location.host)} och skriver koden, eller skannar QR-koden.</p>
<div id="qr"></div><button class="btn" data-copy="${esc(link)}">Kopiera länk till lagen</button>
<p class="mut" style="margin-top:8px">Dela inte sidans egen adress härifrån. Den ger full kontroll över spelet.</p>
<h2>Facit</h2><label class="chk"><input type="checkbox" id="reveal" ${V.reveal?"checked":""}> Visa facit och par för alla</label><p class="mut">Rätt svar för en bar visas automatiskt när alla lag har klarat den. Slå på för att visa allt direkt, även kommande barer.</p>
<h2>Fler domare</h2><p class="mut" style="margin-top:12px">Länken ger full kontroll över spelet.</p><button class="btn o" data-copy="${esc(hl)}">Kopiera värdlänk</button>
<h2>Säkerhetskopia</h2><p class="mut" style="margin-top:12px">En kopia sparas på den här telefonen varje gång lag eller beställningar försvinner.</p>${sn.map(snapHtml).join("")||`<p class="mut">Inga kopior ännu.</p>`}
<h2>Regler</h2>${rulesHtml()}
${leaveHtml("Lämna värdläget på den här telefonen")}`}
function drawQR(n=0){const el=$("qr");if(!el)return;if(!window.QRCode){if(n>20){el.remove();return}setTimeout(()=>drawQR(n+1),300);return}el.innerHTML="";new QRCode(el,{text:location.origin+"/?c="+L.code,width:400,height:400,correctLevel:QRCode.CorrectLevel.M})}
document.addEventListener("click",async e=>{const el=e.target.closest("button");if(!el)return;const d=el.dataset;
if(d.tab){tab=d.tab;confirmKey=null;render();scrollTo(0,0);return}
if(d.act==="create"){pendingCreate=true;render();try{const r=await fetch("/api/create",{method:"POST"});if(!r.ok)throw 0;const j=await r.json();L={code:j.code,key:j.key};saveL();tab="mer";connect()}catch(x){toast("Kunde inte skapa spel")}pendingCreate=false;render();return}
if(d.act==="leave"){try{ws&&ws.close()}catch(x){}ws=null;V=null;L={};saveL();tab=null;confirmKey=null;resetEd("own");render();return}
if(d.act==="swno"){SW=null;render();return}
if(d.act==="swgo"){try{ws&&ws.close()}catch(x){}ws=null;V=null;L=SW;SW=null;saveL();tab=null;confirmKey=null;resetEd("own");connect();render();return}
if(d.act==="leaveteam"){resetEd("own");L.team=null;L.person=null;saveL();send({t:"join",team:null});render();return}
if(d.act==="popok"){$("pop").hidden=true;return}
if(d.act==="cf"){confirmKey=d.k;render();const n=document.querySelector("[data-act=nocf]"),c=n&&(n.closest(".confirm")||n.closest(".row"));c&&requestAnimationFrame(()=>c.scrollIntoView({block:"nearest"}));return}
if(d.act==="nocf"){confirmKey=null;render();return}
if(d.act==="order"){const t=me();confirmKey=null;if(send({t:"order",bar:t.cur,cnt:draftOf(t)}))sending=t.id+":"+t.leg;render();return}
if(d.restore){const s=(rd(SN())||[]).find(x=>String(x.at)===d.restore);confirmKey=null;if(s)send({t:"restore",g:s.g},"Återställt");render();return}
if(d.join){L.team=d.join;saveL();tab="bar";send({t:"join",team:d.join});render();return}
if(d.rteam){const s=(rd(SN())||[]).find(x=>String(x.at)===d.rat),t=s&&s.g.teams.find(x=>x.id===d.rteam);confirmKey=null;if(t)send({t:"restoreTeam",g:t},t.name+" är återställt");render();return}
if(d.nbars){send({t:"bars",names:V.raw.names,n:+d.nbars,final:V.raw.finalPick});return}
if(d.act==="start"||d.act==="unstart"){confirmKey=null;send({t:d.act},d.act==="start"?"Spelet är startat":"Starten är avbruten");render();return}
if(d.madd){touched[d.madd]=1;ME[d.madd].push("");render();const n=$(d.madd+"-m"+(ME[d.madd].length-1));n&&n.focus();return}
if(d.mdel){touched[d.mdel]=1;ME[d.mdel].splice(+d.mi,1);render();return}
if(d.dd){const t=me(),n=draftOf(t)[+d.dd]+(+d.d),had=confirmKey;if(n<0||n>60)return;setDraft(t,+d.dd,n);confirmKey=null;had?render():paintDraft();return}
if(d.hb){hostBar=+d.hb;render();return}
if(d.hc){send({t:"cnt",team:d.hc,bar:hostBar,i:+d.i,d:+d.d});return}
if(d.redraw){send({t:"redraw",team:d.redraw,bar:hostBar});return}
if(d.ov){send({t:"ovrStep",team:d.ov,bar:hostBar,d:+d.d});return}
if(d.setdone){send({t:"setDone",team:d.setdone,bar:hostBar});return}
if(d.resetbar){confirmKey=null;send({t:"resetBar",team:d.resetbar,bar:hostBar});return}
if(d.resetteam){confirmKey=null;send({t:"resetTeam",team:d.resetteam});return}
if(d.act==="resetAll"){confirmKey=null;send({t:"resetAll"});return}
if(d.act==="clearTeams"){confirmKey=null;send({t:"clearTeams"});return}
if(d.reopen){send({t:"reopen",team:d.reopen,bar:hostBar});return}
if(d.del){send({t:"delTeam",team:d.del});confirmKey=null;return}
if(d.copy){try{await navigator.clipboard.writeText(d.copy);toast("Kopierat")}catch(x){toast("Kunde inte kopiera")}}});
document.addEventListener("submit",e=>{e.preventDefault();const f=e.target;f.querySelectorAll("input[id]").forEach(i=>delete dirty[i.id]);
if(f.id==="joinf"){const c=$("codein").value.trim().toUpperCase();if(!/^[A-Z0-9]{6}$/.test(c)){toast("Koden har 6 tecken");return}L={code:c};saveL();connect();render();return}
if(f.id==="newteam"){const name=$("tn").value.trim(),members=ME.new.map(x=>x.trim()).filter(Boolean);if(!name)return;if(!members.length){toast("Skriv minst ett namn");return}if(!send({t:"createTeam",name,members})){dirty.tn=name;return}$("tn").value="";resetEd("new");document.activeElement.blur();render();return}
if(f.dataset.bars){const a=ME.bars.map(x=>x.trim()),old=V.raw.names;if(!a.every(Boolean)){toast("Varje bar behöver ett namn");return}
if(new Set(a.map(x=>x.toLowerCase())).size!==a.length){toast("Två barer har samma namn");return}
const fn=V.raw.finalPick==null?-1:a.indexOf(old[V.raw.finalPick]);if(!send({t:"bars",names:a,final:fn<0?null:fn,n:V.bars===old.length?a.length:Math.min(V.bars,a.length)},"Barerna är sparade"))return;resetEd("bars");document.activeElement.blur();render();return}
if(f.dataset.members){const k=f.dataset.members,members=ME[k].map(x=>x.trim()).filter(Boolean);if(!members.length){toast("Skriv minst ett namn");return}if(!send({t:"members",team:f.dataset.team,members},"Sparat"))return;resetEd(k);document.activeElement.blur();return}
if(f.dataset.rename){send({t:"rename",team:f.dataset.rename,name:f.n.value});f.n.blur();return}
if(f.dataset.size){send({t:"setSize",team:f.dataset.size,size:+f.s.value});f.s.blur();return}});
document.addEventListener("input",e=>{const el=e.target,d=el.dataset;if(d.mk&&ME[d.mk]){const first=d.mk==="bars"&&!touched.bars;touched[d.mk]=1;if(first)setTimeout(render);ME[d.mk][+d.mi]=el.value}else if(el.id&&el.type!=="checkbox")dirty[el.id]=el.value});
document.addEventListener("change",e=>{const el=e.target,d=el.dataset;
if(el.id==="reveal"){send({t:"reveal",on:el.checked});return}
if(d.kr){send({t:"kreativ",team:d.kr,bar:hostBar,on:el.checked});return}
if(d.final){const v=el.value;send({t:"final",bar:v===""?null:+v},V.started?"Sista baren är ändrad":null);return}
if(d.ovr){send({t:"ovr",team:d.ovr,bar:hostBar,v:+el.value||0})}});
const openSet=new Set();
document.addEventListener("toggle",e=>{const s=e.target;if(s.matches&&s.matches("details.tc")){const k=s.querySelector("summary b")?.textContent;if(k)s.open?openSet.add(k):openSet.delete(k)}},true);
new MutationObserver(()=>{document.querySelectorAll("details.tc").forEach(x=>{const k=x.querySelector("summary b")?.textContent;if(k&&openSet.has(k)&&!x.open)x.open=true})}).observe($("app"),{childList:true});
render();connect();
}
