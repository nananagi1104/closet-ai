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

// --- Image Feature Extraction & Smart Outfit AI ---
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
  if (l < 0.16) return 'ブラック';
  if (l > 0.86 && s < 0.22) return 'ホワイト';
  if (s < 0.16) return l > 0.52 ? 'ライトグレー' : 'グレー';
  if (h >= 18 && h < 45 && l < 0.55) return 'ブラウン';
  if (h >= 35 && h < 65 && l >= 0.55) return 'ベージュ';
  if (h < 20 || h >= 340) return l > 0.72 ? 'ピンク' : 'レッド';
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
        const size = 36;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let rSum = 0, gSum = 0, bSum = 0, count = 0;
        let satSum = 0, brightSum = 0;
        const colorBuckets = new Map();

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 128) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // 白背景の余白が多すぎるピクセルを少し抑える
          if (r > 246 && g > 246 && b > 246) continue;

          rSum += r;
          gSum += g;
          bSum += b;
          const { h, s, l } = rgbToHsl(r, g, b);
          satSum += s;
          brightSum += l;
          const cName = classifyColorFromHsl(h, s, l);
          colorBuckets.set(cName, (colorBuckets.get(cName) || 0) + 1);
          count++;
        }

        if (count === 0) return resolve(fallback);

        const brightness = brightSum / count;
        const saturation = satSum / count;
        let topColor = '';
        let topCount = 0;
        for (const [k, v] of colorBuckets.entries()) {
          if (v > topCount) {
            topCount = v;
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

function scorePiece(piece, { mood, occasion, weather, tempC }) {
  let score = 50;
  const v = piece.visual || {};
  const vibes = v.vibeScores || {};
  const bright = v.brightness ?? 0.55;
  const colorText = `${piece.name || ''} ${piece.effectiveColor || ''}`;

  if (mood !== 'おまかせ' && vibes[mood] !== undefined) {
    score += vibes[mood] * 30;
  } else {
    score += 12;
  }

  if (occasion === 'きれいめ・お仕事' || occasion === 'デート') {
    score += (vibes['きれいめ'] || 0.5) * 14 + (vibes['大人っぽく'] || 0.5) * 10;
  } else if (occasion === '大学・通学' || occasion === '友達と遊ぶ') {
    score += (vibes['カジュアル'] || 0.5) * 14 + (vibes['リラックス'] || 0.5) * 8;
  } else if (occasion === 'カフェ・お出かけ') {
    score += (vibes['ガーリー'] || 0.5) * 10 + (vibes['きれいめ'] || 0.5) * 10;
  } else if (occasion === 'アルバイト') {
    score += (vibes['カジュアル'] || 0.5) * 12 + (vibes['リラックス'] || 0.5) * 12;
  }

  if (weather === '雨') {
    if (['ブラック', 'ネイビー', 'グレー', 'ダーク'].some(c => colorText.includes(c))) score += 14;
    if (piece.category === 'アウター' || piece.category === 'シューズ') score += 8;
  } else if (weather === '寒い') {
    if (piece.category === 'アウター') score += 18;
    if (['ブラウン', 'ベージュ', 'レッド', 'ブラック', 'ネイビー'].some(c => colorText.includes(c))) score += 8;
  } else if (weather === '晴れ') {
    if (bright > 0.55) score += 12;
  }

  if (tempC !== null) {
    if (tempC <= 12 && piece.category === 'アウター') score += 12;
    if (tempC >= 22 && piece.category === 'アウター') score -= 12;
  }

  // わずかなランダム性で毎回同じ固定解になりすぎないようにする
  score += Math.random() * 8;
  return score;
}

function buildOutfitReasons(outfit, { mood, occasion, weather, tempC }) {
  const reasons = [];
  const colors = outfit.map(x => x.effectiveColor).filter(Boolean);
  const uniqueColors = [...new Set(colors)];

  if (uniqueColors.length > 0) {
    reasons.push(`画像から抽出した色味（${uniqueColors.slice(0, 3).join('・')}）のトーンを揃えて組んだよ。`);
  }

  const avgBright = outfit.reduce((acc, x) => acc + (x.visual?.brightness ?? 0.55), 0) / Math.max(1, outfit.length);
  if (weather === '雨') {
    reasons.push(`「雨」に合わせて汚れが目立ちにくい色や動きやすいバランスを意識したよ。`);
  } else if (weather === '寒い' || (tempC !== null && tempC <= 12)) {
    reasons.push(`${tempC !== null ? `現在の気温（${tempC}°）や` : ''}「寒い」条件に合わせて重ね着・防寒バランスを優先したよ。`);
  } else if (avgBright >= 0.6) {
    reasons.push(`画像の明るさを活かして、${weather}の日に映える軽やかな印象にまとめたよ。`);
  } else {
    reasons.push(`「${occasion}」と「${mood}」の雰囲気に合うアイテム同士を組み合わせたよ。`);
  }

  return reasons;
}

let lastOutfitSignature = '';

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
  if (l < 0.16) return 'ブラック';
  if (l > 0.86 && s < 0.22) return 'ホワイト';
  if (s < 0.16) return l > 0.52 ? 'ライトグレー' : 'グレー';
  if (h >= 18 && h < 45 && l < 0.55) return 'ブラウン';
  if (h >= 35 && h < 65 && l >= 0.55) return 'ベージュ';
  if (h < 20 || h >= 340) return l > 0.72 ? 'ピンク' : 'レッド';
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
        const size = 36;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let rSum = 0, gSum = 0, bSum = 0, count = 0;
        let satSum = 0, brightSum = 0;
        const colorBuckets = new Map();

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 128) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          if (r > 246 && g > 246 && b > 246) continue;

          rSum += r;
          gSum += g;
          bSum += b;
          const { h, s, l } = rgbToHsl(r, g, b);
          satSum += s;
          brightSum += l;
          const cName = classifyColorFromHsl(h, s, l);
          colorBuckets.set(cName, (colorBuckets.get(cName) || 0) + 1);
          count++;
        }

        if (count === 0) return resolve(fallback);

        const brightness = brightSum / count;
        const saturation = satSum / count;
        let topColor = '';
        let topCount = 0;
        for (const [k, v] of colorBuckets.entries()) {
          if (v > topCount) {
            topCount = v;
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

let lastOutfitSignature = '';

$('#generate-outfit').addEventListener('click', async () => {
  const result = $('#outfit-result');
  if (!items.length) {
    result.innerHTML = '<div class="result-placeholder"><span>＋</span><h2>まずは服を登録しよう</h2><p>My Closetに服を追加すると、AIコーデ提案できるよ。</p><button class="primary-button" id="go-add-from-ai">アイテムを追加</button></div>';
    $('#go-add-from-ai').addEventListener('click', () => {
      switchView('closet');
      openAdd();
    });
    return;
  }

  result.innerHTML = '<div class="result-placeholder"><span>✧</span><h2>画像を解析してセットアップを組んでいます...</h2><p>上下の色味・明るさ・天気や気分に合う組み合わせを計算中。</p></div>';

  const mood = $('#mood').value;
  const occasion = $('#occasion').value;
  const weather = $('#weather').value;
  const tempC = parseCurrentTempFromPill();

  const analyzed = await enrichItemsWithVisualFeatures(items);
  const ctx = { mood, occasion, weather, tempC };

  const tops = analyzed.filter(x => x.category === 'トップス');
  const bottoms = analyzed.filter(x => x.category === 'ボトムス');
  const dresses = analyzed.filter(x => x.category === 'ワンピース');

  let bestTop = null;
  let bestBottom = null;
  let bestDress = null;
  let setupKind = '単品・ワンピ軸スタイル';

  if (tops.length && bottoms.length) {
    const candidates = [];
    for (const t of tops) {
      for (const b of bottoms) {
        candidates.push({
          top: t,
          bottom: b,
          kind: detectSetupKind(t, b),
          pairScore: scoreTopBottomPair(t, b, ctx)
        });
      }
    }
    candidates.sort((a, b) => b.pairScore - a.pairScore);
    const pool = candidates.slice(0, Math.min(3, candidates.length));
    const picked = pool[Math.floor(Math.random() * pool.length)];
    bestTop = picked.top;
    bestBottom = picked.bottom;
    setupKind = picked.kind;
  } else if (dresses.length) {
    const sortedDresses = [...dresses].sort((a, b) => scoreAccessory(b, ctx) - scoreAccessory(a, ctx));
    bestDress = sortedDresses[0];
    setupKind = 'ワンピース・セットアップ風スタイル';
  }

  const usedIds = new Set([bestTop?.id, bestBottom?.id, bestDress?.id].filter(Boolean));
  const pickByCategory = (cat) => {
    const list = analyzed.filter(x => x.category === cat && !usedIds.has(x.id));
    if (!list.length) return null;
    list.sort((a, b) => scoreAccessory(b, ctx) - scoreAccessory(a, ctx));
    const chosen = list[0];
    usedIds.add(chosen.id);
    return chosen;
  };

  const needOuter = weather === '寒い' || (tempC !== null && tempC <= 14) || Math.random() < 0.45;
  const outer = needOuter ? pickByCategory('アウター') : null;
  const shoes = pickByCategory('シューズ');
  const bag = pickByCategory('バッグ');

  let chosen = bestDress
    ? [bestDress, outer, shoes, bag].filter(Boolean)
    : [bestTop, bestBottom, outer, shoes, bag].filter(Boolean);

  if (chosen.length === 0) {
    chosen = [...analyzed].sort((a, b) => scoreAccessory(b, ctx) - scoreAccessory(a, ctx)).slice(0, Math.min(2, analyzed.length));
  }

  const sig = chosen.map(x => x.id).join(',');
  if (sig === lastOutfitSignature && analyzed.length > 2 && tops.length && bottoms.length) {
    const altTop = tops[Math.floor(Math.random() * tops.length)];
    const altBottom = bottoms[Math.floor(Math.random() * bottoms.length)];
    if (altTop.id !== bestTop?.id || altBottom.id !== bestBottom?.id) {
      bestTop = altTop;
      bestBottom = altBottom;
      setupKind = detectSetupKind(bestTop, bestBottom);
      chosen = [bestTop, bestBottom, outer, shoes, bag].filter(Boolean);
    }
  }
  lastOutfitSignature = chosen.map(x => x.id).join(',');

  currentOutfit = chosen;
  renderDressupDoll(currentOutfit);
  const reasons = buildOutfitReasons(currentOutfit, setupKind, ctx);
  const tempBadge = tempC !== null ? `（気温 ${tempC}°）` : '';

  result.innerHTML = `
    <div class="generated-outfit">
      <p class="eyebrow">AI STYLING SUGGESTION ・ ${escapeHTML(setupKind)}</p>
      <h2>${escapeHTML(occasion)}におすすめのコーデ</h2>
      <p>${escapeHTML(mood)} ・ ${escapeHTML(weather)}${escapeHTML(tempBadge)}の日に</p>
      <div class="outfit-items">
        ${currentOutfit.map(it => `
          <div class="outfit-piece">
            <img src="${it.image}" alt="${escapeHTML(it.name)}">
            <strong>${escapeHTML(it.name)}</strong>
            <small style="display:block;opacity:0.72;font-size:11px;">${escapeHTML(it.category)} / 抽出色: ${escapeHTML(it.effectiveColor)}</small>
          </div>
        `).join('')}
      </div>
      <div style="margin-top:12px;padding:10px 12px;border-radius:10px;background:#faf9f7;font-size:12px;line-height:1.6;">
        <strong>AIのセレクト理由（${escapeHTML(setupKind)}）</strong>
        <ul style="margin:4px 0 0 18px;padding:0;">
          ${reasons.map(r => `<li>${escapeHTML(r)}</li>`).join('')}
        </ul>
      </div>
      <button class="primary-button save-outfit" id="save-outfit" style="margin-top:14px;">このコーデをカレンダーに保存</button>
    </div>
  `;

  $('#save-outfit').addEventListener('click', () => {
    const key = dateKey(new Date());
    plans[key] = {
      note: `コーデ（${setupKind}）：${currentOutfit.map(x => x.name).join('・')}`,
      itemId: currentOutfit[0].id
    };
    write('closet-ai-plans', plans);
    alert('今日のカレンダーにコーデメモを保存したよ！');
  });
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
// --- Virtual Dress-Up Doll ---
let dollMannequinMode = false;
const hiddenDollCategories = new Set();

function applyDollStyle() {
  const torso = $('#doll-torso');
  const legL = $('#doll-legs-l');
  const legR = $('#doll-legs-r');
  const btn = $('#toggle-doll-style');
  if (!torso || !legL || !legR) return;

  if (dollMannequinMode) {
    torso.setAttribute('fill', '#c8c2ba');
    legL.setAttribute('fill', '#bdb7af');
    legR.setAttribute('fill', '#bdb7af');
    if (btn) btn.textContent = 'ドール：マネキン風';
  } else {
    torso.setAttribute('fill', '#dfd7ce');
    legL.setAttribute('fill', '#d8cec3');
    legR.setAttribute('fill', '#d8cec3');
    if (btn) btn.textContent = 'ドール：ソフト風';
  }
}

$('#toggle-doll-style')?.addEventListener('click', () => {
  dollMannequinMode = !dollMannequinMode;
  applyDollStyle();
});

function getLayerSlotStyle(category, index) {
  switch (category) {
    case 'アウター':
      return {
        top: '76px',
        left: '50%',
        transform: 'translateX(-50%)',
        width: '128px',
        height: '116px',
        zIndex: 4
      };
    case 'トップス':
      return {
        top: '88px',
        left: '50%',
        transform: 'translateX(-50%)',
        width: '108px',
        height: '96px',
        zIndex: 3
      };
    case 'ワンピース':
      return {
        top: '90px',
        left: '50%',
        transform: 'translateX(-50%)',
        width: '116px',
        height: '168px',
        zIndex: 3
      };
    case 'ボトムス':
      return {
        top: '176px',
        left: '50%',
        transform: 'translateX(-50%)',
        width: '114px',
        height: '112px',
        zIndex: 2
      };
    case 'バッグ':
      return {
        top: '132px',
        right: '14px',
        width: '68px',
        height: '68px',
        zIndex: 5
      };
    case 'シューズ':
      return {
        bottom: '12px',
        left: '50%',
        transform: 'translateX(-50%)',
        width: '124px',
        height: '54px',
        zIndex: 2
      };
    default:
      return {
        top: `${96 + index * 34}px`,
        left: '16px',
        width: '62px',
        height: '62px',
        zIndex: 3
      };
  }
}

function renderDressupDoll(outfitList = []) {
  const layersEl = $('#doll-layers');
  const togglesEl = $('#doll-layer-toggles');
  const hintEl = $('#doll-hint');
  if (!layersEl) return;

  const list = Array.isArray(outfitList) ? outfitList : [];
  layersEl.innerHTML = '';

  if (!list.length) {
    if (togglesEl) togglesEl.innerHTML = '';
    if (hintEl) hintEl.textContent = 'コーデを提案すると、選んだ服がドールにパッと着せられるよ。';
    return;
  }

  list.forEach((item, idx) => {
    if (hiddenDollCategories.has(item.category)) return;
    const slot = getLayerSlotStyle(item.category, idx);
    const card = document.createElement('div');
    card.title = `${item.category}：${item.name}`;
    card.style.position = 'absolute';
    card.style.borderRadius = '10px';
    card.style.overflow = 'hidden';
    card.style.border = '2px solid rgba(255,255,255,0.92)';
    card.style.boxShadow = '0 6px 14px rgba(0,0,0,0.12)';
    card.style.background = '#fff';
    card.style.transition = 'transform 0.2s ease, opacity 0.2s ease';

    Object.assign(card.style, slot);

    const img = document.createElement('img');
    img.src = item.image;
    img.alt = item.name;
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    img.style.display = 'block';

    const tag = document.createElement('span');
    tag.textContent = item.category;
    tag.style.position = 'absolute';
    tag.style.bottom = '2px';
    tag.style.left = '2px';
    tag.style.padding = '1px 5px';
    tag.style.borderRadius = '6px';
    tag.style.fontSize = '9px';
    tag.style.background = 'rgba(24,24,24,0.72)';
    tag.style.color = '#fff';

    card.appendChild(img);
    card.appendChild(tag);
    layersEl.appendChild(card);
  });

  if (togglesEl) {
    togglesEl.innerHTML = list.map(item => {
      const active = !hiddenDollCategories.has(item.category);
      return `<button type="button" class="secondary-button" data-doll-toggle="${escapeHTML(item.category)}" style="padding:4px 8px;font-size:11px;opacity:${active ? '1' : '0.45'};">${active ? '✓ ' : ''}${escapeHTML(item.category)}</button>`;
    }).join('');

    togglesEl.querySelectorAll('[data-doll-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.dollToggle;
        if (hiddenDollCategories.has(cat)) {
          hiddenDollCategories.delete(cat);
        } else {
          hiddenDollCategories.add(cat);
        }
        renderDressupDoll(currentOutfit);
      });
    });
  }

  if (hintEl) {
    hintEl.textContent = '各カテゴリーボタンを押すと、着せる/脱がせるを切り替えられるよ。';
  }
}

applyDollStyle();