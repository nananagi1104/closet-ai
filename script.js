const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
let items = read('closet-ai-items', []), inspirations = read('closet-ai-inspo', []), plans = read('closet-ai-plans', {});
let activeCategory = 'すべて', selectedDate = null, calendarDate = new Date(), currentOutfit = [];

function switchView(view) {
  $$('.view').forEach(el => el.classList.toggle('active', el.id === `view-${view}`));
  $$('[data-view]').forEach(el => el.classList.toggle('active', el.dataset.view === view));
  if (view === 'calendar') renderCalendar();
  window.scrollTo({top:0, behavior:'smooth'});
}
$$('[data-view]').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.view)));

function renderCloset() {
  const query = $('#search-items').value.trim().toLowerCase();
  const shown = items.filter(item => (activeCategory === 'すべて' || item.category === activeCategory) && `${item.name} ${item.color} ${item.category}`.toLowerCase().includes(query));
  $('#item-count').textContent = `${items.length} ITEMS`;
  $('#closet-grid').innerHTML = shown.map(item => `<article class="item-card"><button class="delete-item" data-delete-item="${item.id}" aria-label="削除">×</button><div class="item-photo"><img src="${item.image}" alt="${escapeHTML(item.name)}"></div><div class="item-info"><strong>${escapeHTML(item.name)}</strong><small>${escapeHTML(item.category)}${item.color ? ` ・ ${escapeHTML(item.color)}` : ''}</small></div></article>`).join('');
  $('#closet-empty').classList.toggle('show', items.length === 0);
  $('#closet-grid').style.display = shown.length ? 'grid' : 'none';
  if (items.length && !shown.length) $('#closet-grid').innerHTML = '<p class="hint">該当するアイテムがありません。</p>', $('#closet-grid').style.display='block';
  $$('[data-delete-item]').forEach(btn => btn.addEventListener('click', () => { items = items.filter(x => x.id !== btn.dataset.deleteItem); write('closet-ai-items', items); renderCloset(); }));
}
function escapeHTML(value='') { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
$('#category-filters').addEventListener('click', e => { const btn=e.target.closest('[data-category]'); if(!btn)return; activeCategory=btn.dataset.category; $$('.filter').forEach(x=>x.classList.toggle('active',x===btn)); renderCloset(); });
$('#search-items').addEventListener('input', renderCloset);

const addDialog = $('#add-dialog');
function openAdd(){ $('#add-form').reset(); $('#image-preview').src=''; $('.image-drop').classList.remove('has-image'); addDialog.showModal(); }
$('#open-add').addEventListener('click',openAdd); $('#empty-add').addEventListener('click',openAdd); $('#close-add').addEventListener('click',()=>addDialog.close());
$('#item-image').addEventListener('change', e => { const file=e.target.files[0]; if(!file)return; const reader=new FileReader(); reader.onload=()=>{ $('#image-preview').src=reader.result; $('.image-drop').classList.add('has-image'); }; reader.readAsDataURL(file); });
$('#add-form').addEventListener('submit', e => { e.preventDefault(); const image=$('#image-preview').src; if(!image){alert('服の写真を選択してね。');return;} items.unshift({id:crypto.randomUUID(),name:$('#item-name').value,category:$('#item-category').value,color:$('#item-color').value,image}); write('closet-ai-items',items); renderCloset(); addDialog.close(); });

function renderCalendar(){
 const y=calendarDate.getFullYear(),m=calendarDate.getMonth(); $('#calendar-month').textContent=`${y}年 ${m+1}月`;
 const first=new Date(y,m,1), start=new Date(y,m,1-first.getDay()); const weekdays=['日','月','火','水','木','金','土'];
 let html=weekdays.map(d=>`<div class="calendar-cell weekday">${d}</div>`).join('');
 for(let i=0;i<42;i++){const d=new Date(start);d.setDate(start.getDate()+i);const key=dateKey(d),plan=plans[key];const other=d.getMonth()!==m;const today=dateKey(new Date())===key;html+=`<button class="calendar-cell ${other?'other':''} ${today?'today':''}" data-date="${key}">${d.getDate()}${plan?.note?`<span class="day-note">${escapeHTML(plan.note)}</span>`:''}</button>`;}
 $('#calendar-grid').innerHTML=html;$$('[data-date]').forEach(btn=>btn.addEventListener('click',()=>openDay(btn.dataset.date)));
}
function dateKey(d){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
$('#prev-month').addEventListener('click',()=>{calendarDate.setMonth(calendarDate.getMonth()-1);renderCalendar();});$('#next-month').addEventListener('click',()=>{calendarDate.setMonth(calendarDate.getMonth()+1);renderCalendar();});$('#today-button').addEventListener('click',()=>{calendarDate=new Date();renderCalendar();});
function openDay(key){selectedDate=key;const [y,m,d]=key.split('-');$('#selected-day-title').textContent=`${Number(m)}月${Number(d)}日の予定`;$('#day-note').value=plans[key]?.note||'';$('#day-outfit').innerHTML='<option value="">コーデを選択（任意）</option>'+items.map(it=>`<option value="${it.id}">${escapeHTML(it.name)}</option>`).join('');$('#day-outfit').value=plans[key]?.itemId||'';$('#day-dialog').showModal();}
$('#close-day').addEventListener('click',()=>$('#day-dialog').close());$('#day-form').addEventListener('submit',e=>{e.preventDefault();plans[selectedDate]={note:$('#day-note').value,itemId:$('#day-outfit').value};write('closet-ai-plans',plans);$('#day-dialog').close();renderCalendar();});

$('#generate-outfit').addEventListener('click',()=>{
 const result=$('#outfit-result'); if(!items.length){result.innerHTML='<div class="result-placeholder"><span>＋</span><h2>まずは服を登録しよう</h2><p>My Closetに服を追加すると、コーデを提案できるよ。</p><button class="primary-button" id="go-add-from-ai">アイテムを追加</button></div>';$('#go-add-from-ai').addEventListener('click',()=>{switchView('closet');openAdd();});return;}
 const groups=['トップス','ボトムス','ワンピース','アウター','シューズ','バッグ'];let pool=[...items];
 const pick=(category)=>{const choices=pool.filter(x=>x.category===category);if(!choices.length)return null;const chosen=choices[Math.floor(Math.random()*choices.length)];pool=pool.filter(x=>x.id!==chosen.id);return chosen;};
 const dress=pick('ワンピース'); currentOutfit=dress?[dress,pick('アウター'),pick('シューズ')].filter(Boolean):[pick('トップス'),pick('ボトムス'),pick('アウター'),pick('シューズ')].filter(Boolean);
 if(currentOutfit.length===0)currentOutfit=[items[Math.floor(Math.random()*items.length)]];
 const mood=$('#mood').value,occasion=$('#occasion').value,weather=$('#weather').value;
 result.innerHTML=`<div class="generated-outfit"><p class="eyebrow">YOUR OUTFIT SUGGESTION</p><h2>${escapeHTML(occasion)}におすすめのコーデ</h2><p>${escapeHTML(mood)} ・ ${escapeHTML(weather)}の日に</p><div class="outfit-items">${currentOutfit.map(it=>`<div class="outfit-piece"><img src="${it.image}" alt="${escapeHTML(it.name)}"><strong>${escapeHTML(it.name)}</strong></div>`).join('')}</div><p class="hint">※現在は登録アイテムからランダムに組み合わせるデモ機能です。天気や好みを理解するAI連携は今後追加できます。</p><button class="primary-button save-outfit" id="save-outfit">このコーデをカレンダーに保存</button></div>`;
 $('#save-outfit').addEventListener('click',()=>{const key=dateKey(new Date());plans[key]={note:`コーデ：${currentOutfit.map(x=>x.name).join('・')}`,itemId:currentOutfit[0].id};write('closet-ai-plans',plans);alert('今日のカレンダーにコーデメモを保存したよ！');});
});

function renderInspo(){ $('#inspo-grid').innerHTML=inspirations.map(x=>`<article class="inspo-card"><button class="inspo-delete" data-delete-inspo="${x.id}">×</button><img src="${x.image}" alt="保存したコーデ"></article>`).join('');$('#inspo-empty').classList.toggle('show',!inspirations.length);$$('[data-delete-inspo]').forEach(btn=>btn.addEventListener('click',()=>{inspirations=inspirations.filter(x=>x.id!==btn.dataset.deleteInspo);write('closet-ai-inspo',inspirations);renderInspo();})); }
$('#inspo-upload').addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{inspirations.unshift({id:crypto.randomUUID(),image:reader.result});write('closet-ai-inspo',inspirations);renderInspo();e.target.value='';};reader.readAsDataURL(file);});
renderCloset();renderCalendar();renderInspo();

async function updateWeatherPill() {
  const pill = document.querySelector(".weather-pill");
  if (!pill) return;
  try {
    const url = "https://api.open-meteo.com/v1/forecast"
      + "?latitude=35.68&longitude=139.69"
      + "&current=temperature_2m,weather_code&timezone=Asia%2FTokyo";
    const res = await fetch(url);
    const data = await res.json();
    const temp = Math.round(data.current.temperature_2m);
    const code = data.current.weather_code;
    let icon = "☀";
    if (code >= 1 && code <= 48) icon = "☁";
    else if (code >= 51 && code <= 67) icon = "☂";
    else if (code >= 71 && code <= 77) icon = "❄";
    else if (code >= 80 && code <= 82) icon = "☂";
    else if (code >= 85 && code <= 86) icon = "❄";
    else if (code >= 95) icon = "☂";
    pill.textContent = icon + " 東京 " + temp + "°";
  } catch (e) {
    console.error("天気の取得に失敗しました", e);
  }
}
updateWeatherPill();