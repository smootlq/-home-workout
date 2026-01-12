
const LS_KEY = "workout_pwa_v1";

function todayISO(d=new Date()){
  const tz = new Date(d.getTime() - d.getTimezoneOffset()*60000);
  return tz.toISOString().slice(0,10);
}
function parseISO(iso){
  const [y,m,dd] = iso.split("-").map(Number);
  return new Date(y, m-1, dd, 12, 0, 0);
}
function dayName(idx){
  return ["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"][idx];
}

const DEFAULT_PLAN_TEXT = `Day 1: Chest & Triceps
- Band Chest Press — 3×10–12
- Push-ups (normal or incline) — 3×8–12
- Band Triceps Extension — 3×12
- Chair Dips — 3×8–10

Day 2: Back & Biceps
- Pull-ups (band-assisted if needed) — 4 sets (max reps)
- Band Row — 3×10–12
- Band Biceps Curl — 3×10–12
- Top Hold (chin over bar) — 3×20–30s

Day 3: Legs & Core
- Band Squat — 4×12
- Lunges — 3×10/leg
- Glute Bridge — 3×12
- Plank — 3×30–45s

Day 4: Shoulders & Arms
- Band Shoulder Press — 3×10–12
- Band Lateral Raise — 3×12–15
- Band Biceps Curl — 3×10–12
- Band Triceps Pushdown — 3×12–15
`;

function loadState(){
  const raw = localStorage.getItem(LS_KEY);
  if(raw){ try { return JSON.parse(raw); } catch(e){} }
  return { weekStart: 6, planText: DEFAULT_PLAN_TEXT, done: {} };
}
function saveState(){ localStorage.setItem(LS_KEY, JSON.stringify(state)); }

function buildPlan(planText){
  const lines = planText.split(/\r?\n/);
  const days = [];
  let cur = null;
  for(const line of lines){
    const t = line.trim();
    if(!t) continue;
    const m = t.match(/^(Day\s*\d+)\s*:\s*(.+)$/i);
    if(m){
      if(cur) days.push(cur);
      cur = { key: m[1].replace(/\s+/g," ").trim(), title: m[2].trim(), items: [] };
      continue;
    }
    if(cur && t.startsWith("-")){
      const body = t.replace(/^-+\s*/,"").trim();
      const parts = body.split("—");
      cur.items.push({ name: (parts[0]||"").trim(), meta: (parts[1]||"").trim() });
    }
  }
  if(cur) days.push(cur);
  return days;
}

function getWorkoutForDate(dateObj){
  const plan = buildPlan(state.planText);
  if(!plan.length) return {rest:true, title:"راحة"};

  const d = new Date(dateObj);
  const weekday = d.getDay(); // 0-6
  const offset = (weekday - state.weekStart + 7) % 7; // 0..6
  if(offset >= plan.length) return {rest:true, title:"راحة"};
  return {rest:false, idx: offset, ...plan[offset]};
}

function isDone(iso){ return !!state.done?.[iso]?.done; }
function markDone(iso, workout){
  state.done[iso] = { done:true, dayKey: workout?.key||"", title: workout?.title||"", ts: Date.now() };
  saveState();
}
function undoDone(iso){ if(state.done[iso]){ delete state.done[iso]; saveState(); } }

function calcStreak(){
  let streak=0;
  let d=parseISO(todayISO());
  while(true){
    const iso=todayISO(d);
    if(isDone(iso)){ streak++; d.setDate(d.getDate()-1); }
    else break;
  }
  return streak;
}
function calcLast30(){
  const end=parseISO(todayISO());
  let doneCount=0, workoutDays=0;
  for(let i=0;i<30;i++){
    const d=new Date(end); d.setDate(end.getDate()-i);
    const iso=todayISO(d);
    const w=getWorkoutForDate(d);
    if(!w.rest) workoutDays++;
    if(isDone(iso)) doneCount++;
  }
  return {doneCount, workoutDays};
}

function monthStats(year, month0){
  const days = new Date(year, month0+1, 0).getDate();
  let doneCount=0, workoutDays=0;
  const list=[];
  for(let dd=1; dd<=days; dd++){
    const dateObj=new Date(year, month0, dd, 12);
    const iso=todayISO(dateObj);
    const w=getWorkoutForDate(dateObj);
    const done=isDone(iso);
    if(!w.rest) workoutDays++;
    if(done) doneCount++;
    list.push({iso, d:dd, weekday:dateObj.getDay(), rest:w.rest, done, title:w.rest?"راحة":w.title, key:w.key||""});
  }
  const rate = workoutDays ? Math.round((doneCount/workoutDays)*100) : 0;
  return {doneCount, workoutDays, rate, list};
}

function buildMiniCalendar(stats){
  const el=document.getElementById("miniCal");
  el.innerHTML="";
  const headers=["أحد","اثن","ثلا","أرب","خمي","جمع","سبت"];
  for(const h of headers){
    const c=document.createElement("div");
    c.className="cell";
    c.innerHTML=`<div class="d">${h}</div>`;
    c.style.opacity="0.7";
    el.appendChild(c);
  }
  const firstW=stats.list[0].weekday;
  for(let i=0;i<firstW;i++){
    const b=document.createElement("div"); b.className="cell"; b.style.opacity="0"; el.appendChild(b);
  }
  for(const day of stats.list){
    const c=document.createElement("div");
    c.className="cell"+(day.done?" done":"")+(day.rest?" rest":"");
    c.title = `${day.iso} • ${day.rest?"راحة":(day.key+" — "+day.title)}`;
    c.innerHTML=`<div class="d">${day.d}</div><div class="s">${day.done?"✅":(day.rest?"راحة":"تمرين")}</div>`;
    el.appendChild(c);
  }
}

function renderHistory(){
  const el=document.getElementById("history");
  const entries=Object.entries(state.done||{}).map(([iso,obj])=>({iso,...obj}))
    .sort((a,b)=>b.iso.localeCompare(a.iso)).slice(0,120);
  if(!entries.length){
    el.innerHTML=`<div class="muted small">ما فيه سجل لحد الآن. علّم تمارينك من صفحة “تمرين اليوم”.</div>`;
    return;
  }
  el.innerHTML = entries.map(e=>`
    <div class="hrow">
      <div class="l">
        <div class="t">✅ ${e.iso}</div>
        <div class="m">${e.dayKey ? (e.dayKey+" — "+(e.title||"")) : ""}</div>
      </div>
      <button class="btn ghost" style="max-width:120px" onclick="removeEntry('${e.iso}')">حذف</button>
    </div>
  `).join("");
}
function removeEntry(iso){ undoDone(iso); refreshAll(); }

function exportCSV(year, month0){
  const stats=monthStats(year, month0);
  const rows=[["date","status","workout_day","workout_title"]];
  for(const d of stats.list){
    rows.push([d.iso, d.done?"DONE":(d.rest?"REST":"MISSED"), d.key, d.title]);
  }
  const csv=rows.map(r=>r.map(x=>`"${(x||"").toString().replaceAll('"','""')}"`).join(",")).join("\n");
  const blob=new Blob([csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");
  a.href=url; a.download=`workout_report_${year}-${String(month0+1).padStart(2,"0")}.csv`;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

function renderToday(){
  const now=new Date();
  const iso=todayISO(now);
  document.getElementById("todayDate").textContent = `${iso} • ${dayName(now.getDay())}`;

  const w=getWorkoutForDate(now);
  const badge=document.getElementById("dayBadge");
  const title=document.getElementById("todayTitle");
  const list=document.getElementById("workoutList");
  const statusLine=document.getElementById("statusLine");
  const markBtn=document.getElementById("markDoneBtn");
  const undoBtn=document.getElementById("undoBtn");

  if(w.rest){
    badge.textContent="راحة";
    title.textContent="اليوم راحة";
    list.innerHTML=`<div class="item"><div class="name">🚶‍♂️ راحة / مشي خفيف</div><div class="meta">20–30 دقيقة + إطالات بسيطة</div></div>`;
    markBtn.disabled=true; markBtn.style.opacity="0.5";
  } else {
    badge.textContent=w.key;
    title.textContent=`تمرين اليوم: ${w.title}`;
    list.innerHTML = w.items.map(it=>`
      <div class="item">
        <div class="name">${it.name}</div>
        <div class="meta">${it.meta||""}</div>
      </div>
    `).join("");
    markBtn.disabled=false; markBtn.style.opacity="1";
  }

  if(isDone(iso)){
    statusLine.textContent="✅ مسجّل: خلصت تمرين اليوم.";
    markBtn.textContent="✅ تم تسجيله";
    markBtn.disabled=true; markBtn.style.opacity="0.6";
    undoBtn.style.display="block";
  } else {
    statusLine.textContent = w.rest ? "اليوم راحة (لا يحتاج تسجيل)." : "اضغط زر التسجيل بعد ما تخلص.";
    markBtn.textContent="✅ علّم أني خلصت التمرين";
    undoBtn.style.display="none";
  }
}

function renderKPIs(){
  document.getElementById("streakNum").textContent = calcStreak();
  const {doneCount, workoutDays} = calcLast30();
  document.getElementById("last30Done").textContent = doneCount;
  document.getElementById("last30Total").textContent = workoutDays;
}

function populateMonthYear(){
  const monthSel=document.getElementById("monthSel");
  const yearSel=document.getElementById("yearSel");
  const months=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  monthSel.innerHTML = months.map((m,i)=>`<option value="${i}">${m}</option>`).join("");
  const now=new Date();
  const y0=now.getFullYear();
  const years=[];
  for(let y=y0-3;y<=y0+1;y++) years.push(y);
  yearSel.innerHTML = years.map(y=>`<option value="${y}">${y}</option>`).join("");
  monthSel.value=now.getMonth();
  yearSel.value=now.getFullYear();
}

function renderReport(){
  const m0=Number(document.getElementById("monthSel").value);
  const y=Number(document.getElementById("yearSel").value);
  const stats=monthStats(y,m0);
  document.getElementById("mDone").textContent=stats.doneCount;
  document.getElementById("mWorkoutDays").textContent=stats.workoutDays;
  document.getElementById("mRate").textContent=`${stats.rate}%`;
  buildMiniCalendar(stats);
  renderHistory();
}

function renderSettings(){
  document.getElementById("weekStart").value = String(state.weekStart);
  document.getElementById("planEditor").value = state.planText;
}

function setTab(tabId){
  document.querySelectorAll(".panel").forEach(p=>p.classList.remove("show"));
  document.getElementById(tabId).classList.add("show");
  document.querySelectorAll(".tab").forEach(b=>b.classList.remove("active"));
  const btn=document.querySelector(`.tab[data-tab="${tabId}"]`);
  if(btn) btn.classList.add("active");
}

function refreshAll(){
  renderToday(); renderKPIs(); renderReport(); renderSettings();
}

let state=loadState();
if(!state.planText) state.planText = DEFAULT_PLAN_TEXT;
if(typeof state.weekStart !== "number") state.weekStart = 6;
if(!state.done) state.done = {};

document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click", ()=>setTab(btn.dataset.tab)));

document.getElementById("markDoneBtn").addEventListener("click", ()=>{
  const now=new Date();
  const iso=todayISO(now);
  const w=getWorkoutForDate(now);
  if(w.rest) return;
  markDone(iso,w);
  refreshAll();
});

document.getElementById("undoBtn").addEventListener("click", ()=>{
  undoDone(todayISO(new Date()));
  refreshAll();
});

document.getElementById("saveSettingsBtn").addEventListener("click", ()=>{
  state.weekStart = Number(document.getElementById("weekStart").value);
  state.planText = (document.getElementById("planEditor").value.trim() || DEFAULT_PLAN_TEXT);
  saveState();
  refreshAll();
  setTab("today");
});

document.getElementById("resetBtn").addEventListener("click", ()=>{
  if(confirm("أكيد تبي تصفير السجل؟")){
    state.done={}; saveState(); refreshAll();
  }
});

populateMonthYear();
document.getElementById("monthSel").addEventListener("change", renderReport);
document.getElementById("yearSel").addEventListener("change", renderReport);
document.getElementById("exportCsvBtn").addEventListener("click", ()=>{
  exportCSV(Number(document.getElementById("yearSel").value), Number(document.getElementById("monthSel").value));
});

refreshAll();
