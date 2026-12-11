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

// Bulk video import: browser-side frame extraction. AI classification is intentionally
// left behind an API boundary; this prototype never pretends a frame is AI-recognized.
const videoDialog = $('#video-dialog');
const videoEl = $('#video-preview');
const frameGrid = $('#frame-grid');
let extractedFrames = [], cameraStream = null, mediaRecorder = null, recordedChunks = [];
const stopCamera = () => { if(cameraStream){ cameraStream.getTracks().forEach(t=>t.stop()); cameraStream=null; } };
function updateFrameCount(){ const count=extractedFrames.filter(f=>f.selected).length; $('#selected-frame-count').textContent=`${count}枚選択中`; $('#register-frames').disabled=count===0; }
function openVideoImport(){ extractedFrames=[]; frameGrid.innerHTML=''; $('#scan-status').textContent='動画を選択すると、ここにプレビューが表示されるよ。'; $('#wardrobe-video').value=''; videoEl.removeAttribute('src'); videoEl.srcObject=null; $('#extract-frames').disabled=true; updateFrameCount(); videoDialog.showModal(); }
$('#open-video-import').addEventListener('click',openVideoImport);
$('#close-video').addEventListener('click',()=>{ stopCamera(); videoDialog.close(); });
$('#wardrobe-video').addEventListener('change',e=>{ const file=e.target.files[0]; if(!file)return; stopCamera(); videoEl.srcObject=null; videoEl.src=URL.createObjectURL(file); videoEl.load(); $('#extract-frames').disabled=false; $('#scan-status').textContent=`${file.name} を読み込みました。動画を確認して「動画から画像を抽出」を押してね。`; });
$('#start-camera').addEventListener('click',async()=>{ try{ stopCamera(); cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false}); videoEl.srcObject=cameraStream; videoEl.controls=false; await videoEl.play(); $('#capture-start').disabled=false; $('#scan-status').textContent='カメラを起動したよ。クローゼット全体をゆっくり映してね。'; }catch(err){ alert('カメラを起動できませんでした。ブラウザのカメラ許可を確認してね。'); } });
$('#capture-start').addEventListener('click',()=>{ if(!cameraStream)return; recordedChunks=[]; const mime=['video/webm;codecs=vp9','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t)); mediaRecorder=new MediaRecorder(cameraStream,mime?{mimeType:mime}:undefined); mediaRecorder.ondataavailable=e=>{if(e.data.size)recordedChunks.push(e.data);}; mediaRecorder.onstop=()=>{ const blob=new Blob(recordedChunks,{type:mediaRecorder.mimeType||'video/webm'}); videoEl.srcObject=null; videoEl.src=URL.createObjectURL(blob); videoEl.controls=true; videoEl.load(); $('#extract-frames').disabled=false; $('#scan-status').textContent='録画できたよ！「動画から画像を抽出」を押してね。'; stopCamera(); }; mediaRecorder.start(); $('#capture-start').disabled=true; $('#capture-stop').disabled=false; $('#scan-status').textContent='録画中…クローゼット全体を一定の速さで映してね。'; });
$('#capture-stop').addEventListener('click',()=>{ if(mediaRecorder?.state==='recording'){mediaRecorder.stop();} $('#capture-stop').disabled=true; $('#capture-start').disabled=false; });
$('#extract-frames').addEventListener('click',async()=>{ if(!videoEl.src&&!videoEl.srcObject)return; const wasLive=!!videoEl.srcObject; if(wasLive){alert('先に録画を終了してから抽出してね。');return;} const oldTime=videoEl.currentTime; const duration=videoEl.duration; if(!Number.isFinite(duration)||duration<=0){alert('動画を読み込めませんでした。別の動画を選んでね。');return;} extractedFrames=[]; frameGrid.innerHTML=''; $('#extract-frames').disabled=true; const interval=Number($('#frame-interval').value); const times=[]; for(let t=0;t<duration && times.length<40;t+=interval)times.push(t); $('#scan-status').textContent=`動画を解析中… ${times.length}枚の候補画像を作成するよ。`;
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 const seek=(t)=>new Promise((resolve,reject)=>{const done=()=>{videoEl.removeEventListener('seeked',done);resolve();};videoEl.addEventListener('seeked',done,{once:true});videoEl.currentTime=t;setTimeout(()=>{videoEl.removeEventListener('seeked',done);reject(new Error('seek timeout'));},5000);});
 try{ for(let i=0;i<times.length;i++){ await seek(times[i]); const scale=Math.min(1,1000/(videoEl.videoWidth||1000));canvas.width=Math.round(videoEl.videoWidth*scale);canvas.height=Math.round(videoEl.videoHeight*scale);ctx.drawImage(videoEl,0,0,canvas.width,canvas.height); const image=canvas.toDataURL('image/jpeg',0.82); extractedFrames.push({id:crypto.randomUUID(),image,time:times[i],selected:true,name:`クローゼットの服 ${i+1}`,category:'トップス',color:''}); } renderExtractedFrames(); $('#scan-status').textContent=`${extractedFrames.length}枚の画像を抽出したよ。服がはっきり写っている画像を選んでね。`; }catch(err){$('#scan-status').textContent='動画の読み込み中にエラーが発生しました。';}finally{videoEl.currentTime=oldTime;$('#extract-frames').disabled=false;updateFrameCount();}
});
function renderExtractedFrames(){ frameGrid.innerHTML=extractedFrames.map((f,i)=>`<article class="frame-card"><label class="frame-select"><input type="checkbox" data-frame-check="${f.id}" ${f.selected?'checked':''}> 登録する</label><img src="${f.image}" alt="動画から抽出した画像 ${i+1}"><small>${Math.floor(f.time)}秒地点</small><label>アイテム名<input data-frame-name="${f.id}" value="${escapeHTML(f.name)}"></label><label>カテゴリー<select data-frame-category="${f.id}">${['トップス','ボトムス','ワンピース','アウター','シューズ','バッグ','小物'].map(c=>`<option ${c===f.category?'selected':''}>${c}</option>`).join('')}</select></label><label>色<input data-frame-color="${f.id}" value="${escapeHTML(f.color)}" placeholder="例：ブラック"></label></article>`).join(''); frameGrid.querySelectorAll('[data-frame-check]').forEach(el=>el.addEventListener('change',()=>{const f=extractedFrames.find(x=>x.id===el.dataset.frameCheck);f.selected=el.checked;updateFrameCount();})); frameGrid.querySelectorAll('[data-frame-name]').forEach(el=>el.addEventListener('input',()=>{const f=extractedFrames.find(x=>x.id===el.dataset.frameName);f.name=el.value;})); frameGrid.querySelectorAll('[data-frame-category]').forEach(el=>el.addEventListener('change',()=>{const f=extractedFrames.find(x=>x.id===el.dataset.frameCategory);f.category=el.value;})); frameGrid.querySelectorAll('[data-frame-color]').forEach(el=>el.addEventListener('input',()=>{const f=extractedFrames.find(x=>x.id===el.dataset.frameColor);f.color=el.value;})); }
$('#register-frames').addEventListener('click',()=>{ const chosen=extractedFrames.filter(f=>f.selected); if(!chosen.length)return; const additions=chosen.map(f=>({id:crypto.randomUUID(),name:f.name.trim()||'名前未設定の服',category:f.category,color:f.color,image:f.image})); items=[...additions,...items];write('closet-ai-items',items);renderCloset();stopCamera();videoDialog.close();alert(`${additions.length}枚をクローゼットに登録したよ！`); });
videoDialog.addEventListener('close',stopCamera);

function getWeatherIcon(code) {
  if (code >= 1 && code <= 48) return "☁";
  if (code >= 51 && code <= 67) return "☂";
  if (code >= 71 && code <= 77) return "❄";
  if (code >= 80 && code <= 82) return "☂";
  if (code >= 85 && code <= 86) return "❄";
  if (code >= 95) return "☂";
  return "☀";
}

function getCurrentPositionCoords() {
  const fallback = { latitude: 35.68, longitude: 139.69, label: "東京" };
  if (!navigator.geolocation) {
    return Promise.resolve(fallback);
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          label: "現在地"
        });
      },
      () => resolve(fallback),
      { timeout: 6000, maximumAge: 600000 }
    );
  });
}

async function updateWeatherPill() {
  const pill = document.querySelector(".weather-pill");
  if (!pill) return;

  const coords = await getCurrentPositionCoords();
  try {
    const url = "https://api.open-meteo.com/v1/forecast"
      + `?latitude=${encodeURIComponent(coords.latitude)}`
      + `&longitude=${encodeURIComponent(coords.longitude)}`
      + "&current=temperature_2m,weather_code&timezone=Asia%2FTokyo";
    const res = await fetch(url);
    const data = await res.json();
    const temp = Math.round(data.current.temperature_2m);
    const icon = getWeatherIcon(data.current.weather_code);
    pill.textContent = `${icon} ${coords.label} ${temp}°`;
  } catch (e) {
    console.error("天気の取得に失敗しました", e);
    pill.textContent = coords.label;
  }
}
updateWeatherPill();
// --- Supabase Auth + Locked Birthdate + Age Gate + Upsell + Thin Ad Bar ---
const SUPABASE_URL = 'https://yjpzwuvmkdrusmwzdjyo.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Dnq3_tUR5TytTXQCdsq19g_2nryU1FE';
const NICKNAME_STORAGE_KEY = 'coordia-nickname';
const BIRTHDATE_STORAGE_KEY = 'coordia-birthdate';

const supabaseClient = window.supabase?.createClient(SUPABASE_URL, SUPABASE_KEY);
const authDialog = $('#auth-dialog');
const proDialog = $('#pro-dialog');
let authMode = 'login'; // 'login' or 'signup'
let currentUser = null;
let currentNickname = localStorage.getItem(NICKNAME_STORAGE_KEY) || '';
let currentBirthdate = localStorage.getItem(BIRTHDATE_STORAGE_KEY) || '';

const USER_ICON_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M20 21a8 8 0 0 0-16 0"></path></svg>';

function getNicknameInitial(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';

  const first = trimmed[0];
  if (/[a-zA-Z]/.test(first)) {
    return first.toUpperCase();
  }

  const kanaMap = [
    { chars: 'あいうえおぁぃぅぇぉァィゥェオヴ', initial: 'A' },
    { chars: 'かきくけこがぎぐげごカキクケコガギグゲゴ', initial: 'K' },
    { chars: 'さしすせそざじずぜぞサシスセソザジズゼゾ', initial: 'S' },
    { chars: 'たちつてとだぢづでどっタチツテトダヂヅデドッ', initial: 'T' },
    { chars: 'なにぬねのナニヌネノ', initial: 'N' },
    { chars: 'はひふへほばびぶべぼぱぴぷぺぽハヒフヘホバビブベボパピプペポ', initial: 'H' },
    { chars: 'まみむめもマミムメモ', initial: 'M' },
    { chars: 'やゆよゃゅょヤユヨャュョ', initial: 'Y' },
    { chars: 'らりるれろラリルレロ', initial: 'R' },
    { chars: 'わをんゎワヲンヮ', initial: 'W' }
  ];

  for (const group of kanaMap) {
    if (group.chars.includes(first)) {
      return group.initial;
    }
  }

  return first.toUpperCase();
}

function calcAgeFromBirthdate(birthStr) {
  if (!birthStr) return null;
  const parts = String(birthStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [year, month, day] = parts;
  const today = new Date();
  let age = today.getFullYear() - year;
  const mDiff = today.getMonth() + 1 - month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < day)) {
    age -= 1;
  }
  return age >= 0 ? age : null;
}

function syncUserMetadata(user) {
  if (!user) return;
  const meta = user.user_metadata || {};
  if (!currentNickname && meta.nickname) {
    currentNickname = String(meta.nickname);
    localStorage.setItem(NICKNAME_STORAGE_KEY, currentNickname);
  }
  if (!currentBirthdate && meta.birthdate) {
    currentBirthdate = String(meta.birthdate);
    localStorage.setItem(BIRTHDATE_STORAGE_KEY, currentBirthdate);
  }
}

function syncBirthdateInputLock() {
  const birthInput = $('#auth-birthdate');
  const noteEl = $('#age-status-note');
  if (!birthInput) return;

  const lockedBirthdate = currentBirthdate || (currentUser?.user_metadata?.birthdate || '');
  if (lockedBirthdate) {
    birthInput.value = lockedBirthdate;
    birthInput.disabled = true;
    const age = calcAgeFromBirthdate(lockedBirthdate);
    if (noteEl) {
      if (age !== null) {
        noteEl.textContent = `生年月日は登録済みのため変更できません（現在 ${age}歳 / ${age >= 18 ? '18歳以上' : '18歳未満'}）`;
      } else {
        noteEl.textContent = '生年月日は登録済みのため変更できません。';
      }
    }
  } else {
    birthInput.disabled = false;
    if (noteEl) {
      noteEl.textContent = '※生年月日を登録すると、後から変更できなくなります。';
    }
  }
}

function updateAgeFeatures(age) {
  const upsellBanner = $('#pro-upsell-banner');
  const adText = $('#ad-strip-text');
  const isAdult = age !== null && age >= 18;
  const isMinor = age !== null && age < 18;

  if (upsellBanner) {
    upsellBanner.style.display = isAdult ? 'flex' : 'none';
  }

  if (adText) {
    if (isMinor) {
      adText.textContent = '18歳未満向け表示：一般向けの安心な案内・広告枠';
    } else if (isAdult) {
      adText.textContent = 'おすすめ枠：ファッション・コーディネート関連の案内（PR）';
    } else {
      adText.textContent = 'スポンサー枠（ここに広告バナーを表示できます）';
    }
  }
}

function updateAuthUI() {
  const profileBtn = $('.profile-button');
  const sideBottom = $('.sidebar-bottom');

  const displayName = currentNickname || (currentUser?.user_metadata?.nickname) || '';
  const birthValue = currentBirthdate || (currentUser?.user_metadata?.birthdate || '');
  const ageValue = calcAgeFromBirthdate(birthValue);
  const initial = displayName
    ? getNicknameInitial(displayName)
    : (currentUser?.email ? currentUser.email.slice(0, 1).toUpperCase() : '');

  if (currentUser || displayName) {
    if (profileBtn) {
      profileBtn.textContent = initial || 'U';
      const agePart = ageValue !== null ? ` / ${ageValue}歳` : '';
      profileBtn.title = currentUser
        ? `${displayName || currentUser.email}${agePart} としてログイン中（クリックでログアウト）`
        : `ニックネーム: ${displayName}${agePart}`;
    }
    if (sideBottom) {
      const titleEl = sideBottom.querySelector('strong');
      if (titleEl && displayName) {
        titleEl.textContent = displayName;
      }

      let badge = $('#auth-status-bar');
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'auth-status-bar';
        badge.style.marginTop = '8px';
        badge.style.fontSize = '12px';
        sideBottom.parentElement.insertBefore(badge, sideBottom.nextSibling);
      }

      const parts = [];
      if (displayName) parts.push(`${displayName}（${initial}）`);
      if (ageValue !== null) parts.push(`${ageValue}歳${ageValue < 18 ? '・18歳未満' : ''}`);
      if (!parts.length && currentUser?.email) parts.push(currentUser.email);

      const logoutHtml = currentUser
        ? ' <button type="button" id="logout-btn" class="secondary-button" style="padding:4px 8px;font-size:12px;margin-left:6px;">ログアウト</button>'
        : '';

      badge.innerHTML = `<span style="opacity:0.8;">${escapeHTML(parts.join('・'))}</span>${logoutHtml}`;
      $('#logout-btn')?.addEventListener('click', async () => {
        if (!supabaseClient) return;
        await supabaseClient.auth.signOut();
      });
    }
  } else {
    if (profileBtn) {
      profileBtn.innerHTML = USER_ICON_SVG;
      profileBtn.title = 'ログイン / 新規登録';
    }
    const titleEl = sideBottom?.querySelector('strong');
    if (titleEl) titleEl.textContent = 'My wardrobe';
    const badge = $('#auth-status-bar');
    if (badge) badge.remove();
  }

  updateAgeFeatures(ageValue);
}

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === 'signup';
  const signupFields = $('#signup-profile-fields');
  const nicknameInput = $('#auth-nickname');
  const birthInput = $('#auth-birthdate');

  $('#auth-modal-title').textContent = isSignup ? '新規アカウント登録' : 'ログイン';
  $('#auth-submit').textContent = isSignup ? '登録する' : 'ログインする';
  $('#auth-message').textContent = '';
  $('#mode-login')?.classList.toggle('active', !isSignup);
  $('#mode-signup')?.classList.toggle('active', isSignup);

  if (signupFields) {
    signupFields.style.display = isSignup ? 'block' : 'none';
  }
  if (nicknameInput) {
    nicknameInput.required = isSignup;
  }
  if (birthInput) {
    birthInput.required = isSignup && !(currentBirthdate || currentUser?.user_metadata?.birthdate);
  }
  syncBirthdateInputLock();
}

function openAuthModal(mode = 'login') {
  if (!supabaseClient) {
    alert('Supabaseライブラリの読み込みに失敗しました。通信環境を確認してね。');
    return;
  }
  $('#auth-form')?.reset();
  if ($('#auth-nickname') && currentNickname) {
    $('#auth-nickname').value = currentNickname;
  }
  setAuthMode(mode);
  authDialog?.showModal();
}

$('.profile-button')?.addEventListener('click', () => {
  if (currentUser) {
    const ok = confirm(`${currentNickname || currentUser.email} からログアウトする？`);
    if (ok && supabaseClient) supabaseClient.auth.signOut();
  } else {
    openAuthModal('login');
  }
});

$('#close-auth')?.addEventListener('click', () => authDialog?.close());
$('#mode-login')?.addEventListener('click', () => setAuthMode('login'));
$('#mode-signup')?.addEventListener('click', () => setAuthMode('signup'));

$('#open-pro-modal')?.addEventListener('click', () => {
  const ageValue = calcAgeFromBirthdate(currentBirthdate || currentUser?.user_metadata?.birthdate || '');
  if (ageValue !== null && ageValue < 18) {
    alert('18歳未満の方は課金プランをご利用いただけません。');
    return;
  }
  proDialog?.showModal();
});
$('#close-pro')?.addEventListener('click', () => proDialog?.close());
$('#confirm-pro-interest')?.addEventListener('click', () => {
  alert('デモ版のため決済は行われません。気になる機能として記録したよ！');
  proDialog?.close();
});

$('#auth-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!supabaseClient) return;

  const isSignup = authMode === 'signup';
  const nickname = ($('#auth-nickname')?.value || '').trim();
  const lockedBirthdate = currentBirthdate || (currentUser?.user_metadata?.birthdate || '');
  const inputBirthdate = ($('#auth-birthdate')?.value || '').trim();
  const birthdate = lockedBirthdate || inputBirthdate;
  const email = $('#auth-email').value.trim();
  const password = $('#auth-password').value;
  const msgEl = $('#auth-message');
  const submitBtn = $('#auth-submit');

  if (isSignup && !nickname) {
    msgEl.textContent = 'ニックネームを入力してね。';
    return;
  }
  if (isSignup && !birthdate) {
    msgEl.textContent = '生年月日を入力してね（一度登録すると変更できません）。';
    return;
  }

  if (nickname) {
    currentNickname = nickname;
    localStorage.setItem(NICKNAME_STORAGE_KEY, nickname);
  }
  if (birthdate && !lockedBirthdate) {
    currentBirthdate = birthdate;
    localStorage.setItem(BIRTHDATE_STORAGE_KEY, birthdate);
  }

  const metadata = {};
  if (nickname) metadata.nickname = nickname;
  if (birthdate) metadata.birthdate = birthdate;

  msgEl.textContent = '処理中...';
  submitBtn.disabled = true;

  try {
    if (isSignup) {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin + window.location.pathname,
          data: metadata
        }
      });
      if (error) throw error;
      syncBirthdateInputLock();
      updateAuthUI();
      if (data.session) {
        msgEl.textContent = '登録してログインしたよ！';
        setTimeout(() => authDialog?.close(), 700);
      } else {
        msgEl.textContent = '確認メールを送ったよ！メール内のリンクを押してからログインしてね。';
      }
    } else {
      const { data, error } = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });
      if (error) throw error;
      syncUserMetadata(data?.user);
      syncBirthdateInputLock();
      updateAuthUI();
      msgEl.textContent = 'ログインできたよ！';
      setTimeout(() => authDialog?.close(), 600);
    }
  } catch (err) {
    msgEl.textContent = `エラー: ${err.message || '認証に失敗しました'}`;
  } finally {
    submitBtn.disabled = false;
  }
});

if (supabaseClient) {
  supabaseClient.auth.getSession().then(({ data }) => {
    currentUser = data?.session?.user || null;
    syncUserMetadata(currentUser);
    syncBirthdateInputLock();
    updateAuthUI();
  });

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user || null;
    syncUserMetadata(currentUser);
    syncBirthdateInputLock();
    updateAuthUI();
  });
} else {
  syncBirthdateInputLock();
  updateAuthUI();
}