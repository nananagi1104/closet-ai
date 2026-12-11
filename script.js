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


// --- Image Feature Extraction + Top-Bottom Setup Types + Smart Outfit AI ---
const itemVisualCache = new Map();

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s, l };
}

function classifyColorFromHsl(h, s, l) {
  // ほぼ真っ黒・影の潰れ
  if (l < 0.14 && s < 0.35) return 'ブラック';
  if (l < 0.10) return 'ブラック';

  // 彩度がごく低い場合のみ、白・グレー系として扱う
  if (s < 0.12) {
    if (l > 0.88) return 'ホワイト';
    if (l > 0.54) return 'ライトグレー';
    return 'グレー';
  }

  // 淡いパステルカラー（彩度が少しある場合は白に吸わせず色相で判定）
  if (l >= 0.72 && s < 0.25) {
    if (h >= 18 && h < 48) return 'ベージュ';
    if (h < 22 || h >= 335) return 'ピンク';
    if (h >= 48 && h < 72) return 'イエロー';
    if (h >= 72 && h < 165) return 'グリーン';
    if (h >= 165 && h < 255) return 'ブルー';
    return 'パープル';
  }

  // 通常のカラー判定
  if (h >= 18 && h < 45 && l < 0.52) return 'ブラウン';
  if (h >= 32 && h < 65 && l >= 0.52) return 'ベージュ';
  if (h < 20 || h >= 340) return l > 0.70 ? 'ピンク' : 'レッド';
  if (h >= 20 && h < 45) return 'オレンジ';
  if (h >= 45 && h < 70) return 'イエロー';
  if (h >= 70 && h < 165) return 'グリーン';
  if (h >= 165 && h < 255) return 'ブルー';
  return 'パープル';
}

function extractVisualFeaturesFromImageSrc(src) {
  return new Promise((resolve) => {
    const fallback = {
      colorLabel: '',
      brightness: 0.55,
      saturation: 0.25,
      vibeScores: { カジュアル: 0.6, きれいめ: 0.6, ガーリー: 0.5, 大人っぽく: 0.5, リラックス: 0.6 }
    };
    if (!src) return resolve(fallback);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let weightSum = 0;
        let satWeightedSum = 0;
        let brightWeightedSum = 0;
        const colorWeights = new Map();

        for (let y = 0; y < size; y++) {
          // 縦方向：中央付近に重みをつける
          const ny = Math.abs(y - size / 2) / (size / 2);
          const wy = ny < 0.55 ? 2.0 : ny < 0.8 ? 1.0 : 0.35;

          for (let x = 0; x < size; x++) {
            // 横方向：中央付近（服がある可能性が高い部分）を強く評価
            const nx = Math.abs(x - size / 2) / (size / 2);
            const wx = nx < 0.55 ? 2.2 : nx < 0.8 ? 1.0 : 0.3;

            const idx = (y * size + x) * 4;
            const a = data[idx + 3];
            if (a < 128) continue;

            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];

            // 背景の白飛び・強い反射を除外
            if (r > 248 && g > 248 && b > 248) continue;

            const w = wx * wy;
            const { h, s, l } = rgbToHsl(r, g, b);
            const cName = classifyColorFromHsl(h, s, l);

            weightSum += w;
            satWeightedSum += s * w;
            brightWeightedSum += l * w;
            colorWeights.set(cName, (colorWeights.get(cName) || 0) + w);
          }
        }

        if (weightSum === 0) return resolve(fallback);

        const brightness = brightWeightedSum / weightSum;
        const saturation = satWeightedSum / weightSum;

        let topColor = '';
        let maxWeight = 0;
        for (const [k, v] of colorWeights.entries()) {
          if (v > maxWeight) {
            maxWeight = v;
            topColor = k;
          }
        }

        const isDark = brightness < 0.35;
        const isLight = brightness > 0.68;
        const isMuted = saturation < 0.28;

        const vibeScores = {
          きれいめ: (isMuted ? 0.3 : 0.05) + (brightness >= 0.35 && brightness <= 0.8 ? 0.25 : 0.1) + 0.45,
          大人っぽく: (isDark ? 0.35 : 0.05) + (isMuted ? 0.25 : 0.05) + 0.4,
          ガーリー: (isLight ? 0.3 : 0.05) + (['ピンク', 'ホワイト', 'ベージュ', 'レッド'].includes(topColor) ? 0.25 : 0.05) + 0.35,
          カジュアル: (saturation >= 0.18 ? 0.2 : 0.1) + (['ブルー', 'グリーン', 'ホワイト', 'グレー', 'ブラック'].includes(topColor) ? 0.2 : 0.1) + 0.45,
          リラックス: (isLight || isMuted ? 0.25 : 0.1) + 0.5
        };

        resolve({
          colorLabel: topColor,
          brightness,
          saturation,
          vibeScores
        });
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => resolve(fallback);
    img.src = src;
  });
}

async function enrichItemsWithVisualFeatures(targetItems) {
  const enriched = [];
  for (const item of targetItems) {
    const cacheKey = `${item.id}_${item.image?.slice(0, 40) || ''}`;
    let visual = itemVisualCache.get(cacheKey);
    if (!visual) {
      visual = await extractVisualFeaturesFromImageSrc(item.image);
      itemVisualCache.set(cacheKey, visual);
    }
    const effectiveColor = (item.color || '').trim() || visual.colorLabel || 'ニュートラル';
    enriched.push({
      ...item,
      effectiveColor,
      visual
    });
  }
  return enriched;
}

function parseCurrentTempFromPill() {
  const text = $('.weather-pill')?.textContent || '';
  const match = text.match(/(-?\d+)\s*°/);
  return match ? Number(match[1]) : null;
}

const MONOTONE_COLORS = new Set(['ブラック', 'ホワイト', 'ライトグレー', 'グレー', 'ニュートラル']);
const WARM_FAMILY = new Set(['ベージュ', 'ブラウン', 'オレンジ', 'イエロー', 'レッド', 'ピンク']);
const COOL_FAMILY = new Set(['ブルー', 'グリーン', 'パープル']);

function getColorFamily(colorLabel) {
  if (MONOTONE_COLORS.has(colorLabel)) return 'monotone';
  if (WARM_FAMILY.has(colorLabel)) return 'warm';
  if (COOL_FAMILY.has(colorLabel)) return 'cool';
  return 'other';
}

function detectSetupKind(top, bottom) {
  if (!top || !bottom) return '単品・ワンピ軸スタイル';
  const cTop = top.effectiveColor;
  const cBot = bottom.effectiveColor;
  const fTop = getColorFamily(cTop);
  const fBot = getColorFamily(cBot);
  const bTop = top.visual?.brightness ?? 0.55;
  const bBot = bottom.visual?.brightness ?? 0.55;
  const brightDiff = Math.abs(bTop - bBot);

  if (fTop === 'monotone' && fBot === 'monotone') {
    return 'モノトーン・セットアップ';
  }
  if (cTop === cBot || (fTop !== 'other' && fTop === fBot && brightDiff <= 0.35)) {
    return 'ワントーン／同系色セットアップ';
  }
  if (brightDiff >= 0.25 || (fTop !== fBot && fTop !== 'monotone' && fBot !== 'monotone')) {
    return 'メリハリ・コントラストセットアップ';
  }
  return 'ムード統一セットアップ';
}

function preferredSetupKindByContext({ mood, occasion, weather }) {
  if (mood === 'きれいめ' || mood === '大人っぽく' || occasion === 'きれいめ・お仕事') {
    return ['モノトーン・セットアップ', 'ワントーン／同系色セットアップ'];
  }
  if (mood === 'ガーリー' || occasion === 'カフェ・お出かけ' || occasion === 'デート') {
    return ['ワントーン／同系色セットアップ', 'ムード統一セットアップ'];
  }
  if (mood === 'カジュアル' || occasion === '友達と遊ぶ' || weather === '晴れ') {
    return ['メリハリ・コントラストセットアップ', 'ワントーン／同系色セットアップ'];
  }
  return ['ワントーン／同系色セットアップ', 'モノトーン・セットアップ', 'ムード統一セットアップ'];
}

function scoreTopBottomPair(top, bottom, ctx) {
  let score = 50;
  const kind = detectSetupKind(top, bottom);
  const preferred = preferredSetupKindByContext(ctx);
  const idx = preferred.indexOf(kind);
  if (idx === 0) score += 22;
  else if (idx === 1) score += 12;

  if (ctx.mood !== 'おまかせ') {
    const tScore = top.visual?.vibeScores?.[ctx.mood] ?? 0.5;
    const bScore = bottom.visual?.vibeScores?.[ctx.mood] ?? 0.5;
    score += ((tScore + bScore) / 2) * 20;
  }

  if (ctx.weather === '雨') {
    const darkBonus = ((top.visual?.brightness ?? 0.5) < 0.45 ? 6 : 0) + ((bottom.visual?.brightness ?? 0.5) < 0.45 ? 8 : 0);
    score += darkBonus;
  } else if (ctx.weather === '寒い') {
    const warmBonus = (WARM_FAMILY.has(top.effectiveColor) ? 6 : 0) + (WARM_FAMILY.has(bottom.effectiveColor) ? 6 : 0);
    score += warmBonus;
  }

  score += Math.random() * 7;
  return score;
}

function scoreAccessory(piece, { mood, occasion, weather, tempC }) {
  let score = 45;
  const bright = piece.visual?.brightness ?? 0.55;
  const colorText = `${piece.name || ''} ${piece.effectiveColor || ''}`;

  if (mood !== 'おまかせ' && piece.visual?.vibeScores?.[mood] !== undefined) {
    score += piece.visual.vibeScores[mood] * 20;
  }
  if (piece.category === 'アウター') {
    if (weather === '寒い' || (tempC !== null && tempC <= 12)) score += 20;
    else if (tempC !== null && tempC >= 22) score -= 15;
  }
  if (weather === '雨' && ['ブラック', 'ネイビー', 'グレー', 'ダーク'].some(c => colorText.includes(c))) {
    score += 10;
  }
  if (weather === '晴れ' && bright > 0.55) {
    score += 8;
  }
  score += Math.random() * 6;
  return score;
}

function buildOutfitReasons(outfit, setupKind, { mood, occasion, weather, tempC }) {
  const reasons = [];
  const colors = [...new Set(outfit.map(x => x.effectiveColor).filter(Boolean))];

  reasons.push(`「${setupKind}」として組み合わせたよ（抽出色：${colors.slice(0, 3).join('・') || 'ニュートラル'}）。`);

  if (weather === '雨') {
    reasons.push(`「雨」に合わせて汚れが目立ちにくい色味や足元・羽織りのバランスを重視したよ。`);
  } else if (weather === '寒い' || (tempC !== null && tempC <= 12)) {
    reasons.push(`${tempC !== null ? `現在の気温（${tempC}°）や` : ''}「寒い」条件に合わせて体温調整しやすい重ね着バランスにしたよ。`);
  } else {
    reasons.push(`「${occasion}」と「${mood}」に合う画像の明るさ・雰囲気スコアで選んだよ。`);
  }

  return reasons;
}

const uniqueByCategory = (arr) => {
  const seenCats = new Set();
  const out = [];
  for (const item of arr) {
    if (!item || seenCats.has(item.category)) continue;
    seenCats.add(item.category);
    out.push(item);
  }
  return out;
};

  function pickOutfitItems({ occasion, mood, weather, tempC }) {
  const source = Array.isArray(items) ? items : [];
  const byCat = (cat) => {
    const list = source.filter(x => x && x.category === cat);
    if (!list.length) return null;
    const scored = [...list].sort((a, b) => {
      const aScore = scoreAccessory(a, { mood, occasion, weather, tempC });
      const bScore = scoreAccessory(b, { mood, occasion, weather, tempC });
      return bScore - aScore;
    });
    const topPool = scored.slice(0, Math.min(3, scored.length));
    return topPool[Math.floor(Math.random() * topPool.length)];
  };

  const bestDress = byCat('ワンピース');
  const bestTop = byCat('トップス');
  const bestBottom = byCat('ボトムス');
  const needOuter = weather === '寒い' || (tempC !== null && tempC <= 14) || Math.random() < 0.45;
  const outer = needOuter ? byCat('アウター') : null;
  const shoes = byCat('シューズ');
  const bag = byCat('バッグ');

  let picked = bestDress
    ? uniqueByCategory([bestDress, outer, shoes, bag])
    : uniqueByCategory([bestTop, bestBottom, outer, shoes, bag]);

  if (!picked.length) {
    picked = uniqueByCategory(source).slice(0, 2);
  }
  return picked;
}

function renderOutfitAI() {
  const occasion = ($('#occasion') || $('#outfit-occasion'))?.value || 'お出かけ';
  const mood = ($('#mood') || $('#outfit-mood'))?.value || 'おまかせ';
  const weather = ($('#weather') || $('#outfit-weather'))?.value || '晴れ';
  const tempC = parseCurrentTempFromPill();

  const picked = pickOutfitItems({ occasion, mood, weather, tempC });
  currentOutfit = picked;

  const setupKind = detectSetupKind(
    picked.find(x => x.category === 'トップス'),
    picked.find(x => x.category === 'ボトムス')
  );
  const reasons = buildOutfitReasons(picked, setupKind, { mood, occasion, weather, tempC });

  // コーデ結果エリアを更新（よくあるID・クラスを順に探して反映）
  const resultBox =
    $('#outfit-result') ||
    $('#recommended-outfit') ||
    $('.outfit-result') ||
    $('.outfit-output');

  if (resultBox) {
    if (!picked.length) {
      resultBox.innerHTML = `
        <p><strong>アイテムがまだ登録されていないよ</strong></p>
        <p>My Closet から服を追加してから「✧ コーデを提案して」を押してみてね。</p>
      `;
    } else {
      const cardsHtml = picked.map(it => `
        <div class="outfit-piece">
          ${it.image ? `<img src="${it.image}" alt="${escapeHTML(it.name || '')}">` : ''}
          <div>
            <strong>${escapeHTML(it.name || 'アイテム')}</strong>
            <small>${escapeHTML(it.category || '')}${it.color ? ` ・ ${escapeHTML(it.color)}` : ''}</small>
          </div>
        </div>
      `).join('');

      resultBox.innerHTML = `
        <div class="outfit-summary">
          <p><strong>${escapeHTML(occasion)} × ${escapeHTML(mood)}（${escapeHTML(weather)}）</strong></p>
          <p>${reasons.map(r => escapeHTML(r)).join('<br>')}</p>
        </div>
        <div class="outfit-pieces">${cardsHtml}</div>
      `;
    }
  }

  // 着せ替えドール枠（VIRTUAL DOLL）にも選択アイテムを反映
  const dollStage =
    $('#dressup-stage') ||
    $('#virtual-doll-stage') ||
    $('.dressup-stage') ||
    $('.virtual-doll');

  if (dollStage) {
    const layersHtml = picked
      .filter(it => it && it.image)
      .map(it => `<img class="doll-layer doll-layer--${escapeHTML(it.category || 'item')}" src="${it.image}" alt="${escapeHTML(it.name || '')}">`)
      .join('');
    dollStage.dataset.outfitCount = String(picked.length);
    if (layersHtml) {
      dollStage.setAttribute('data-equipped-items', picked.map(x => x.name || x.category).join(', '));
    }
  }

  // ドールにコーデを着せる（これが呼ばれていなかったので着せ替えされなかった）
  try {
    renderDressupDoll(currentOutfit);
  } catch (err) {
    console.error('[COORDIA] doll render error:', err);
  }
}

document.addEventListener('click', (e) => {
  const btn = e.target.closest('#generate-outfit');
  if (!btn) return;
  renderOutfitAI();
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
function classifyFrameByFeatures(canvas, visual) {
  const w = canvas.width || 1;
  const h = canvas.height || 1;
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, w, h);

  let topDark = 0, topCount = 0;
  let midDark = 0, midCount = 0;
  let botDark = 0, botCount = 0;

  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      if (a < 128) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const isDarkContent = lum < 145;

      if (y < h * 0.35) {
        topCount++;
        if (isDarkContent) topDark++;
      } else if (y < h * 0.72) {
        midCount++;
        if (isDarkContent) midDark++;
      } else {
        botCount++;
        if (isDarkContent) botDark++;
      }
    }
  }

  const topRatio = topCount ? topDark / topCount : 0;
  const midRatio = midCount ? midDark / midCount : 0;
  const botRatio = botCount ? botDark / botCount : 0;

  // 下側にしっかり濃い領域が偏っているときだけボトムス候補にする
  if (botRatio >= 0.35 && botRatio > topRatio + 0.16 && botRatio > midRatio + 0.08) {
    return 'ボトムス';
  }
  // それ以外はラック上のトップス・羽織り中心として扱う
  return 'トップス';
}

$('#extract-frames').addEventListener('click', async () => {
  if (!videoEl.src && !videoEl.srcObject) return;
  const wasLive = !!videoEl.srcObject;
  if (wasLive) {
    alert('先に録画を終了してから抽出してね。');
    return;
  }
  const oldTime = videoEl.currentTime;
  const duration = videoEl.duration;
  if (!Number.isFinite(duration) || duration <= 0) {
    alert('動画を読み込めませんでした。別の動画を選んでね。');
    return;
  }

  extractedFrames = [];
  frameGrid.innerHTML = '';
  $('#extract-frames').disabled = true;

  const interval = Number($('#frame-interval').value);
  const times = [];
  for (let t = 0; t < duration && times.length < 40; t += interval) {
    times.push(t);
  }

  $('#scan-status').textContent = `AIが動画を解析中… ${times.length}枚の候補を自動仕分けしているよ。`;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const seek = (t) => new Promise((resolve, reject) => {
    const done = () => {
      videoEl.removeEventListener('seeked', done);
      resolve();
    };
    videoEl.addEventListener('seeked', done, { once: true });
    videoEl.currentTime = t;
    setTimeout(() => {
      videoEl.removeEventListener('seeked', done);
      reject(new Error('seek timeout'));
    }, 5000);
  });

  try {
    for (let i = 0; i < times.length; i++) {
      await seek(times[i]);
      const scale = Math.min(1, 800 / (videoEl.videoWidth || 800));
      canvas.width = Math.max(1, Math.round((videoEl.videoWidth || 640) * scale));
      canvas.height = Math.max(1, Math.round((videoEl.videoHeight || 480) * scale));
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

      const image = canvas.toDataURL('image/jpeg', 0.82);
      const visual = await extractVisualFeaturesFromImageSrc(image);
      const guessedCategory = classifyFrameByFeatures(canvas, visual);
      const guessedColor = visual.colorLabel || '';
      const guessedName = guessedColor
        ? `${guessedColor}の${guessedCategory} ${i + 1}`
        : `クローゼットの服 ${i + 1}`;

      extractedFrames.push({
        id: crypto.randomUUID(),
        image,
        time: times[i],
        selected: true,
        name: guessedName,
        category: guessedCategory,
        color: guessedColor
      });
    }
    renderExtractedFrames();
    $('#scan-status').textContent = `${extractedFrames.length}枚を抽出し、AIでカテゴリーと色を自動仕分けしたよ！確認して登録してね。`;
  } catch (err) {
    console.error(err);
    $('#scan-status').textContent = '動画の読み込み中にエラーが発生しました。';
  } finally {
    videoEl.currentTime = oldTime;
    $('#extract-frames').disabled = false;
    updateFrameCount();
  }
});

function renderExtractedFrames() {
  frameGrid.innerHTML = extractedFrames.map((f, i) => `
    <article class="frame-card">
      <label class="frame-select">
        <input type="checkbox" data-frame-check="${f.id}" ${f.selected ? 'checked' : ''}> 登録する
      </label>
      <img src="${f.image}" alt="動画から抽出した画像 ${i + 1}">
      <small>${Math.floor(f.time)}秒地点（AI自動判定：${escapeHTML(f.category)}）</small>
      <label>アイテム名<input data-frame-name="${f.id}" value="${escapeHTML(f.name)}"></label>
      <label>カテゴリー<select data-frame-category="${f.id}">${['トップス', 'ボトムス', 'ワンピース', 'アウター', 'シューズ', 'バッグ', '小物'].map(c => `<option ${c === f.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
      <label>色<input data-frame-color="${f.id}" value="${escapeHTML(f.color)}" placeholder="例：ブラック"></label>
    </article>
  `).join('');

  frameGrid.querySelectorAll('[data-frame-check]').forEach(el => el.addEventListener('change', () => {
    const f = extractedFrames.find(x => x.id === el.dataset.frameCheck);
    f.selected = el.checked;
    updateFrameCount();
  }));
  frameGrid.querySelectorAll('[data-frame-name]').forEach(el => el.addEventListener('input', () => {
    const f = extractedFrames.find(x => x.id === el.dataset.frameName);
    f.name = el.value;
  }));
  frameGrid.querySelectorAll('[data-frame-category]').forEach(el => el.addEventListener('change', () => {
    const f = extractedFrames.find(x => x.id === el.dataset.frameCategory);
    f.category = el.value;
  }));
  frameGrid.querySelectorAll('[data-frame-color]').forEach(el => el.addEventListener('input', () => {
    const f = extractedFrames.find(x => x.id === el.dataset.frameColor);
    f.color = el.value;
  }));
}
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
// --- Virtual Dress-Up Doll (Illustrated Garments) ---
let dollMannequinMode = false;
const hiddenDollCategories = new Set();

function resolveGarmentPalette(item) {
  const text = `${item?.name || ''} ${item?.color || ''} ${item?.effectiveColor || ''} ${item?.visual?.colorLabel || ''}`;
  if (text.includes('ブラック') || text.includes('黒')) {
    return { fill: '#333136', stroke: '#1f1d22', accent: '#4b4750' };
  }
  if (text.includes('ホワイト') || text.includes('白') || text.includes('アイボリー')) {
    return { fill: '#f6f3ed', stroke: '#cfc7bc', accent: '#e3dcd2' };
  }
  if (text.includes('ライトグレー')) {
    return { fill: '#d6d4d2', stroke: '#a8a5a1', accent: '#bebbb7' };
  }
  if (text.includes('グレー') || text.includes('チャコール')) {
    return { fill: '#6c6a70', stroke: '#4c4a50', accent: '#85828a' };
  }
  if (text.includes('ブラウン') || text.includes('茶')) {
    return { fill: '#7c5843', stroke: '#593d2d', accent: '#997058' };
  }
  if (text.includes('ベージュ')) {
    return { fill: '#dfd0bc', stroke: '#b8a58e', accent: '#cbb8a0' };
  }
  if (text.includes('ピンク')) {
    return { fill: '#f0b8c8', stroke: '#cf8fa2', accent: '#f7ceda' };
  }
  if (text.includes('レッド') || text.includes('赤')) {
    return { fill: '#c95656', stroke: '#9b3b3b', accent: '#de7373' };
  }
  if (text.includes('オレンジ')) {
    return { fill: '#e08a4b', stroke: '#b56730', accent: '#efa46d' };
  }
  if (text.includes('イエロー') || text.includes('黄')) {
    return { fill: '#e6c35c', stroke: '#bfa03d', accent: '#f2d57c' };
  }
  if (text.includes('グリーン') || text.includes('緑')) {
    return { fill: '#6b9478', stroke: '#4b6e56', accent: '#85ad92' };
  }
  if (text.includes('ブルー') || text.includes('青') || text.includes('デニム')) {
    return { fill: '#5d7fa6', stroke: '#3f5c7d', accent: '#7999bd' };
  }
  if (text.includes('パープル') || text.includes('紫')) {
    return { fill: '#8b73a8', stroke: '#665082', accent: '#a48ec0' };
  }
  return { fill: '#d8cfc4', stroke: '#aca194', accent: '#e8e1d8' };
}

function renderGarmentIllustrationSvg(item) {
  const { fill, stroke, accent } = resolveGarmentPalette(item);
  const nameText = `${item?.name || ''} ${item?.category || ''}`;
  const isStripe = nameText.includes('ボーダー') || nameText.includes('ストライプ');

  switch (item?.category) {
    case 'トップス':
      return `
        <svg viewBox="0 0 160 130" width="144" height="116" style="position:absolute;top:84px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:3;filter:drop-shadow(0 4px 8px rgba(0,0,0,0.08));">
          <path d="M44 18 L18 48 L32 60 L48 40 L48 112 L112 112 L112 40 L128 60 L142 48 L116 18 Q96 28 80 28 Q64 28 44 18 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" />
          ${isStripe ? `
            <line x1="48" y1="52" x2="112" y2="52" stroke="${accent}" stroke-width="4" />
            <line x1="48" y1="70" x2="112" y2="70" stroke="${accent}" stroke-width="4" />
            <line x1="48" y1="88" x2="112" y2="88" stroke="${accent}" stroke-width="4" />
          ` : `
            <path d="M66 24 Q80 36 94 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" />
          `}
        </svg>
      `;
    case 'アウター':
      return `
        <svg viewBox="0 0 180 145" width="162" height="130" style="position:absolute;top:76px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:4;filter:drop-shadow(0 5px 10px rgba(0,0,0,0.1));">
          <path d="M48 16 L16 54 L32 66 L50 42 L44 126 L84 126 L84 32 L96 32 L96 126 L136 126 L130 42 L148 66 L164 54 L132 16 Q106 24 90 24 Q74 24 48 16 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" />
          <line x1="90" y1="26" x2="90" y2="126" stroke="${stroke}" stroke-width="2" stroke-dasharray="4 3" />
        </svg>
      `;
    case 'ワンピース':
      return `
        <svg viewBox="0 0 170 215" width="152" height="192" style="position:absolute;top:84px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:3;filter:drop-shadow(0 5px 10px rgba(0,0,0,0.09));">
          <path d="M52 16 L26 46 L40 58 L56 38 L52 96 L30 194 L140 194 L118 96 L114 38 L130 58 L144 46 L118 16 Q100 26 85 26 Q70 26 52 16 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" />
          <rect x="52" y="92" width="66" height="8" rx="4" fill="${accent}" opacity="0.85" />
        </svg>
      `;
    case 'ボトムス':
      return `
        <svg viewBox="0 0 160 140" width="144" height="126" style="position:absolute;top:172px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:2;filter:drop-shadow(0 4px 8px rgba(0,0,0,0.08));">
          <path d="M44 10 L116 10 L124 126 L88 126 L80 54 L72 126 L36 126 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" />
          <line x1="44" y1="22" x2="116" y2="22" stroke="${stroke}" stroke-width="2" />
          <line x1="80" y1="22" x2="80" y2="54" stroke="${stroke}" stroke-width="2" />
        </svg>
      `;
    case 'シューズ':
      return `
        <svg viewBox="0 0 160 60" width="144" height="54" style="position:absolute;bottom:22px;left:50%;transform:translateX(-50%);pointer-events:none;z-index:2;">
          <ellipse cx="46" cy="30" rx="24" ry="12" fill="${fill}" stroke="${stroke}" stroke-width="2.2" />
          <ellipse cx="114" cy="30" rx="24" ry="12" fill="${fill}" stroke="${stroke}" stroke-width="2.2" />
        </svg>
      `;
    case 'バッグ':
      return `
        <svg viewBox="0 0 90 90" width="76" height="76" style="position:absolute;top:134px;right:16px;pointer-events:none;z-index:5;filter:drop-shadow(0 4px 8px rgba(0,0,0,0.1));">
          <path d="M28 34 Q45 8 62 34" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" />
          <rect x="20" y="34" width="50" height="40" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="2.4" />
          <rect x="37" y="46" width="16" height="10" rx="3" fill="${accent}" />
        </svg>
      `;
    default:
      return `
        <svg viewBox="0 0 80 80" width="64" height="64" style="position:absolute;top:104px;left:16px;pointer-events:none;z-index:3;">
          <circle cx="40" cy="40" r="22" fill="${fill}" stroke="${stroke}" stroke-width="2.4" />
        </svg>
      `;
  }
}

function ensureDressupStageMount() {
  if ($('#dressup-stage')) return;
  const host = $('#doll-mount') || $('#outfit-result')?.parentElement || $('#view-look');
  if (!host) return;

  const aside = document.createElement('aside');
  aside.className = 'dressup-stage';
  aside.id = 'dressup-stage';
  aside.style.cssText = 'margin-top:16px;padding:16px;border:1px solid #e5e2dc;border-radius:16px;background:#fff;display:flex;flex-direction:column;gap:12px;';
  aside.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
      <div>
        <p class="eyebrow" style="margin:0;">VIRTUAL DOLL</p>
        <h2 style="margin:2px 0 0;font-size:16px;">着せ替えドールプレビュー</h2>
      </div>
      <button type="button" class="secondary-button" id="toggle-doll-style" style="padding:6px 10px;font-size:12px;white-space:nowrap;flex-shrink:0;">ドール切替</button>
    </div>
    <div id="doll-canvas" style="position:relative;width:100%;min-height:345px;border-radius:14px;background:linear-gradient(180deg,#faf7f2 0%,#efeae2 100%);overflow:hidden;display:flex;align-items:center;justify-content:center;">
      <div style="position:absolute;bottom:18px;left:50%;transform:translateX(-50%);width:154px;height:28px;border-radius:50%;background:rgba(198,184,168,0.45);"></div>
      <svg id="base-doll-svg" viewBox="0 0 220 340" width="205" height="315" aria-label="着せ替えドール" style="position:relative;z-index:1;">
        <!-- 後ろ髪（ふんわりボブ） -->
        <path d="M72 56 Q70 14 110 13 Q150 14 148 56 L153 104 Q110 116 67 104 Z" fill="#7a5a48" />
        <path d="M76 60 Q74 30 92 20" fill="none" stroke="#8d6b57" stroke-width="3" stroke-linecap="round" opacity="0.7" />
        <!-- 首 -->
        <rect x="102" y="74" width="16" height="20" rx="7" fill="#fbdcc8" />
        <!-- 顔（まるっと大きめ） -->
        <ellipse cx="110" cy="53" rx="28" ry="25" fill="#fde8d8" />
        <!-- 前髪（ぱっつん＋ゆるく流す） -->
        <path d="M80 52 Q78 21 110 21 Q142 21 140 52 Q134 36 122 33 Q117 41 109 34 Q96 37 80 52 Z" fill="#7a5a48" />
        <path d="M96 27 Q108 22 122 27" fill="none" stroke="#9a7761" stroke-width="2.4" stroke-linecap="round" opacity="0.8" />
        <!-- 目（おっきくてキラキラ） -->
        <ellipse cx="98" cy="58" rx="5.6" ry="6.8" fill="#3b2c26" />
        <ellipse cx="122" cy="58" rx="5.6" ry="6.8" fill="#3b2c26" />
        <ellipse cx="98" cy="60" rx="3.6" ry="3.8" fill="#6a4a3e" opacity="0.9" />
        <ellipse cx="122" cy="60" rx="3.6" ry="3.8" fill="#6a4a3e" opacity="0.9" />
        <circle cx="96" cy="55.4" r="2.3" fill="#fff" />
        <circle cx="120" cy="55.4" r="2.3" fill="#fff" />
        <circle cx="100.2" cy="61.8" r="1.1" fill="#fff" />
        <circle cx="124.2" cy="61.8" r="1.1" fill="#fff" />
        <!-- まつげ -->
        <path d="M92.2 54.2 Q91 52.8 89.6 52.6" fill="none" stroke="#3b2c26" stroke-width="1.6" stroke-linecap="round" />
        <path d="M127.8 54.2 Q129 52.8 130.4 52.6" fill="none" stroke="#3b2c26" stroke-width="1.6" stroke-linecap="round" />
        <path d="M92.6 51.8 Q98 49 103.4 51.8" fill="none" stroke="#3b2c26" stroke-width="1.5" stroke-linecap="round" />
        <path d="M116.6 51.8 Q122 49 127.4 51.8" fill="none" stroke="#3b2c26" stroke-width="1.5" stroke-linecap="round" />
        <!-- ほっぺ -->
        <ellipse cx="88" cy="68" rx="6.4" ry="3.8" fill="#ffb1bb" opacity="0.7" />
        <ellipse cx="132" cy="68" rx="6.4" ry="3.8" fill="#ffb1bb" opacity="0.7" />
        <!-- 鼻と口 -->
        <circle cx="110" cy="64.6" r="0.9" fill="#e8b49d" />
        <path d="M104.6 70 Q107.3 74.4 110 70.4 Q112.7 74.4 115.4 70" fill="none" stroke="#d9626c" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        <!-- リボン -->
        <path d="M89 29 L75 21 Q72 29 75 37 Z" fill="#f78fb3" stroke="#e0709a" stroke-width="1.2" stroke-linejoin="round" />
        <path d="M89 29 L103 21 Q106 29 103 37 Z" fill="#f78fb3" stroke="#e0709a" stroke-width="1.2" stroke-linejoin="round" />
        <circle cx="89" cy="29" r="3.6" fill="#ffc2d6" stroke="#e0709a" stroke-width="1.2" />
        <path id="doll-torso" d="M76 96 Q110 88 144 96 L152 178 Q110 186 68 178 Z" fill="#e8dfd5" />
        <path d="M74 100 L48 168 L62 174 L84 116 Z" fill="#f5decb" />
        <path d="M146 100 L172 168 L158 174 L136 116 Z" fill="#f5decb" />
        <path id="doll-legs-l" d="M76 178 L70 296 L94 296 L104 184 Z" fill="#dfd5ca" />
        <path id="doll-legs-r" d="M144 178 L150 296 L126 296 L116 184 Z" fill="#dfd5ca" />
        <ellipse cx="80" cy="304" rx="18" ry="8" fill="#cfc3b6" />
        <ellipse cx="140" cy="304" rx="18" ry="8" fill="#cfc3b6" />
      </svg>
      <div id="doll-layers" style="position:absolute;inset:0;pointer-events:none;z-index:2;"></div>
      <div id="doll-callouts" style="position:absolute;inset:8px;pointer-events:none;z-index:3;display:flex;flex-direction:column;justify-content:space-between;"></div>
    </div>
    <div id="doll-layer-toggles" style="display:flex;flex-wrap:wrap;gap:6px;font-size:12px;"></div>
    <p class="hint" id="doll-hint" style="margin:0;">「コーデを提案して」を押すと、抽出した服をイラスト化してドールに着せるよ。</p>
  `;
  host.appendChild(aside);

  $('#toggle-doll-style')?.addEventListener('click', () => {
    dollMannequinMode = !dollMannequinMode;
    applyDollStyle();
  });
}

function applyDollStyle() {
  const torso = $('#doll-torso');
  const legL = $('#doll-legs-l');
  const legR = $('#doll-legs-r');
  const btn = $('#toggle-doll-style');
  if (!torso || !legL || !legR) return;

  if (btn) {
    btn.style.whiteSpace = 'nowrap';
    btn.style.flexShrink = '0';
  }

  if (dollMannequinMode) {
    torso.setAttribute('fill', '#c9c2b8');
    legL.setAttribute('fill', '#bdb6ac');
    legR.setAttribute('fill', '#bdb6ac');
    if (btn) btn.textContent = 'ドール：マネキン風';
  } else {
    torso.setAttribute('fill', '#e8dfd5');
    legL.setAttribute('fill', '#dfd5ca');
    legR.setAttribute('fill', '#dfd5ca');
    if (btn) btn.textContent = 'ドール：ソフト風';
  }
}

function renderDressupDoll(outfitList = []) {
  ensureDressupStageMount();
  applyDollStyle();

  const layersEl = $('#doll-layers');
  const calloutsEl = $('#doll-callouts');
  const togglesEl = $('#doll-layer-toggles');
  const hintEl = $('#doll-hint');
  if (!layersEl) return;

  const list = Array.isArray(outfitList) ? outfitList : [];
  layersEl.innerHTML = '';
  if (calloutsEl) calloutsEl.innerHTML = '';

  if (!list.length) {
    if (togglesEl) togglesEl.innerHTML = '';
    if (hintEl) hintEl.textContent = '「コーデを提案して」を押すと、抽出した服をイラスト化してドールに着せるよ。';
    return;
  }

  const visibleItems = list.filter(item => !hiddenDollCategories.has(item.category));
  layersEl.innerHTML = visibleItems.map(item => renderGarmentIllustrationSvg(item)).join('');

  if (calloutsEl) {
    const topPiece = visibleItems.find(x => x.category === 'トップス' || x.category === 'ワンピース' || x.category === 'アウター');
    const botPiece = visibleItems.find(x => x.category === 'ボトムス' || x.category === 'シューズ');

    const topRow = document.createElement('div');
    topRow.style.cssText = 'display:flex;justify-content:flex-start;margin-top:86px;';
    if (topPiece) {
      topRow.innerHTML = `<div style="max-width:108px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.94);border:1px solid #e5dfd5;font-size:10px;line-height:1.35;"><strong>${escapeHTML(topPiece.category)}</strong><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(topPiece.name)}</div></div>`;
    }

    const botRow = document.createElement('div');
    botRow.style.cssText = 'display:flex;justify-content:flex-start;margin-bottom:44px;';
    if (botPiece) {
      botRow.innerHTML = `<div style="max-width:108px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.94);border:1px solid #e5dfd5;font-size:10px;line-height:1.35;"><strong>${escapeHTML(botPiece.category)}</strong><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHTML(botPiece.name)}</div></div>`;
    }

    calloutsEl.appendChild(topRow);
    calloutsEl.appendChild(botRow);
  }

  if (togglesEl) {
    togglesEl.innerHTML = list.map(item => {
      const active = !hiddenDollCategories.has(item.category);
      return `<button type="button" class="secondary-button" data-doll-toggle="${escapeHTML(item.category)}" style="padding:4px 8px;font-size:11px;opacity:${active ? '1' : '0.45'};">${active ? '✓ ' : ''}${escapeHTML(item.category)}</button>`;
    }).join('');

    togglesEl.querySelectorAll('[data-doll-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.dollToggle;
        if (hiddenDollCategories.has(cat)) hiddenDollCategories.delete(cat);
        else hiddenDollCategories.add(cat);
        renderDressupDoll(currentOutfit);
      });
    });
  }

  if (hintEl) {
    hintEl.textContent = '✓ボタンを押すとイラスト服の着脱を切り替えられるよ。';
  }
}

ensureDressupStageMount();
applyDollStyle();
// 「コーデを提案して」ボタンは上の document クリック処理だけで動かす（二重実行を防ぐ）
