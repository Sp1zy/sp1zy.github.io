/* Stash v2 — private, encrypted media vault (PWA).
 *
 * Security model
 * - A random 256-bit AES-GCM data key (DEK) encrypts every file, every thumbnail and the
 *   metadata (names, albums, favorites).
 * - The DEK is wrapped with a key derived from the user's PIN (PBKDF2-SHA256, 600k iterations).
 *   Only the wrapped key, salt and settings live in localStorage; nothing readable is stored.
 * - Encrypted records live in IndexedDB on this device only. No server, no cloud copy.
 */
'use strict';

/* ================= icons ================= */
const I={
  lock:'<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  shield:'<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  play:'<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  playLine:'<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  image:'<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
  heart:'<svg class="fav" viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5C19 15.6 12 20 12 20z"/></svg>',
  heartLine:'<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9.2-9A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5C19 15.6 12 20 12 20z"/></svg>',
  trash:'<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  folder:'<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  upload:'<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
  info:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>',
  back:'<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  chev:'<svg viewBox="0 0 24 24" style="width:16px;height:16px;color:var(--faint)"><path d="M9 6l6 6-6 6"/></svg>',
  x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

/* ================= small helpers ================= */
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtSize=b=>b>1e9?(b/1e9).toFixed(1)+' GB':b>1e6?(b/1e6).toFixed(1)+' MB':Math.max(1,Math.round(b/1e3))+' KB';
const fmtTime=s=>s&&isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'';
const DAY=864e5;
const dayStart=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};
function groupLabel(t){
  const diff=Math.round((dayStart(Date.now())-dayStart(t))/DAY);
  if(diff===0)return 'Today'; if(diff===1)return 'Yesterday'; if(diff<7&&diff>0)return 'This week';
  const d=new Date(t);
  return d.toLocaleDateString('en-GB',{month:'long',year:d.getFullYear()===new Date().getFullYear()?undefined:'numeric'});
}
const longDate=t=>new Date(t).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
const clock=t=>new Date(t).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
const within=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms))]);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);

/* ================= crypto ================= */
const PIN_LEN=6, ITER=600000, MAX_FILE=750e6;
const te=new TextEncoder(), td=new TextDecoder();
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));

async function kekFrom(pin,salt,iter){
  const base=await crypto.subtle.importKey('raw',te.encode(pin),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['wrapKey','unwrapKey']);
}
async function wrapDek(pin,dek){
  const salt=rand(16),iv=rand(12);
  const wrapped=await crypto.subtle.wrapKey('raw',dek,await kekFrom(pin,salt,ITER),{name:'AES-GCM',iv});
  cfg={...cfg,salt:b64(salt),wiv:b64(iv),wrapped:b64(wrapped),iter:ITER};saveCfg();
}
async function unwrapDek(pin){
  try{
    const kek=await kekFrom(pin,unb64(cfg.salt),cfg.iter);
    return await crypto.subtle.unwrapKey('raw',unb64(cfg.wrapped),kek,{name:'AES-GCM',iv:unb64(cfg.wiv)},{name:'AES-GCM'},true,['encrypt','decrypt']);
  }catch{return null}
}
async function seal(buf,key=DEK){const iv=rand(12);return {iv,ct:await crypto.subtle.encrypt({name:'AES-GCM',iv},key,buf)}}
const unseal=rec=>crypto.subtle.decrypt({name:'AES-GCM',iv:rec.iv},DEK,rec.ct);

/* ================= storage ================= */
const LS='stash.v2';
let cfg=JSON.parse(localStorage.getItem(LS)||'null');
const saveCfg=()=>localStorage.setItem(LS,JSON.stringify(cfg));
// drop leftovers from the v1 mockup
localStorage.removeItem('stash.meta.v1'); try{indexedDB.deleteDatabase('stash')}catch{}

let dbp=null;
function db(){
  return dbp||=new Promise((res,rej)=>{const r=indexedDB.open('stash-vault',1);r.onupgradeneeded=()=>r.result.createObjectStore('blobs');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
}
const tx=(mode,fn)=>db().then(d=>new Promise((res,rej)=>{const t=d.transaction('blobs',mode);const q=fn(t.objectStore('blobs'));t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error)}));
const get=k=>tx('readonly',s=>s.get(k));
const put=(k,v)=>tx('readwrite',s=>s.put(v,k));
const del=k=>tx('readwrite',s=>s.delete(k));

let DEK=null, vault=null;           // only set while unlocked
let saveChain=Promise.resolve();
function saveVault(){
  const snap=te.encode(JSON.stringify(vault)),key=DEK;
  saveChain=saveChain.then(async()=>put('meta',await seal(snap,key))).catch(e=>{console.error(e);toast('Could not save changes')});
  return saveChain;
}
async function loadVault(){const rec=await get('meta');vault=rec?JSON.parse(td.decode(await unseal(rec))):{items:[],albums:['Private']}}

/* ================= object URLs (decrypted, in memory only) ================= */
const thumbs={};                     // id -> objectURL
const full={};                       // id -> {url, blob}
async function loadThumbs(){
  const queue=vault.items.filter(i=>i.thumb&&!thumbs[i.id]);
  const worker=async()=>{for(let it;(it=queue.shift());){
    try{const rec=await get(it.id+'.t');if(!rec||!DEK)continue;
      const url=URL.createObjectURL(new Blob([await unseal(rec)],{type:'image/jpeg'}));thumbs[it.id]=url;
      document.querySelectorAll(`img[data-t="${it.id}"]`).forEach(img=>{img.src=url;img.onload=()=>img.classList.add('ld')});
    }catch(e){console.warn('thumb',it.id,e)}}};
  await Promise.all([worker(),worker(),worker(),worker()]);
}
function forgetAll(){
  for(const k in thumbs){URL.revokeObjectURL(thumbs[k]);delete thumbs[k]}
  for(const k in full){URL.revokeObjectURL(full[k].url);delete full[k]}
}

/* ================= toast ================= */
let toastTimer;
function toast(msg,undo){
  const L=$('#layer');L.querySelector('.toast')?.remove();
  const t=document.createElement('div');t.className='toast';t.innerHTML=`<span>${esc(msg)}</span>${undo?'<button>Undo</button>':''}`;
  if(undo)t.querySelector('button').onclick=()=>{undo();t.remove()};
  L.appendChild(t);clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.remove(),undo?5000:2800);
}

/* ================= lock / setup ================= */
let pin='', firstPin=null, unlocking=false;
const keys=['1','2 ABC','3 DEF','4 GHI','5 JKL','6 MNO','7 PQRS','8 TUV','9 WXYZ','','0','del'];
$('#keypad').innerHTML=keys.map(k=>{
  if(!k)return '<span></span>';
  if(k==='del')return '<button class="key ghost" data-k="del">Delete</button>';
  const [n,l]=k.split(' ');return `<button class="key" data-k="${n}"><span>${n}<small>${l||'&nbsp;'}</small></span></button>`;
}).join('');
const drawDots=()=>[...$('#dots').children].forEach((d,i)=>d.classList.toggle('on',i<pin.length));

function lockScreen(){
  pin='';drawDots();
  const setup=!cfg;
  $('#lockMsg').textContent=setup?(firstPin?'Enter it once more':'Create a 6-digit PIN'):'Enter your PIN';
  $('#lockWarn').hidden=!setup||!!firstPin;
  $('#lockWarn').textContent='The PIN encrypts your files. There is no way to recover it, so pick one you won\'t forget.';
  $('#lockHint').textContent=setup&&firstPin?'':'';
  checkLockout();
}
let lockoutTimer;
function checkLockout(){
  clearInterval(lockoutTimer);
  const left=()=>Math.ceil(((cfg?.lockUntil||0)-Date.now())/1000);
  if(left()>0){
    $('#keypad').classList.add('off');
    const tick=()=>{const s=left();if(s<=0){clearInterval(lockoutTimer);$('#keypad').classList.remove('off');$('#lockHint').textContent='';return}
      $('#lockHint').textContent=`Too many attempts. Try again in ${s}s`};
    tick();lockoutTimer=setInterval(tick,1000);
  }else $('#keypad').classList.remove('off');
}
function shake(msg){const d=$('#dots');d.classList.add('err');if(msg)$('#lockHint').textContent=msg;setTimeout(()=>{d.classList.remove('err');pin='';drawDots()},450)}

async function press(k){
  if(unlocking)return;
  if(k==='del'){pin=pin.slice(0,-1);drawDots();return}
  if(pin.length>=PIN_LEN)return;
  pin+=k;drawDots();$('#lockHint').textContent='';
  if(pin.length<PIN_LEN)return;
  await sleep(120);
  if(!cfg){                                         // ---- first run: create the vault
    if(!firstPin){firstPin=pin;lockScreen();return}
    if(pin!==firstPin){firstPin=null;shake('PINs didn\'t match. Start again.');setTimeout(lockScreen,500);return}
    await withBusy(async()=>{
      const dek=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
      cfg={settings:{autolock:true},created:Date.now(),fails:0};
      DEK=dek;vault={items:[],albums:['Private']};
      await saveVault();await wrapDek(pin,dek);
      firstPin=null;navigator.storage?.persist?.();
      enterApp();
    });
    return;
  }
  await withBusy(async()=>{                         // ---- unlock
    const dek=await unwrapDek(pin);
    if(!dek){
      cfg.fails=(cfg.fails||0)+1;
      if(cfg.fails>=5)cfg.lockUntil=Date.now()+30e3*2**(cfg.fails-5);
      saveCfg();shake(cfg.fails>=3&&cfg.fails<5?`Wrong PIN · ${5-cfg.fails} tries before a timeout`:'Wrong PIN');checkLockout();return;
    }
    cfg.fails=0;cfg.lockUntil=0;saveCfg();
    DEK=dek;
    try{await loadVault()}catch(e){console.error(e);DEK=null;shake('Could not open the vault');return}
    enterApp();
  });
}
async function withBusy(fn){
  unlocking=true;$('#dots').classList.add('busy');$('#keypad').classList.add('off');
  await sleep(30);                                  // let the UI paint before PBKDF2
  try{await fn()}finally{unlocking=false;$('#dots').classList.remove('busy');if(!(cfg?.lockUntil>Date.now()))$('#keypad').classList.remove('off')}
}
$('#keypad').onclick=e=>{const b=e.target.closest('[data-k]');if(b)press(b.dataset.k)};

function enterApp(){
  pin='';drawDots();$('#lock').hidden=true;$('#app').hidden=false;
  state.view='lib';state.filter='all';state.album=null;state.selecting=false;state.sel.clear();
  render();loadThumbs();
}
function lock(){
  if(!DEK)return;
  closeViewer(true);closeSheet();flushDeletes();
  state.selecting=false;state.sel.clear();
  DEK=null;vault=null;forgetAll();$('#view').innerHTML='';
  $('#app').hidden=true;$('#lock').hidden=false;lockScreen();
}
$('#lockNow').onclick=lock;

// Auto-lock when the app is hidden — but not while the photo picker / share sheet is up.
let busy=0;
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'&&DEK&&cfg?.settings?.autolock&&!busy)lock();
  if(document.visibilityState==='visible'&&busy===1&&!importing)setTimeout(()=>{if(!importing)busy=0},1500);
});

document.addEventListener('keydown',e=>{
  if(!$('#lock').hidden){if(/^\d$/.test(e.key))press(e.key);else if(e.key==='Backspace')press('del');return}
  if(!$('#viewer').hidden){if(e.key==='ArrowLeft')go(-1);if(e.key==='ArrowRight')go(1);if(e.key==='Escape')closeViewer();}
  else if(e.key==='Escape')closeSheet();
});

/* ================= app state ================= */
const state={view:'lib',filter:'all',album:null,selecting:false,sel:new Set(),list:[]};
const FILTERS=[['all','All'],['photo','Photos'],['video','Videos'],['fav','Favorites']];
const LOCKED_ALBUMS=['Private'];
const items=()=>vault.items.slice().sort((a,b)=>b.date-a.date);

$('#nav').onclick=e=>{const b=e.target.closest('[data-go]');if(!b)return;state.view=b.dataset.go;state.album=null;state.selecting=false;state.sel.clear();render()};
$('#addBtn').onclick=()=>openImport();

function render(){
  if(!vault)return;
  const cur=state.view==='album'?'albums':state.view;
  document.querySelectorAll('#nav [data-go]').forEach(b=>b.dataset.go===cur?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  $('#nav').hidden=state.selecting;
  ({lib:renderLib,album:renderLib,albums:renderAlbums,settings:renderSettings})[state.view]();
}
function thumb(i){
  const u=thumbs[i.id];
  return `<img data-t="${i.id}" ${u?`src="${u}" class="ld"`:''} alt="">${!i.thumb?`<div class="ph">${i.type==='video'?I.playLine:I.image}</div>`:''}`;
}

/* ---------- library ---------- */
function renderLib(){
  const inAlbum=state.view==='album';
  let list=items();if(inAlbum)list=list.filter(i=>i.album===state.album);
  const total=list.length,f=state.filter;
  if(f==='photo'||f==='video')list=list.filter(i=>i.type===f);else if(f==='fav')list=list.filter(i=>i.fav);
  state.list=list;
  const groups=[];for(const i of list){const g=groupLabel(i.date);let G=groups.find(x=>x.label===g);if(!G)groups.push(G={label:g,items:[]});G.items.push(i)}
  const fresh=Date.now()-6e4;
  $('#view').innerHTML=`
    <div class="topbar">
      ${inAlbum?`<button class="back" data-act="back">${I.back}Albums</button><span style="flex:1"></span>`:`<h2>${state.selecting?state.sel.size+' selected':'Library'}</h2>`}
      ${total?`<button class="pill ${state.selecting?'accent':''}" data-act="select">${state.selecting?'Done':'Select'}</button>`:''}
    </div>
    ${inAlbum?`<div class="topbar" style="padding-top:0"><h2>${esc(state.album)}</h2></div>`:''}
    <div class="secure">${I.shield}${total} item${total===1?'':'s'} · encrypted on this device</div>
    ${total?`<div class="tabs">${FILTERS.map(([k,l])=>`<button class="tab" data-f="${k}" aria-pressed="${f===k}">${l}</button>`).join('')}</div>`:''}
    <div class="scroll ${state.selecting?'selecting':''}">
      ${groups.length?groups.map(g=>`<section class="group"><h3>${g.label}<span>${g.items.length}</span></h3><div class="grid">${g.items.map(i=>`
        <div class="tile ${state.sel.has(i.id)?'sel':''}" data-id="${i.id}" tabindex="0" role="button" aria-label="${i.type} ${esc(i.name)}">
          ${thumb(i)}
          ${i.type==='video'?`<div class="dur">${I.play}<span>${fmtTime(i.dur)}</span></div>`:''}
          ${i.fav?I.heart:''}${i.added>fresh?'<div class="new">NEW</div>':''}
        </div>`).join('')}</div></section>`).join('')
      :emptyState(inAlbum,f,total)}
    </div>
    ${state.selecting?`<div class="selbar"><span class="count">${state.sel.size} selected</span>
      <button data-act="bfav" aria-label="Favorite" ${state.sel.size?'':'disabled'}>${I.heartLine}</button>
      <button data-act="balbum" aria-label="Move to album" ${state.sel.size?'':'disabled'}>${I.folder}</button>
      <button data-act="bdel" aria-label="Delete" class="danger" ${state.sel.size?'':'disabled'}>${I.trash}</button></div>`:''}`;
}
function emptyState(inAlbum,f,total){
  if(total&&f!=='all')return `<div class="empty"><b>Nothing here yet</b>No ${f==='fav'?'favorites':f+'s'} ${inAlbum?'in this album':'in your vault'}.</div>`;
  return `<div class="empty"><b>${inAlbum?'This album is empty':'Your vault is empty'}</b>${inAlbum?'Import straight into this album, or open a photo and move it here.':'Import photos and videos from your gallery. They are encrypted and stored only in Stash.'}<br><button class="pill accent" data-act="import">${I.plus}Import</button></div>`;
}

$('#view').addEventListener('click',e=>{
  const t=e.target.closest('[data-f],[data-act],.tile,[data-album]');if(!t)return;
  if(t.dataset.f){state.filter=t.dataset.f;render();return}
  if(t.dataset.album!==undefined){
    const a=t.dataset.album;if(a==='__new'){newAlbum();return}
    const open=()=>{state.view='album';state.album=a;state.filter='all';render()};
    LOCKED_ALBUMS.includes(a)?confirmPin(open):open();return}
  if(t.classList.contains('tile')){
    const id=t.dataset.id;
    if(state.selecting){state.sel.has(id)?state.sel.delete(id):state.sel.add(id);render()}
    else openViewer(state.list.findIndex(i=>i.id===id));return}
  const a=t.dataset.act;
  if(a==='select'){state.selecting=!state.selecting;state.sel.clear();render()}
  else if(a==='back'){state.view='albums';render()}
  else if(a==='import')openImport();
  else if(a==='bdel')removeItems([...state.sel]);
  else if(a==='bfav'){
    const sel=vault.items.filter(i=>state.sel.has(i.id));const all=sel.every(i=>i.fav);sel.forEach(i=>i.fav=!all);saveVault();
    state.selecting=false;state.sel.clear();render();toast(all?`Removed ${sel.length} from favorites`:`Added ${sel.length} to favorites`)}
  else if(a==='balbum')pickAlbum([...state.sel],()=>{state.selecting=false;state.sel.clear()});
  else if(a==='toggle'){const k=t.dataset.k;cfg.settings[k]=!cfg.settings[k];saveCfg();t.setAttribute('aria-checked',cfg.settings[k])}
  else if(a==='persist')askPersist();
  else if(a==='pin')changePin();
  else if(a==='erase')eraseVault();
});
$('#view').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('tile')){e.preventDefault();e.target.click()}});

/* ---------- delete with undo (blobs purged after the undo window) ---------- */
const pendingDeletes=new Map();
function purge(id){pendingDeletes.delete(id);del(id).catch(()=>{});del(id+'.t').catch(()=>{});}
function flushDeletes(){for(const [id,t] of pendingDeletes){clearTimeout(t);purge(id)}}
function removeItems(ids){
  const gone=vault.items.filter(i=>ids.includes(i.id));
  vault.items=vault.items.filter(i=>!ids.includes(i.id));saveVault();
  gone.forEach(i=>pendingDeletes.set(i.id,setTimeout(()=>{purge(i.id);if(thumbs[i.id]){URL.revokeObjectURL(thumbs[i.id]);delete thumbs[i.id]}},6000)));
  state.selecting=false;state.sel.clear();render();
  toast(`Deleted ${gone.length} item${gone.length>1?'s':''}`,()=>{
    if(!vault)return;gone.forEach(i=>{clearTimeout(pendingDeletes.get(i.id));pendingDeletes.delete(i.id)});
    vault.items.push(...gone);saveVault();render();
  });
}

/* ---------- albums ---------- */
function renderAlbums(){
  const all=items();
  $('#view').innerHTML=`<div class="topbar"><h2>Albums</h2></div>
    <div class="secure">${I.shield}${vault.albums.length} album${vault.albums.length===1?'':'s'} · Private asks for your PIN</div>
    <div class="scroll"><div class="albums">
      ${vault.albums.map(a=>{const its=all.filter(i=>i.album===a);const c=its[0];const locked=LOCKED_ALBUMS.includes(a);
        return `<button class="album" data-album="${esc(a)}"><div class="cover">${c&&!locked?thumb(c):locked?I.lock:I.folder}${locked?`<div class="lk">${I.lock}</div>`:''}</div><b>${esc(a)}</b><span>${locked?'Locked':its.length+' item'+(its.length===1?'':'s')}</span></button>`}).join('')}
      <button class="album new" data-album="__new"><div class="cover">${I.plus}</div><b>New album</b><span>&nbsp;</span></button>
    </div></div>`;
}
function newAlbum(){const a=(prompt('Album name')||'').trim().slice(0,40);if(!a)return;if(!vault.albums.includes(a)){vault.albums.push(a);saveVault()}render();toast(`Created “${a}”`)}

/* ---------- settings ---------- */
async function renderSettings(){
  const all=items();const photos=all.filter(i=>i.type==='photo'),videos=all.filter(i=>i.type==='video');
  const bytes=all.reduce((s,i)=>s+i.size,0),pb=photos.reduce((s,i)=>s+i.size,0),vb=bytes-pb;
  const sw=(k,t,s)=>`<div class="row"><div class="t">${t}<small>${s}</small></div><button class="switch" role="switch" data-act="toggle" data-k="${k}" aria-checked="${!!cfg.settings[k]}" aria-label="${t}"></button></div>`;
  $('#view').innerHTML=`<div class="topbar"><h2>Settings</h2></div>
    <div class="scroll">
      <div class="list-h">Storage</div>
      <div class="list"><div class="row" style="display:block">
        <div style="display:flex;justify-content:space-between"><span>${fmtSize(bytes)} in vault</span><span class="v">${all.length} items</span></div>
        <div class="meter"><i style="width:${pb/bytes*100||0}%;background:var(--accent)"></i><i style="width:${vb/bytes*100||0}%;background:var(--ok)"></i></div>
        <div style="display:flex;gap:16px;margin-top:8px;font-size:13px;color:var(--muted)"><span><b style="color:var(--accent)">●</b> Photos ${photos.length}</span><span><b style="color:var(--ok)">●</b> Videos ${videos.length}</span></div>
        <div id="quota" style="margin-top:8px;font-size:13px;color:var(--muted)"></div>
      </div>
      <button class="row" data-act="persist" id="persistRow"><div class="t">Protect from automatic cleanup<small id="persistSub">Checking…</small></div>${I.chev}</button>
      </div>
      <div class="list-h">Security</div>
      <div class="list">
        ${sw('autolock','Lock when leaving the app','Locks as soon as you switch apps')}
        <button class="row" data-act="pin"><div class="t">Change PIN</div>${I.chev}</button>
      </div>
      <div class="list" style="padding:14px 16px;color:var(--muted);font-size:13px;display:flex;gap:10px">${I.info}<span>Files are encrypted with your PIN and stored only on this device. Deleting the app or clearing website data deletes them, and there is no backup yet.</span></div>
      <div class="list"><button class="row danger" data-act="erase"><div class="t">Erase vault</div></button></div>
      <p class="foot">Stash v2 · AES-256-GCM · PBKDF2 ${cfg.iter.toLocaleString('en')}×</p>
    </div>`;
  try{const e=await navigator.storage?.estimate?.();if(e&&$('#quota'))$('#quota').textContent=`Device storage available to Stash: ${fmtSize(e.quota-e.usage)}`}catch{}
  try{const p=await navigator.storage?.persisted?.();if($('#persistSub'))$('#persistSub').textContent=p?'On · your browser won\'t clear Stash to free space':'Off · tap to turn on'}catch{if($('#persistSub'))$('#persistSub').textContent='Not supported in this browser'}
}
async function askPersist(){
  if(!navigator.storage?.persist){toast('Not supported in this browser');return}
  const ok=await navigator.storage.persist();toast(ok?'Stash is protected from cleanup':'The browser said no. Installing to the home screen helps.');render();
}
function changePin(){
  const sh=openSheet(`<h4>Change PIN</h4><p class="lead">Your files stay where they are. Only the key that protects them is re-locked with the new PIN.</p>
    <input class="field" id="p0" type="password" inputmode="numeric" maxlength="${PIN_LEN}" autocomplete="off" placeholder="Current PIN">
    <input class="field" id="p1" type="password" inputmode="numeric" maxlength="${PIN_LEN}" autocomplete="off" placeholder="New 6-digit PIN">
    <input class="field" id="p2" type="password" inputmode="numeric" maxlength="${PIN_LEN}" autocomplete="off" placeholder="Repeat new PIN">
    <button class="btn" id="pGo">Change PIN</button>`);
  const v=id=>sh.querySelector(id).value;
  sh.querySelector('#pGo').onclick=async()=>{
    sh.querySelectorAll('.field').forEach(f=>f.classList.remove('bad'));
    if(!/^\d{6}$/.test(v('#p1'))){sh.querySelector('#p1').classList.add('bad');toast('Use exactly 6 digits');return}
    if(v('#p1')!==v('#p2')){sh.querySelector('#p2').classList.add('bad');toast('New PINs don\'t match');return}
    const b=sh.querySelector('#pGo');b.disabled=true;b.textContent='Checking…';
    if(!await unwrapDek(v('#p0'))){sh.querySelector('#p0').classList.add('bad');b.disabled=false;b.textContent='Change PIN';toast('Current PIN is wrong');return}
    await wrapDek(v('#p1'),DEK);closeSheet();toast('PIN changed');
  };
}
async function eraseVault(){
  const n=vault.items.length;
  if(prompt(`This permanently deletes ${n} item${n===1?'':'s'} and your PIN. Type ERASE to confirm.`)!=='ERASE')return;
  flushDeletes();DEK=null;vault=null;forgetAll();
  try{(await db()).close()}catch{}
  dbp=null;await new Promise(r=>{const q=indexedDB.deleteDatabase('stash-vault');q.onsuccess=q.onerror=q.onblocked=r});
  localStorage.removeItem(LS);location.reload();
}

/* ================= viewer ================= */
let vi=0,vList=[];
function openViewer(i){
  if(i<0)return;
  vList=state.list.slice();vi=i;$('#viewer').hidden=false;$('#viewer').classList.remove('chrome-off');$('#vInfoPanel').hidden=true;
  $('#stage').innerHTML=vList.map((_,k)=>`<div class="slide" data-i="${k}"><div class="spin"></div></div>`).join('');
  syncViewer(false);
}
async function loadSlide(k){
  const it=vList[k],el=$('#stage')?.children[k];if(!it||!el||el.dataset.loaded)return;
  el.dataset.loaded='1';
  try{
    if(!full[it.id]){
      const rec=await get(it.id);if(!rec)throw new Error('missing');
      const blob=new Blob([await unseal(rec)],{type:it.mime||''});
      full[it.id]={blob,url:URL.createObjectURL(blob)};
    }
    if(!el.isConnected)return;
    const u=full[it.id].url;
    el.innerHTML=it.type==='video'?`<video src="${u}" controls playsinline preload="metadata"></video>`:`<img src="${u}" alt="">`;
    const img=el.querySelector('img');if(img)img.onerror=()=>{el.innerHTML='<div class="err">This browser can\'t display this format.<br>Use Save to open it in another app.</div>'};
  }catch(e){console.error(e);el.innerHTML='<div class="err">Could not open this file.</div>'}
}
function pruneSlides(){
  vList.forEach((it,k)=>{if(Math.abs(k-vi)>2&&full[it.id]){
    const el=$('#stage').children[k];if(el){el.innerHTML='<div class="spin"></div>';delete el.dataset.loaded}
    URL.revokeObjectURL(full[it.id].url);delete full[it.id];
  }});
}
function syncViewer(anim=true){
  const it=vList[vi];if(!it){closeViewer();return}
  const st=$('#stage');st.style.transition=anim?'':'none';st.style.transform=`translateX(${-vi*100}%)`;
  st.querySelectorAll('video').forEach(v=>{if(+v.parentElement.dataset.i!==vi)v.pause()});
  loadSlide(vi);loadSlide(vi+1);loadSlide(vi-1);pruneSlides();
  $('#vDate').textContent=groupLabel(it.date)==='Today'?'Today':longDate(it.date);
  $('#vCount').textContent=`${clock(it.date)} · ${vi+1} of ${vList.length}`;
  $('#vFav').classList.toggle('on',!!it.fav);
  $('#vPrev').disabled=vi===0;$('#vNext').disabled=vi===vList.length-1;
  if(!$('#vInfoPanel').hidden)fillInfo();
}
function go(d){const n=vi+d;if(n<0||n>=vList.length)return;vi=n;syncViewer()}
function closeViewer(silent){
  if($('#viewer').hidden)return;
  $('#viewer').hidden=true;$('#stage').innerHTML='';
  for(const k in full){URL.revokeObjectURL(full[k].url);delete full[k]}
  if(!silent)render();
}
function fillInfo(){
  const it=vList[vi];
  $('#vInfoPanel').innerHTML=`<dt>Name</dt><dd>${esc(it.name)}</dd><dt>Date</dt><dd>${longDate(it.date)}, ${clock(it.date)}</dd>
    <dt>Size</dt><dd>${fmtSize(it.size)}${it.w?` · ${it.w}×${it.h}`:''}</dd>${it.type==='video'?`<dt>Length</dt><dd>${fmtTime(it.dur)||'–'}</dd>`:''}
    <dt>Album</dt><dd>${it.album?esc(it.album):'None'}</dd><div class="enc">${I.shield}Encrypted with AES-256-GCM · not in your gallery</div>`;
}
const current=()=>vault.items.find(i=>i.id===vList[vi]?.id);
$('#vClose').onclick=()=>closeViewer();$('#vPrev').onclick=()=>go(-1);$('#vNext').onclick=()=>go(1);
$('#vInfo').onclick=()=>{const p=$('#vInfoPanel');p.hidden=!p.hidden;if(!p.hidden)fillInfo()};
$('#vFav').onclick=()=>{const it=current();it.fav=!it.fav;vList[vi]=it;saveVault();syncViewer(false);toast(it.fav?'Added to favorites':'Removed from favorites')};
$('#vAlbum').onclick=()=>pickAlbum([vList[vi].id],()=>{vList[vi]=current();if(!$('#vInfoPanel').hidden)fillInfo()});
$('#vShare').onclick=async()=>{
  const it=vList[vi];const f=full[it.id];if(!f){toast('Still opening…');return}
  const file=new File([f.blob],it.name,{type:it.mime});
  if(navigator.canShare?.({files:[file]})){
    busy++;try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')toast('Could not share')}finally{busy=Math.max(0,busy-1)}
  }else{const a=document.createElement('a');a.href=f.url;a.download=it.name;a.click();toast('Downloading a decrypted copy')}
};
$('#vDel').onclick=()=>{
  const id=vList[vi].id;const el=$('#stage').children[vi];
  vList.splice(vi,1);el.remove();[...$('#stage').children].forEach((s,k)=>s.dataset.i=k);
  if(vi>=vList.length)vi=vList.length-1;
  removeItems([id]);
  if(!vList.length)closeViewer();else{$('#viewer').hidden=false;syncViewer(false)}
};
// tap toggles chrome, horizontal drag swipes
let sx=null,moved=false;
$('#stage').addEventListener('pointerdown',e=>{if(e.target.tagName==='VIDEO')return;sx=e.clientX;moved=false});
$('#stage').addEventListener('pointermove',e=>{if(sx===null)return;const dx=e.clientX-sx;if(Math.abs(dx)>8){moved=true;$('#stage').style.transition='none';$('#stage').style.transform=`translateX(calc(${-vi*100}% + ${dx}px))`}});
const endSwipe=e=>{if(sx===null)return;const dx=e.clientX-sx;sx=null;$('#stage').style.transition='';
  if(!moved){$('#viewer').classList.toggle('chrome-off');return}
  if(dx<-60&&vi<vList.length-1)vi++;else if(dx>60&&vi>0)vi--;syncViewer()};
$('#stage').addEventListener('pointerup',endSwipe);$('#stage').addEventListener('pointercancel',endSwipe);

/* ================= sheets ================= */
function openSheet(html){
  closeSheet();const s=document.createElement('div');s.className='scrim';s.innerHTML=`<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  s.addEventListener('click',e=>{if(e.target===s&&!importing)closeSheet()});$('#layer').appendChild(s);return s.querySelector('.sheet');
}
function closeSheet(){$('#layer .scrim')?.remove()}

function pickAlbum(ids,after){
  const all=items();
  const sh=openSheet(`<h4>Move to album</h4><p class="lead">${ids.length} item${ids.length>1?'s':''}</p><div class="picklist">
    ${vault.albums.map(a=>{const c=all.find(i=>i.album===a);const locked=LOCKED_ALBUMS.includes(a);
      return `<button data-a="${esc(a)}"><div class="th">${c&&!locked?thumb(c):locked?I.lock:I.folder}</div><div><b>${esc(a)}</b><small>${all.filter(i=>i.album===a).length} items</small></div></button>`}).join('')}
    <button data-a="__none"><div class="th">${I.x}</div><div><b>No album</b><small>Remove from its album</small></div></button>
    <button data-a="__new"><div class="th">${I.plus}</div><div><b>New album…</b></div></button></div>`);
  sh.onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;let a=b.dataset.a;
    if(a==='__new'){a=(prompt('Album name')||'').trim().slice(0,40);if(!a)return;if(!vault.albums.includes(a))vault.albums.push(a)}
    vault.items.forEach(i=>{if(ids.includes(i.id))i.album=a==='__none'?null:a});saveVault();closeSheet();after&&after();render();
    toast(a==='__none'?'Removed from album':`Moved to ${a}`)};
}

function confirmPin(ok){
  const sh=openSheet(`<h4>Private album</h4><p class="lead">Enter your PIN again to open it.</p>
    <input class="field" id="pp" inputmode="numeric" maxlength="${PIN_LEN}" autocomplete="off" type="password" aria-label="PIN" placeholder="PIN">
    <button class="btn" id="ppGo">Open</button>`);
  const inp=sh.querySelector('#pp');setTimeout(()=>inp.focus(),60);
  const tryit=async()=>{inp.disabled=true;const good=!!await unwrapDek(inp.value);inp.disabled=false;
    if(good){closeSheet();ok()}else{inp.value='';inp.classList.add('bad');inp.placeholder='Wrong PIN';inp.focus()}};
  sh.querySelector('#ppGo').onclick=tryit;inp.oninput=()=>{if(inp.value.length===PIN_LEN)tryit()};
}

/* ================= import ================= */
let importAlbum=null,importing=false;
function openImport(){
  importAlbum=state.view==='album'?state.album:null;
  const sh=openSheet(`<h4>Import to Stash</h4><p class="lead">Photos and videos are encrypted and stored only inside Stash.</p>
    <button class="drop" id="drop">${I.upload}<b>Choose photos & videos</b><span>or drop files here</span></button>
    <div class="opt"><label>Add to album</label><div class="chips">
      <button class="chip" data-al="" aria-pressed="${!importAlbum}">None</button>
      ${vault.albums.map(a=>`<button class="chip" data-al="${esc(a)}" aria-pressed="${importAlbum===a}">${esc(a)}</button>`).join('')}</div></div>
    <div class="tip">${I.info}<div>After importing, <b>delete the originals from Photos</b> and empty <b>Recently Deleted</b>. A web app isn't allowed to do that for you.</div></div>`);
  sh.querySelector('#drop').onclick=()=>{busy=1;$('#file').click()};
  sh.querySelectorAll('[data-al]').forEach(c=>c.onclick=()=>{importAlbum=c.dataset.al||null;sh.querySelectorAll('[data-al]').forEach(x=>x.setAttribute('aria-pressed',x===c))});
  const d=sh.querySelector('#drop');
  d.ondragover=e=>{e.preventDefault();d.classList.add('over')};d.ondragleave=()=>d.classList.remove('over');
  d.ondrop=e=>{e.preventDefault();d.classList.remove('over');importFiles([...e.dataTransfer.files])};
}
$('#file').onchange=e=>{importFiles([...e.target.files]);e.target.value=''};
$('#file').addEventListener('cancel',()=>{busy=0});

async function makeThumb(file){
  const url=URL.createObjectURL(file);
  try{
    let src,w,h,dur;
    if(file.type.startsWith('video')){
      const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';v.src=url;v.load();
      await within(new Promise((res,rej)=>{v.onloadeddata=res;v.onerror=()=>rej(v.error)}),10000);
      dur=v.duration;v.currentTime=Math.min(0.5,(dur||1)/2);
      await within(new Promise(res=>{v.onseeked=res}),6000);
      src=v;w=v.videoWidth;h=v.videoHeight;
    }else{const img=new Image();img.src=url;await img.decode();src=img;w=img.naturalWidth;h=img.naturalHeight}
    const S=360,c=document.createElement('canvas');c.width=c.height=S;const k=Math.max(S/w,S/h);
    c.getContext('2d').drawImage(src,(S-w*k)/2,(S-h*k)/2,w*k,h*k);
    const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.8));
    return {blob,w,h,dur};
  }catch(e){console.warn('thumbnail failed',file.name,e);return null}
  finally{URL.revokeObjectURL(url)}
}

async function importFiles(files){
  if(!files.length){busy=0;return}
  const ok=files.filter(f=>/^(image|video)\//.test(f.type)||/\.(heic|heif)$/i.test(f.name));
  const big=ok.filter(f=>f.size>MAX_FILE);files=ok.filter(f=>f.size<=MAX_FILE);
  if(!files.length){busy=0;toast(big.length?`Too large: max ${fmtSize(MAX_FILE)} per file for now`:'Only photos and videos can be imported');return}
  importing=true;busy=1;
  const jobs=files.map(f=>({f,id:uid()}));
  const sh=openSheet(`<h4>Encrypting…</h4><p class="lead">${files.length} item${files.length>1?'s':''} going into your vault${importAlbum?' · '+esc(importAlbum):''}. Keep Stash open.</p>
    <div class="queue">${jobs.map(j=>`<div class="qi" id="q-${j.id}"><div class="th"></div>
      <div class="m"><b>${esc(j.f.name)}</b><div class="bar"><i></i></div><div class="st">Waiting · ${fmtSize(j.f.size)}</div></div></div>`).join('')}</div>
    <button class="btn" id="impDone" disabled>Saving…</button>`);
  const added=Date.now();let saved=0;
  for(const j of jobs){
    const row=sh.querySelector('#q-'+j.id),st=row.querySelector('.st'),bar=row.querySelector('.bar i');
    try{
      if(!DEK)throw new Error('locked');
      st.textContent='Reading…';bar.style.width='20%';
      const t=await makeThumb(j.f);
      if(t){const u=URL.createObjectURL(t.blob);thumbs[j.id]=u;row.querySelector('.th').innerHTML=`<img src="${u}" alt="">`}
      const buf=await j.f.arrayBuffer();
      st.textContent='Encrypting…';bar.style.width='60%';
      await put(j.id,await seal(buf));
      if(t)await put(j.id+'.t',await seal(await t.blob.arrayBuffer()));
      const isVid=j.f.type.startsWith('video');
      vault.items.push({id:j.id,type:isVid?'video':'photo',name:j.f.name,mime:j.f.type||'image/heic',size:j.f.size,
        date:j.f.lastModified||added,added,album:importAlbum,fav:false,thumb:!!t,dur:t?.dur||null,w:t?.w||null,h:t?.h||null});
      await saveVault();saved++;
      bar.style.width='100%';st.textContent='Saved · encrypted';st.classList.add('ok');
    }catch(err){
      console.error(err);del(j.id).catch(()=>{});
      st.textContent=err?.name==='QuotaExceededError'?'Not enough storage on this device':'Could not save this file';st.style.color='var(--danger)';
    }
  }
  importing=false;busy=0;
  const b=sh.querySelector('#impDone');b.disabled=false;b.textContent='Done';
  sh.querySelector('h4').textContent=saved?'Saved to Stash':'Nothing was saved';
  sh.querySelector('.lead').innerHTML=saved?`${saved} item${saved>1?'s are':' is'} safe in your vault${big.length?` (${big.length} skipped: over ${fmtSize(MAX_FILE)})`:''}. <b style="color:var(--ink)">Now delete the originals from your gallery.</b>`:'Check that your device has free storage and try again.';
  b.onclick=()=>{closeSheet();state.view=importAlbum?'album':'lib';state.album=importAlbum;state.filter='all';render()};
  render();
}

/* ================= boot ================= */
if(!window.isSecureContext||!crypto?.subtle){
  $('#lockMsg').textContent='Open Stash over HTTPS';
  $('#lockHint').textContent='Encryption only works on a secure (https://) address.';
  $('#keypad').classList.add('off');
}else lockScreen();

if('serviceWorker' in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('sw.js').catch(e=>console.warn('SW',e));
}
