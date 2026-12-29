const $ = id => document.getElementById(id);
let synagogues = [];
let activeFilter = 'all';
const today = new Date();
$('today').textContent = new Intl.DateTimeFormat('he-IL',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(today);
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));}
function getUpcoming(){
 const now=new Date(),upcoming=[];
 synagogues.forEach(s=>Object.entries(s.prayers||{}).forEach(([type,times])=>(times||[]).forEach(time=>{
  const [hours,minutes]=time.split(':').map(Number),date=new Date();date.setHours(hours,minutes,0,0);
  if(date>=now)upcoming.push({synagogue:s,type,time,date});
 })));
 return upcoming.sort((a,b)=>a.date-b.date).slice(0,6);
}
function renderUpcoming(){
 const upcoming=getUpcoming();
 $('upcoming-list').innerHTML=upcoming.length?upcoming.map(item=>`<article class="upcoming-card"><div class="upcoming-time">${escapeHtml(item.time)}</div><div class="upcoming-info"><strong>${escapeHtml(item.synagogue.name)}</strong><span>${escapeHtml(item.synagogue.address||'רמלה')}</span><span class="upcoming-type">${escapeHtml(item.type)}</span></div></article>`).join(''):'<div class="loading-card">לא נותרו מניינים להיום לפי השעות שפורסמו.</div>';
}
function renderSynagogues(){
 const query=$('search').value.trim().toLocaleLowerCase('he');
 const filtered=synagogues.filter(s=>{
  const text=[s.name,s.address,s.nusach,s.notes].join(' ').toLocaleLowerCase('he');
  return text.includes(query)&&(activeFilter==='all'||(s.prayers?.[activeFilter]||[]).length>0);
 });
 $('result-count').textContent=`${filtered.length} בתי כנסת`;
 $('synagogue-list').innerHTML=filtered.map((s,index)=>`<article class="synagogue-card" style="animation-delay:${Math.min(index*75,525)}ms"><div class="synagogue-card-head"><h3>${escapeHtml(s.name)}</h3>${s.nusach?`<span class="nusach-tag">${escapeHtml(s.nusach)}</span>`:''}</div>${s.address?`<div class="synagogue-address">⌖ &nbsp;${escapeHtml(s.address)}</div>`:''}${['שחרית','מנחה','ערבית'].map(type=>{const times=s.prayers?.[type]||[];if(activeFilter!=='all'&&activeFilter!==type)return '';return `<div class="prayer-row"><span class="prayer-name">${type}</span><span class="prayer-times">${times.length?times.map(t=>`<span class="time-chip">${escapeHtml(t)}</span>`).join(''):'<span class="no-times">לא פורסמו שעות</span>'}</span></div>`;}).join('')}${s.notes?`<div class="synagogue-notes">${escapeHtml(s.notes)}</div>`:''}</article>`).join('');
 $('empty-state').hidden=filtered.length!==0;$('synagogue-list').hidden=filtered.length===0;
}
function renderLessons(items){
 const visible=(items||[]).filter(x=>x.title||x.teacher||x.location);
 if(!visible.length)return;
 $('lessons').hidden=false;$('lessons-nav').hidden=false;
 $('lesson-list').innerHTML=visible.map((x,i)=>`<article class="lesson-card" style="animation-delay:${i*90}ms"><div class="content-card-icon">✧</div><div class="content-card-body"><h3>${escapeHtml(x.title||'שיעור תורה')}</h3>${x.teacher?`<p><b>מוסר השיעור:</b> ${escapeHtml(x.teacher)}</p>`:''}${x.location?`<p><b>מיקום:</b> ${escapeHtml(x.location)}</p>`:''}${x.schedule?`<p><b>מתי:</b> ${escapeHtml(x.schedule)}</p>`:''}${x.details?`<p class="content-details">${escapeHtml(x.details)}</p>`:''}</div></article>`).join('');
}
function renderNotices(items,enabled){
 if(!enabled)return;
 const visible=(items||[]).filter(x=>x.title||x.body);
 if(!visible.length)return;
 $('notices').hidden=false;$('notices-nav').hidden=false;
 $('notice-list').innerHTML=visible.map((x,i)=>`<article class="notice-card" style="animation-delay:${i*90}ms"><div class="notice-mark">!</div><div class="content-card-body"><h3>${escapeHtml(x.title||'מודעה')}</h3><p>${escapeHtml(x.body||'')}</p>${x.date?`<small>${escapeHtml(x.date)}</small>`:''}</div></article>`).join('');
}
function setFilter(filter){
 activeFilter=filter;
 document.querySelectorAll('.filter-pill').forEach(button=>{const active=button.dataset.filter===filter;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
 renderSynagogues();
}
async function init(){
 try{
  const response=await fetch('data.json',{cache:'no-store'});if(!response.ok)throw new Error('Could not load data');
  const data=await response.json();synagogues=Array.isArray(data.synagogues)?data.synagogues:[];
  renderUpcoming();renderSynagogues();renderLessons(data.lessons);renderNotices(data.notices,data.settings?.noticesEnabled===true);
 }catch(error){$('upcoming-list').innerHTML='<div class="loading-card">לא הצלחנו לטעון את זמני התפילה. נסו לרענן את הדף.</div>';$('synagogue-list').innerHTML='';$('result-count').textContent='';}
}
$('search').addEventListener('input',renderSynagogues);
document.querySelectorAll('.filter-pill').forEach(button=>button.addEventListener('click',()=>setFilter(button.dataset.filter)));
$('reset-filters').addEventListener('click',()=>{$('search').value='';setFilter('all');});
document.addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){$('search').focus();event.preventDefault();}});
init();