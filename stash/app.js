/* Arkiv v2 — private, encrypted media vault (PWA).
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
  heart:'<svg class="fav" viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
  heartLine:'<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
  trash:'<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  folder:'<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  plus:'<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  upload:'<svg viewBox="0 0 24 24"><path d="M12 16V4M7 9l5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/></svg>',
  info:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>',
  back:'<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  chev:'<svg viewBox="0 0 24 24" style="width:16px;height:16px;color:var(--faint)"><path d="M9 6l6 6-6 6"/></svg>',
  x:'<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  lockSm:'<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  soundOn:'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>',
  soundOff:'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>',
  share:'<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  up:'<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  spark:'<svg viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>',
  clock:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  playFill:'<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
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
async function wrapKey(pin,dek){
  const salt=rand(16),iv=rand(12);
  const wrapped=await crypto.subtle.wrapKey('raw',dek,await kekFrom(pin,salt,ITER),{name:'AES-GCM',iv});
  return {salt:b64(salt),wiv:b64(iv),wrapped:b64(wrapped),iter:ITER};
}
async function wrapDek(pin,dek){cfg={...cfg,...await wrapKey(pin,dek)};saveCfg()}
/* Decoy PIN: a second PIN opens a second, separate vault (own key, own metadata record 'meta.d').
   Nothing in the decoy vault's UI reveals that a main vault exists. */
let MODE='main';
const META=()=>MODE==='decoy'?'meta.d':'meta';
const keyInfo=()=>MODE==='decoy'?cfg.decoy:cfg;
const otherKey=()=>MODE==='decoy'?cfg:cfg.decoy;
const checkPin=pin=>unwrapWith(keyInfo(),pin);
const lastBk=()=>MODE==='decoy'?cfg.lastBackupD:cfg.lastBackup;
const setLastBk=v=>{if(MODE==='decoy')cfg.lastBackupD=v;else cfg.lastBackup=v};
async function unwrapWith(k,pin){                 // k = {salt,wiv,wrapped,iter} from cfg or a backup header
  try{
    const kek=await kekFrom(pin,unb64(k.salt),k.iter);
    return await crypto.subtle.unwrapKey('raw',unb64(k.wrapped),kek,{name:'AES-GCM',iv:unb64(k.wiv)},{name:'AES-GCM'},true,['encrypt','decrypt']);
  }catch{return null}
}
const unwrapDek=pin=>unwrapWith(cfg,pin);
// Ciphertext is stored as a Blob so big vaults stay on disk instead of in memory (matters for backups).
async function seal(buf,key=DEK){const iv=rand(12);return {iv,ct:new Blob([await crypto.subtle.encrypt({name:'AES-GCM',iv},key,buf)])}}
const decryptWith=async(key,rec)=>crypto.subtle.decrypt({name:'AES-GCM',iv:rec.iv},key,rec.ct instanceof Blob?await rec.ct.arrayBuffer():rec.ct);
const unseal=rec=>decryptWith(DEK,rec);

/* ---------- Face ID / Touch ID: a passkey with the WebAuthn PRF extension ----------
   The passkey returns a secret only after biometric verification; that secret wraps a second copy of the DEK. */
async function bioKek(secret){
  const base=await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:new Uint8Array(32),info:te.encode('stash-bio-v1')},base,{name:'AES-GCM',length:256},false,['wrapKey','unwrapKey']);
}
async function prfGet(id,salt){
  const a=await navigator.credentials.get({publicKey:{challenge:rand(32),allowCredentials:[{type:'public-key',id}],userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:salt}}}}});
  return a?.getClientExtensionResults?.()?.prf?.results?.first||null;
}
async function enableBio(){
  if(!window.PublicKeyCredential){toast('This browser doesn\'t support Face ID unlock');return false}
  const salt=rand(32);busy++;
  try{
    const cred=await navigator.credentials.create({publicKey:{rp:{name:'Arkiv'},user:{id:rand(16),name:'Arkiv vault',displayName:'Arkiv vault'},challenge:rand(32),
      pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],
      authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'preferred'},timeout:60000,
      extensions:{prf:{eval:{first:salt}}}}});
    const ext=cred.getClientExtensionResults?.()?.prf;
    const secret=ext?.results?.first||(ext?.enabled?await prfGet(cred.rawId,salt):null);
    if(!secret)throw Object.assign(new Error('no prf'),{name:'NoPRF'});
    const iv=rand(12);
    const wrapped=await crypto.subtle.wrapKey('raw',DEK,await bioKek(secret),{name:'AES-GCM',iv});
    cfg.bio={id:b64(cred.rawId),salt:b64(salt),wiv:b64(iv),wrapped:b64(wrapped)};saveCfg();
    toast('Face ID unlock is on');return true;
  }catch(e){
    console.warn('bio',e);
    toast(e.name==='NotAllowedError'?'Face ID setup was cancelled':e.name==='NoPRF'?'This device can\'t do it yet (iPhone needs iOS 18 or newer)':'Could not turn on Face ID');
    return false;
  }finally{busy--}
}
async function bioUnlock(){
  const b=cfg.bio;const secret=await prfGet(unb64(b.id),unb64(b.salt));
  if(!secret)throw new Error('no secret');
  return crypto.subtle.unwrapKey('raw',unb64(b.wrapped),await bioKek(secret),{name:'AES-GCM',iv:unb64(b.wiv)},{name:'AES-GCM'},true,['encrypt','decrypt']);
}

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
const allKeys=()=>tx('readonly',s=>s.getAllKeys());

let DEK=null, vault=null;           // only set while unlocked
let saveChain=Promise.resolve();
function saveVault(){
  const snap=te.encode(JSON.stringify(vault)),key=DEK,mk=META();
  saveChain=saveChain.then(async()=>put(mk,await seal(snap,key))).catch(e=>{console.error(e);toast('Could not save changes')});
  return saveChain;
}
const TRASH_DAYS=30;
const newVault=()=>({items:[],albums:['Identity documents','Contracts','Receipts','Confidential']});
async function loadVault(){
  const rec=await get(META());vault=rec?JSON.parse(td.decode(await unseal(rec))):newVault();
  // v10 rename: the PIN-protected album "Private" is now "Confidential"
  if(vault.albums.includes('Private')&&!vault.albums.includes('Confidential')){
    vault.albums=vault.albums.map(a=>a==='Private'?'Confidential':a);
    vault.items.forEach(i=>{if(i.album==='Private')i.album='Confidential'});await saveVault();
  }
  // empty the trash of anything older than 30 days
  const cut=Date.now()-TRASH_DAYS*DAY,old=vault.items.filter(i=>i.deletedAt&&i.deletedAt<cut);
  if(old.length){vault.items=vault.items.filter(i=>!old.includes(i));await saveVault();old.forEach(i=>purge(i.id))}
}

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
const FACE='<svg viewBox="0 0 24 24" style="width:30px;height:30px"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9v1.5M15 9v1.5M12 9v4h-1M9.5 16a3.5 3.5 0 0 0 5 0"/></svg>';
const keys=['1','2 ABC','3 DEF','4 GHI','5 JKL','6 MNO','7 PQRS','8 TUV','9 WXYZ','bio','0','del'];
const drawKeypad=()=>$('#keypad').innerHTML=keys.map(k=>{
  if(k==='bio')return cfg?.bio?`<button class="key ghost" data-k="bio" aria-label="Unlock with Face ID">${FACE}</button>`:'<span></span>';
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
  $('#lockHint').textContent='';
  $('#restoreLink').hidden=!setup||!!firstPin;
  $('#lockBack').hidden=!setup||!isBrowserTab();
  drawKeypad();checkLockout();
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
  if(k==='bio'){
    await withBusy(async()=>{
      let dek;try{dek=await bioUnlock()}catch(e){console.warn(e);shake('Face ID didn\'t work. Use your PIN.');return}
      DEK=dek;MODE='main';try{await loadVault()}catch(e){DEK=null;shake('Could not open the vault');return}
      cfg.fails=0;cfg.lockUntil=0;saveCfg();enterApp(true);
    });
    return;
  }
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
      DEK=dek;MODE='main';vault=newVault();
      await saveVault();await wrapDek(pin,dek);
      firstPin=null;navigator.storage?.persist?.();
      enterApp();
    });
    return;
  }
  await withBusy(async()=>{                         // ---- unlock
    // try both vaults in parallel so the decoy PIN takes exactly as long as the real one
    const [m,d]=await Promise.all([unwrapWith(cfg,pin),unwrapWith(cfg.decoy||cfg,pin)]);
    const dek=m||(cfg.decoy?d:null);
    if(!dek){
      cfg.fails=(cfg.fails||0)+1;
      if(cfg.fails>=5)cfg.lockUntil=Date.now()+30e3*2**(cfg.fails-5);
      saveCfg();shake(cfg.fails>=3&&cfg.fails<5?`Wrong PIN · ${5-cfg.fails} tries before a timeout`:'Wrong PIN');checkLockout();return;
    }
    cfg.fails=0;cfg.lockUntil=0;saveCfg();
    DEK=dek;MODE=m?'main':'decoy';fake={bio:!!cfg.bio};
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

function enterApp(viaBio){
  pin='';drawDots();$('#lock').hidden=true;$('#welcome').hidden=true;$('#app').hidden=false;
  state.view='lib';state.filter='all';state.album=null;state.selecting=false;state.sel.clear();
  render();loadThumbs();
  if(!viaBio&&MODE==='main')offerBio();
}
// One-time offer to turn on Face ID (the tap on the button is the user gesture WebAuthn needs)
async function offerBio(){
  if(cfg.bio||cfg.bioAsked||!window.PublicKeyCredential)return;
  try{if(!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())return}catch{return}
  await sleep(400);if(!DEK||$('#layer .scrim'))return;
  const sh=openSheet(`<h4>Unlock with Face ID?</h4><p class="lead">Open Arkiv with a glance instead of typing your PIN. Your PIN keeps working. You can change this later in Settings.</p>
    <button class="btn" id="bioYes">Turn on Face ID</button><button class="btn sec" id="bioNo" style="margin-top:8px">Not now</button>`);
  const done=()=>{cfg.bioAsked=true;saveCfg();closeSheet()};
  sh.querySelector('#bioNo').onclick=done;
  sh.querySelector('#bioYes').onclick=async()=>{await enableBio();done()};
}
function lock(){
  if(!DEK)return;
  closeFeed(true);closeViewer(true);closeSheet();flushDeletes();
  state.selecting=false;state.sel.clear();
  DEK=null;vault=null;forgetAll();$('#view').innerHTML='';
  $('#app').hidden=true;$('#lock').hidden=false;lockScreen();
}
const lockBtn=()=>`<button class="icon-btn" data-act="lock" aria-label="Lock">${I.lockSm}</button>`;

// Auto-lock when the app is hidden — but not while the photo picker / share sheet is up.
let busy=0,picking=false;          // busy: long jobs / share sheets; picking: a file picker is open
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'&&DEK&&cfg?.settings?.autolock&&!busy&&!picking)lock();
  if(document.visibilityState==='visible'&&picking)setTimeout(()=>{if(!pickDone)picking=false},1500);
});
// iOS (especially home-screen apps) can garbage-collect a file input that isn't in the document while the
// picker is open, so the selection never arrives. Use one permanent, attached input instead.
const picker=document.createElement('input');picker.type='file';picker.id='picker';
picker.style.cssText='position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0';
document.body.appendChild(picker);
let pickDone=null;
picker.addEventListener('change',()=>{const f=[...picker.files];picker.value='';picking=false;const d=pickDone;pickDone=null;d&&d(f)});
picker.addEventListener('cancel',()=>{picking=false;const d=pickDone;pickDone=null;d&&d([])});
function pickFile(accept,multiple){            // resolves with File[] ([] if cancelled)
  return new Promise(res=>{
    pickDone&&pickDone([]);pickDone=res;
    if(accept)picker.setAttribute('accept',accept);else picker.removeAttribute('accept');
    picker.multiple=!!multiple;picking=true;picker.click();
  });
}

document.addEventListener('keydown',e=>{
  if(!$('#lock').hidden){if(/^\d$/.test(e.key))press(e.key);else if(e.key==='Backspace')press('del');return}
  if(!$('#feed').hidden){feedKey(e);return}
  if(!$('#viewer').hidden){if(e.key==='ArrowLeft')go(-1);if(e.key==='ArrowRight')go(1);if(e.key==='Escape')closeViewer();}
  else if(e.key==='Escape')closeSheet();
});

/* ================= app state ================= */
const state={view:'lib',filter:'all',album:null,selecting:false,sel:new Set(),list:[]};
const FILTERS=[['all','All'],['photo','Photos'],['video','Videos'],['fav','Starred']];
const LOCKED_ALBUMS=['Confidential'];
const items=()=>vault.items.filter(i=>!i.deletedAt).sort((a,b)=>b.date-a.date);
const trashed=()=>vault.items.filter(i=>i.deletedAt).sort((a,b)=>b.deletedAt-a.deletedAt);
const daysLeft=i=>Math.max(1,Math.ceil((i.deletedAt+TRASH_DAYS*DAY-Date.now())/DAY));
let fake={};   // settings toggled while in the decoy vault: shown, never stored

$('#nav').onclick=e=>{const b=e.target.closest('[data-go]');if(!b)return;if(b.dataset.go==='feed'){openFeed();return}state.view=b.dataset.go;state.album=null;state.selecting=false;state.sel.clear();render()};
$('#addBtn').onclick=()=>openImport();

function render(){
  if(!vault)return;
  const cur=state.view==='album'||state.view==='trash'?'albums':state.view;
  document.querySelectorAll('#nav [data-go]').forEach(b=>b.dataset.go===cur?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  $('#nav').hidden=state.selecting;
  ({lib:renderLib,album:renderLib,albums:renderAlbums,settings:renderSettings,trash:renderTrash})[state.view]();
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
      ${total&&!state.selecting&&inAlbum?`<button class="pill" data-act="play">${I.playLine.replace('<svg','<svg style="width:15px;height:15px"')}Review</button>`:''}
      ${total?`<button class="pill ${state.selecting?'accent':''}" data-act="select">${state.selecting?'Done':'Select'}</button>`:''}
      ${state.selecting?'':lockBtn()}
    </div>
    ${inAlbum?`<div class="topbar" style="padding-top:0"><h2>${esc(state.album)}</h2></div>`:''}
    <div class="secure">${I.shield}${total} item${total===1?'':'s'} · encrypted on this device</div>
    ${!inAlbum&&needsBackup()?`<div class="nag"><span><b>${lastBk()?'New items aren\'t backed up.':'No backup yet.'}</b> If you lose this phone, they're gone.</span><button class="pill accent" data-act="backup">Back up</button><button class="nag-x" data-act="nagoff" aria-label="Remind me later">${I.x}</button></div>`:''}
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
      <button data-act="bfav" aria-label="Star" ${state.sel.size?'':'disabled'}>${I.heartLine}</button>
      <button data-act="balbum" aria-label="Move to album" ${state.sel.size?'':'disabled'}>${I.folder}</button>
      <button data-act="bdel" aria-label="Delete" class="danger" ${state.sel.size?'':'disabled'}>${I.trash}</button></div>`:''}`;
}
function emptyState(inAlbum,f,total){
  if(total&&f!=='all')return `<div class="empty"><b>Nothing here yet</b>No ${f==='fav'?'starred items':f+'s'} ${inAlbum?'in this album':'in your vault'}.</div>`;
  return `<div class="empty"><b>${inAlbum?'This album is empty':'Your vault is empty'}</b>${inAlbum?'Import straight into this album, or open a photo and move it here.':'Add scans, photos and videos of your important documents. They are encrypted and stored only in Arkiv.'}<br><button class="pill accent" data-act="import">${I.plus}Import</button></div>`;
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
    state.selecting=false;state.sel.clear();render();toast(all?`Removed the star from ${sel.length} item${sel.length>1?'s':''}`:`Starred ${sel.length} item${sel.length>1?'s':''}`)}
  else if(a==='balbum')pickAlbum([...state.sel],()=>{state.selecting=false;state.sel.clear()});
  else if(a==='toggle'){const k=t.dataset.k;cfg.settings[k]=!cfg.settings[k];saveCfg();t.setAttribute('aria-checked',cfg.settings[k])}
  else if(a==='persist')askPersist();
  else if(a==='pin')changePin();
  else if(a==='erase')eraseVault();
  else if(a==='lock')lock();
  else if(a==='trash'){state.view='trash';state.selecting=false;state.sel.clear();render()}
  else if(a==='brestore'){const ids=[...state.sel];restoreItems(ids);state.selecting=false;state.sel.clear();render();toast(`Restored ${ids.length} item${ids.length>1?'s':''}`)}
  else if(a==='bforever')deleteForever([...state.sel]);
  else if(a==='emptytrash')deleteForever(trashed().map(i=>i.id));
  else if(a==='decoy')decoySheet();
  else if(a==='play')openFeed({album:state.album,mode:'latest'});
  else if(a==='backup')exportBackup();
  else if(a==='restore')restoreMerge();
  else if(a==='nagoff'){cfg.nagUntil=Date.now()+3*DAY;saveCfg();render()}
  else if(a==='bio'){
    if(MODE==='decoy'){fake.bio=!fake.bio;t.setAttribute('aria-checked',fake.bio);toast(fake.bio?'Face ID unlock is on':'Face ID unlock is off');return}
    if(cfg.bio){delete cfg.bio;saveCfg();t.setAttribute('aria-checked','false');toast('Face ID unlock is off')}
    else enableBio().then(ok=>t.setAttribute('aria-checked',ok))}
});
$('#view').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('tile')){e.preventDefault();e.target.click()}});

/* ---------- delete with undo (blobs purged after the undo window) ---------- */
const pendingDeletes=new Map();
function purge(id){pendingDeletes.delete(id);del(id).catch(()=>{});del(id+'.t').catch(()=>{});}
function flushDeletes(){for(const [id,t] of pendingDeletes){clearTimeout(t);purge(id)}}
// Delete = move to Recently deleted (kept 30 days). Delete forever = remove metadata, then the encrypted blobs.
function removeItems(ids){
  const gone=vault.items.filter(i=>ids.includes(i.id)&&!i.deletedAt),now=Date.now();
  gone.forEach(i=>i.deletedAt=now);saveVault();
  state.selecting=false;state.sel.clear();render();
  toast(`Moved ${gone.length} item${gone.length>1?'s':''} to Recently deleted`,()=>{if(!vault)return;restoreItems(gone.map(i=>i.id));render()});
}
function restoreItems(ids){vault.items.forEach(i=>{if(ids.includes(i.id))delete i.deletedAt});saveVault()}
function confirmSheet(title,lead,label){
  return new Promise(res=>{
    const sh=openSheet(`<h4>${title}</h4><p class="lead">${lead}</p><button class="btn" id="cfYes" style="background:var(--danger);color:#fff">${label}</button><button class="btn sec" id="cfNo" style="margin-top:8px">Cancel</button>`);
    const scrim=sh.parentElement;new MutationObserver((_,o)=>{if(!scrim.isConnected){o.disconnect();res(false)}}).observe($('#layer'),{childList:true});
    sh.querySelector('#cfYes').onclick=()=>{res(true);closeSheet()};sh.querySelector('#cfNo').onclick=closeSheet;
  });
}
async function deleteForever(ids,ask=true){
  if(!ids.length)return false;
  if(ask&&!await confirmSheet(`Delete ${ids.length} item${ids.length>1?'s':''} forever?`,'They will be removed from this device. This can\'t be undone.','Delete forever'))return false;
  vault.items=vault.items.filter(i=>!ids.includes(i.id));
  await saveVault();
  ids.forEach(id=>{purge(id);if(thumbs[id]){URL.revokeObjectURL(thumbs[id]);delete thumbs[id]}});
  state.selecting=false;state.sel.clear();render();toast(`Deleted ${ids.length} item${ids.length>1?'s':''} forever`);
  return true;
}

/* ---------- recently deleted ---------- */
function renderTrash(){
  const list=trashed();state.list=list;
  $('#view').innerHTML=`
    <div class="topbar">
      <button class="back" data-act="back">${I.back}Albums</button><span style="flex:1"></span>
      ${list.length&&!state.selecting?`<button class="pill" data-act="emptytrash" style="color:var(--danger)">Empty</button>`:''}
      ${list.length?`<button class="pill ${state.selecting?'accent':''}" data-act="select">${state.selecting?'Done':'Select'}</button>`:''}
    </div>
    <div class="topbar" style="padding-top:0"><h2>${state.selecting?state.sel.size+' selected':'Recently deleted'}</h2></div>
    <div class="secure">${I.trash.replace('<svg','<svg style="width:14px;height:14px;color:var(--muted)"')}Items are deleted for good after ${TRASH_DAYS} days</div>
    <div class="scroll ${state.selecting?'selecting':''}">
      ${list.length?`<div class="grid" style="margin-top:6px">${list.map(i=>`
        <div class="tile ${state.sel.has(i.id)?'sel':''}" data-id="${i.id}" tabindex="0" role="button" aria-label="${i.type} ${esc(i.name)}, ${daysLeft(i)} days left">
          ${thumb(i)}<div class="left">${daysLeft(i)} day${daysLeft(i)>1?'s':''}</div>
          ${i.type==='video'?`<div class="dur">${I.play}<span>${fmtTime(i.dur)}</span></div>`:''}
        </div>`).join('')}</div>`
      :`<div class="empty"><b>Nothing here</b>Photos and videos you delete stay here for ${TRASH_DAYS} days, so you can get them back.</div>`}
    </div>
    ${state.selecting?`<div class="selbar"><span class="count">${state.sel.size} selected</span>
      <button data-act="brestore" class="selbtn" ${state.sel.size?'':'disabled'}>Restore</button>
      <button data-act="bforever" class="selbtn danger" ${state.sel.size?'':'disabled'}>Delete</button></div>`:''}`;
}

/* ---------- albums ---------- */
function renderAlbums(){
  const all=items();
  $('#view').innerHTML=`<div class="topbar"><h2>Albums</h2>${lockBtn()}</div>
    <div class="secure">${I.shield}${vault.albums.length} album${vault.albums.length===1?'':'s'} · Confidential asks for your PIN</div>
    <div class="scroll"><div class="albums">
      ${vault.albums.map(a=>{const its=all.filter(i=>i.album===a);const c=its[0];const locked=LOCKED_ALBUMS.includes(a);
        return `<button class="album" data-album="${esc(a)}"><div class="cover">${c&&!locked?thumb(c):locked?I.lock:I.folder}${locked?`<div class="lk">${I.lock}</div>`:''}</div><b>${esc(a)}</b><span>${locked?'Locked':its.length+' item'+(its.length===1?'':'s')}</span></button>`}).join('')}
      <button class="album new" data-album="__new"><div class="cover">${I.plus}</div><b>New album</b><span>&nbsp;</span></button>
    </div>
    <div class="list-h" style="margin-top:22px">Other</div>
    <div class="list"><button class="row" data-act="trash"><span class="row-ic">${I.trash}</span><div class="t">Recently deleted<small>${trashed().length} item${trashed().length===1?'':'s'} · kept for ${TRASH_DAYS} days</small></div>${I.chev}</button></div>
    </div>`;
}
function newAlbum(){const a=(prompt('Album name')||'').trim().slice(0,40);if(!a)return;if(!vault.albums.includes(a)){vault.albums.push(a);saveVault()}render();toast(`Created “${a}”`)}

/* ---------- settings ---------- */
async function renderSettings(){
  const all=items();const photos=all.filter(i=>i.type==='photo'),videos=all.filter(i=>i.type==='video');
  const bytes=all.reduce((s,i)=>s+i.size,0),pb=photos.reduce((s,i)=>s+i.size,0),vb=bytes-pb;
  const sw=(k,t,s)=>`<div class="row"><div class="t">${t}<small>${s}</small></div><button class="switch" role="switch" data-act="toggle" data-k="${k}" aria-checked="${!!cfg.settings[k]}" aria-label="${t}"></button></div>`;
  $('#view').innerHTML=`<div class="topbar"><h2>Settings</h2>${lockBtn()}</div>
    <div class="scroll">
      <div class="list-h">Storage</div>
      <div class="list"><div class="row" style="display:block">
        <div style="display:flex;justify-content:space-between"><span>${fmtSize(bytes)} in vault</span><span class="v">${all.length} items</span></div>
        <div class="meter"><i style="width:${pb/bytes*100||0}%;background:var(--accent)"></i><i style="width:${vb/bytes*100||0}%;background:var(--ok)"></i></div>
        <div style="display:flex;gap:16px;margin-top:8px;font-size:13px;color:var(--muted)"><span><b style="color:var(--accent)">●</b> Photos ${photos.length}</span><span><b style="color:var(--ok)">●</b> Videos ${videos.length}</span></div>
        ${trashed().length?`<div style="margin-top:8px;font-size:13px;color:var(--muted)">Recently deleted: ${trashed().length} item${trashed().length>1?'s':''} · ${fmtSize(trashed().reduce((s,i)=>s+i.size,0))}</div>`:''}
        <div id="quota" style="margin-top:8px;font-size:13px;color:var(--muted)"></div>
      </div>
      <button class="row" data-act="persist" id="persistRow"><div class="t">Protect from automatic cleanup<small id="persistSub">Checking…</small></div>${I.chev}</button>
      </div>
      <div class="list-h">Security</div>
      <div class="list">
        ${sw('autolock','Lock when leaving the app','Locks as soon as you switch apps')}
        <div class="row"><div class="t">Unlock with Face ID<small>Uses a passkey on this device · PIN still works</small></div><button class="switch" role="switch" data-act="bio" aria-checked="${MODE==='decoy'?!!fake.bio:!!cfg.bio}" aria-label="Unlock with Face ID"></button></div>
        <button class="row" data-act="pin"><div class="t">Change PIN</div>${I.chev}</button>
        <button class="row" data-act="decoy"><div class="t">Duress PIN<small>${(MODE==='decoy'?fake.decoy:cfg.decoy)?'On · opens a separate vault':'Off · a second PIN for when you\'re pressured to unlock'}</small></div>${I.chev}</button>
      </div>
      <div class="list-h">Backup</div>
      <div class="list">
        <button class="row" data-act="backup"><div class="t">Back up now<small>${backupStatus()}</small></div>${I.chev}</button>
        <button class="row" data-act="restore"><div class="t">Restore from a backup<small>Adds the items from a .arkiv backup file to this vault</small></div>${I.chev}</button>
      </div>
      <div class="list" style="padding:14px 16px;color:var(--muted);font-size:13px;display:flex;gap:10px">${I.info}<span>Files are encrypted and stored only on this device. Deleting the app or clearing website data deletes them, so save backups somewhere else, such as iCloud Drive.</span></div>
      <div class="list"><button class="row danger" data-act="erase"><div class="t">Erase vault</div></button></div>
      <p class="foot">Arkiv v11 · AES-256-GCM · PBKDF2 ${cfg.iter.toLocaleString('en')}×</p>
    </div>`;
  try{const e=await navigator.storage?.estimate?.();if(e&&$('#quota'))$('#quota').textContent=`Device storage available to Arkiv: ${fmtSize(e.quota-e.usage)}`}catch{}
  try{const p=await navigator.storage?.persisted?.();if($('#persistSub'))$('#persistSub').textContent=p?'On · your browser won\'t clear Arkiv to free space':'Off · tap to turn on'}catch{if($('#persistSub'))$('#persistSub').textContent='Not supported in this browser'}
}
async function askPersist(){
  if(!navigator.storage?.persist){toast('Not supported in this browser');return}
  const ok=await navigator.storage.persist();toast(ok?'Arkiv is protected from cleanup':'The browser said no. Installing to the home screen helps.');render();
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
    if(!await checkPin(v('#p0'))){sh.querySelector('#p0').classList.add('bad');b.disabled=false;b.textContent='Change PIN';toast('Current PIN is wrong');return}
    if(otherKey()&&await unwrapWith(otherKey(),v('#p1'))){sh.querySelector('#p1').classList.add('bad');b.disabled=false;b.textContent='Change PIN';toast('Choose a different PIN');return}
    if(MODE==='decoy'){cfg.decoy=await wrapKey(v('#p1'),DEK);saveCfg()}else await wrapDek(v('#p1'),DEK);
    closeSheet();toast('PIN changed');
  };
}
function pinFields(a,b){return `<input class="field" id="${a}" type="password" inputmode="numeric" maxlength="${PIN_LEN}" autocomplete="off" placeholder="New duress PIN">
    <input class="field" id="${b}" type="password" inputmode="numeric" maxlength="${PIN_LEN}" autocomplete="off" placeholder="Repeat duress PIN">`}
function decoySheet(){
  const on=MODE==='decoy'?fake.decoy:!!cfg.decoy;
  if(on){
    const sh=openSheet(`<h4>Duress PIN is on</h4><p class="lead">Entering your duress PIN opens a separate vault that contains only what you put in it. Your real vault stays hidden.</p>
      <div class="tip" style="margin:0 0 14px">${I.info}<div>To change the duress PIN, turn it off and on again. Turning it off <b>deletes the separate vault</b> and everything in it.</div></div>
      <button class="btn" id="dOff" style="background:var(--danger);color:#fff">Turn off duress PIN</button>`);
    sh.querySelector('#dOff').onclick=async()=>{
      if(MODE==='decoy'){fake.decoy=false;closeSheet();render();toast('Duress PIN is off');return}
      sh.querySelector('#dOff').disabled=true;
      // decoy blobs = every record not belonging to the main vault
      const mine=new Set(vault.items.flatMap(i=>[i.id,i.id+'.t']).concat('meta'));
      for(const k of await allKeys())if(!mine.has(k))await del(k);
      delete cfg.decoy;saveCfg();closeSheet();render();toast('Duress PIN is off');
    };
    return;
  }
  const sh=openSheet(`<h4>Duress PIN</h4><p class="lead">A second PIN that opens a separate vault. If you're ever pressured to unlock Arkiv, enter this PIN instead: your real files stay hidden, and nothing in the separate vault shows that they exist.</p>
    ${pinFields('d1','d2')}<button class="btn" id="dOn">Turn on</button>
    <div class="tip">${I.info}<div>Afterwards, lock Arkiv, open it with the duress PIN and <b>add a few ordinary files</b> so it looks in use.</div></div>`);
  sh.querySelector('#dOn').onclick=async()=>{
    const p1=sh.querySelector('#d1'),p2=sh.querySelector('#d2'),b=sh.querySelector('#dOn');
    sh.querySelectorAll('.field').forEach(f=>f.classList.remove('bad'));
    if(!/^\d{6}$/.test(p1.value)){p1.classList.add('bad');toast('Use exactly 6 digits');return}
    if(p1.value!==p2.value){p2.classList.add('bad');toast('PINs don\'t match');return}
    b.disabled=true;b.textContent='Setting up…';
    if(await checkPin(p1.value)){p1.classList.add('bad');b.disabled=false;b.textContent='Turn on';toast('Use a different PIN than your real one');return}
    if(MODE==='decoy'){fake.decoy=true;closeSheet();render();toast('Duress PIN is on');return}
    const dek=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
    await put('meta.d',await seal(te.encode(JSON.stringify(newVault())),dek));
    cfg.decoy=await wrapKey(p1.value,dek);saveCfg();closeSheet();render();toast('Duress PIN is on');
  };
}
async function eraseVault(){
  const n=vault.items.length;
  if(prompt(`This permanently deletes ${n} item${n===1?'':'s'} and your PIN. Type ERASE to confirm.`)!=='ERASE')return;
  if(MODE==='decoy'){                       // only wipe the decoy vault; it then looks freshly erased
    await saveChain;for(const i of vault.items){await del(i.id);await del(i.id+'.t')}
    await put('meta.d',await seal(te.encode(JSON.stringify(newVault()))));
    location.reload();return;
  }
  flushDeletes();DEK=null;vault=null;forgetAll();
  try{(await db()).close()}catch{}
  dbp=null;await new Promise(r=>{const q=indexedDB.deleteDatabase('stash-vault');q.onsuccess=q.onerror=q.onblocked=r});
  localStorage.removeItem(LS);location.reload();
}

/* ================= viewer ================= */
let vi=0,vList=[];
function openViewer(i){
  if(i<0)return;
  vList=state.list.slice();vi=i;$('#viewer').classList.toggle('trash',state.view==='trash');$('#viewer').hidden=false;$('#viewer').classList.remove('chrome-off');$('#vInfoPanel').hidden=true;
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
  $('#vCount').textContent=it.deletedAt?`${daysLeft(it)} day${daysLeft(it)>1?'s':''} left · ${vi+1} of ${vList.length}`:`${clock(it.date)} · ${vi+1} of ${vList.length}`;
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
    <dt>Album</dt><dd>${it.album?esc(it.album):'None'}</dd><div class="enc">${I.shield}Encrypted with AES-256-GCM · stored on this device only</div>`;
}
const current=()=>vault.items.find(i=>i.id===vList[vi]?.id);
$('#vClose').onclick=()=>closeViewer();$('#vPrev').onclick=()=>go(-1);$('#vNext').onclick=()=>go(1);
$('#vInfo').onclick=()=>{const p=$('#vInfoPanel');p.hidden=!p.hidden;if(!p.hidden)fillInfo()};
$('#vFav').onclick=()=>{const it=current();it.fav=!it.fav;vList[vi]=it;saveVault();syncViewer(false);toast(it.fav?'Starred':'Star removed')};
$('#vAlbum').onclick=()=>pickAlbum([vList[vi].id],()=>{vList[vi]=current();if(!$('#vInfoPanel').hidden)fillInfo()});
async function saveFile(file){                 // share sheet on phones (Save to Files / Photos), download elsewhere
  if(navigator.canShare?.({files:[file]})){
    busy++;try{await navigator.share({files:[file]});return true}catch(e){if(e.name==='AbortError')return false}finally{busy--}
  }
  const u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download=file.name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(u),60000);return true;
}
$('#vShare').onclick=async()=>{
  const it=vList[vi];const f=full[it.id];if(!f){toast('Still opening…');return}
  await saveFile(new File([f.blob],it.name,{type:it.mime}));
};
function dropSlide(){
  const el=$('#stage').children[vi];
  vList.splice(vi,1);el.remove();[...$('#stage').children].forEach((s,k)=>s.dataset.i=k);
  if(vi>=vList.length)vi=vList.length-1;
}
$('#vDel').onclick=async()=>{
  const id=vList[vi].id;
  if($('#viewer').classList.contains('trash')){if(!await deleteForever([id]))return}
  else removeItems([id]);
  dropSlide();
  if(!vList.length)closeViewer();else{$('#viewer').hidden=false;syncViewer(false)}
};
$('#vRestore').onclick=()=>{
  restoreItems([vList[vi].id]);dropSlide();toast('Restored');
  if(!vList.length)closeViewer();else syncViewer(false);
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
  const sh=openSheet(`<h4>Confidential</h4><p class="lead">This album needs your PIN again.</p>
    <input class="field" id="pp" inputmode="numeric" maxlength="${PIN_LEN}" autocomplete="off" type="password" aria-label="PIN" placeholder="PIN">
    <button class="btn" id="ppGo">Open</button>`);
  const inp=sh.querySelector('#pp');setTimeout(()=>inp.focus(),60);
  const tryit=async()=>{inp.disabled=true;const good=!!await checkPin(inp.value);inp.disabled=false;
    if(good){closeSheet();ok()}else{inp.value='';inp.classList.add('bad');inp.placeholder='Wrong PIN';inp.focus()}};
  sh.querySelector('#ppGo').onclick=tryit;inp.oninput=()=>{if(inp.value.length===PIN_LEN)tryit()};
}

/* ================= import ================= */
let importAlbum=null,importing=false;
function openImport(){
  importAlbum=state.view==='album'?state.album:null;
  const sh=openSheet(`<h4>Import to Arkiv</h4><p class="lead">Files are encrypted on this device and stored only inside Arkiv.</p>
    <button class="drop" id="drop">${I.upload}<b>Choose photos & videos</b><span>or drop files here</span></button>
    <div class="opt"><label>Add to album</label><div class="chips">
      <button class="chip" data-al="" aria-pressed="${!importAlbum}">None</button>
      ${vault.albums.map(a=>`<button class="chip" data-al="${esc(a)}" aria-pressed="${importAlbum===a}">${esc(a)}</button>`).join('')}</div></div>
    <div class="tip">${I.info}<div>To keep files only in Arkiv, <b>delete the originals from Photos</b> and empty <b>Recently Deleted</b>. A web app can't do that for you.</div></div>`);
  sh.querySelector('#drop').onclick=async()=>importFiles(await pickFile('image/*,video/*',true));
  sh.querySelectorAll('[data-al]').forEach(c=>c.onclick=()=>{importAlbum=c.dataset.al||null;sh.querySelectorAll('[data-al]').forEach(x=>x.setAttribute('aria-pressed',x===c))});
  const d=sh.querySelector('#drop');
  d.ondragover=e=>{e.preventDefault();d.classList.add('over')};d.ondragleave=()=>d.classList.remove('over');
  d.ondrop=e=>{e.preventDefault();d.classList.remove('over');importFiles([...e.dataTransfer.files])};
}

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
  if(!files.length)return;
  const ok=files.filter(f=>/^(image|video)\//.test(f.type)||/\.(heic|heif|jpe?g|png|gif|webp|mov|mp4|m4v|3gp)$/i.test(f.name));
  const big=ok.filter(f=>f.size>MAX_FILE);files=ok.filter(f=>f.size<=MAX_FILE);
  if(!files.length){toast(big.length?`Too large: max ${fmtSize(MAX_FILE)} per file for now`:'Only photos and videos can be imported');return}
  importing=true;busy++;
  const jobs=files.map(f=>({f,id:uid()}));
  const sh=openSheet(`<h4>Encrypting…</h4><p class="lead">${files.length} item${files.length>1?'s':''} going into your vault${importAlbum?' · '+esc(importAlbum):''}. Keep Arkiv open.</p>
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
      const isVid=j.f.type.startsWith('video')||/\.(mov|mp4|m4v|3gp)$/i.test(j.f.name);
      vault.items.push({id:j.id,type:isVid?'video':'photo',name:j.f.name,mime:j.f.type||({mov:'video/quicktime',mp4:'video/mp4',m4v:'video/mp4',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png'}[(j.f.name.split('.').pop()||'').toLowerCase()]||'image/heic'),size:j.f.size,
        date:j.f.lastModified||added,added,album:importAlbum,fav:false,thumb:!!t,dur:t?.dur||null,w:t?.w||null,h:t?.h||null});
      await saveVault();saved++;
      bar.style.width='100%';st.textContent='Saved · encrypted';st.classList.add('ok');
    }catch(err){
      console.error(err);del(j.id).catch(()=>{});
      st.textContent=err?.name==='QuotaExceededError'?'Not enough storage on this device':'Could not save this file';st.style.color='var(--danger)';
    }
  }
  importing=false;busy--;
  const b=sh.querySelector('#impDone');b.disabled=false;b.textContent='Done';
  sh.querySelector('h4').textContent=saved?'Saved to Arkiv':'Nothing was saved';
  sh.querySelector('.lead').innerHTML=saved?`${saved} item${saved>1?'s are':' is'} safe in your vault${big.length?` (${big.length} skipped: over ${fmtSize(MAX_FILE)})`:''}. <b style="color:var(--ink)">To keep them only in Arkiv, delete the originals from Photos.</b>`:'Check that your device has free storage and try again.';
  b.onclick=()=>{closeSheet();state.view=importAlbum?'album':'lib';state.album=importAlbum;state.filter='all';render()};
  render();
}


/* ================= feed: TikTok-style vertical swipe =================
   One item per screen with scroll-snap. Only items near the one on screen are decrypted;
   the rest are released again so long feeds don't fill up memory. */
const F={list:[],els:[],cur:-1,mode:'foryou',album:null,urls:{},blobs:{},muted:true,io:null,tap:null};
const yearsAgo=t=>{const d=new Date(t),n=new Date();return d.getMonth()===n.getMonth()&&d.getDate()===n.getDate()&&d.getFullYear()<n.getFullYear()?n.getFullYear()-d.getFullYear():0};
function feedOrder(list,mode){
  if(mode==='latest')return list.slice().sort((a,b)=>b.date-a.date);
  // "For you": shuffled, nudging memories, favorites and new imports up, and never two from the same day in a row if avoidable
  const score=i=>Math.random()+(yearsAgo(i.date)?1.2:0)+(i.fav?.35:0)+(Date.now()-(i.added||0)<3*DAY?.25:0);
  const ranked=list.map(i=>[score(i),i]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
  const out=[];const pool=ranked.slice();
  while(pool.length){
    const last=out[out.length-1];
    let k=last?pool.findIndex(i=>dayStart(i.date)!==dayStart(last.date)):0;if(k<0)k=0;
    if(k>3)k=0;out.push(pool.splice(k,1)[0]);
  }
  return out;
}
function feedChip(it){
  const y=yearsAgo(it.date);
  if(y)return `<div class="f-chip">${I.spark}On this day · ${y} year${y>1?'s':''} ago</div>`;
  if(Date.now()-(it.added||0)<DAY)return `<div class="f-chip">${I.spark}Recently added</div>`;
  if(Date.now()-it.date>60*DAY)return `<div class="f-chip">${I.clock}From ${new Date(it.date).toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</div>`;
  return '';
}
const relDate=t=>{const d=Math.round((dayStart(Date.now())-dayStart(t))/DAY);return d===0?'Today':d===1?'Yesterday':d<7?d+' days ago':longDate(t)};
function openFeed(opts={}){
  if(!vault)return;
  let list=items();
  F.album=opts.album||null;
  list=F.album?list.filter(i=>i.album===F.album):list.filter(i=>!LOCKED_ALBUMS.includes(i.album));
  if(!list.length){toast(F.album?'This album is empty':'Import some photos or videos first');return}
  F.mode=opts.mode||cfg.feedMode||'foryou';
  F.source=list;
  $('#fTabs').hidden=!!F.album;
  $('#feed').hidden=false;$('#feed').classList.remove('clean');
  buildFeed();
}
function buildFeed(){
  releaseFeed();
  F.list=feedOrder(F.source,F.mode);F.cur=-1;
  $('#fTabs').querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===F.mode));
  drawSound();
  const showHint=!cfg.feedHinted&&F.list.length>1;
  $('#fScroll').innerHTML=F.list.map((it,k)=>{
    const fill=it.w&&it.h&&it.h/it.w>=1.3;
    return `<div class="f-item${fill?' fill':''}" data-k="${k}">
      ${it.thumb?`<img class="f-bg${thumbs[it.id]?' ld':''}" data-t="${it.id}" ${thumbs[it.id]?`src="${thumbs[it.id]}"`:''} alt="">`:''}
      <div class="f-media"><div class="spin"></div></div>
      <div class="f-play">${I.playFill}</div>
      <div class="f-shade"></div>
      <div class="f-cap">${feedChip(it)}<b>${relDate(it.date)}${it.album?` · ${esc(it.album)}`:''}</b><span>${it.type==='video'&&it.dur?fmtTime(it.dur)+' · ':''}${esc(it.name)}</span></div>
      <div class="f-rail">
        <button data-f="like" class="${it.fav?'liked':''}" aria-label="Star"><span class="r">${I.heartLine}</span>${it.fav?'Starred':'Star'}</button>
        <button data-f="album" aria-label="Move to album"><span class="r">${I.folder}</span>Album</button>
        <button data-f="share" aria-label="Save or share"><span class="r">${I.share}</span>Share</button>
        <button data-f="del" aria-label="Delete"><span class="r">${I.trash}</span>Delete</button>
      </div>
      ${it.type==='video'?'<div class="f-prog"><i></i></div>':''}
      ${k===0&&showHint?`<div class="f-hint">${I.up}Swipe up</div>`:''}
    </div>`}).join('')+`<div class="f-item f-end"><div><b>End of review</b><p>${F.list.length} item${F.list.length>1?'s':''} · ${F.mode==='foryou'&&!F.album?'reshuffle for a new order':'all items reviewed'}</p>
      <button class="btn" data-f="again">${F.mode==='foryou'&&!F.album?'Reshuffle':'Back to the top'}</button></div></div>`;
  F.els=[...$('#fScroll').children];
  $('#fScroll').scrollTop=0;
  F.io?.disconnect();
  F.io=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting&&e.intersectionRatio>=.6){const k=+e.target.dataset.k;if(!isNaN(k))feedActivate(k);else F.els[F.cur]?.querySelector('video')?.pause()}},{root:$('#fScroll'),threshold:[.6]});
  F.els.forEach(el=>F.io.observe(el));
  feedActivate(0);
}
async function feedLoad(k){
  const it=F.list[k],el=F.els[k];if(!it||!el||el.dataset.st)return;
  el.dataset.st='loading';
  try{
    if(!F.urls[it.id]){
      const rec=await get(it.id);if(!rec)throw new Error('missing');
      const blob=new Blob([await unseal(rec)],{type:it.mime||''});
      if(!DEK||$('#feed').hidden)return;
      F.blobs[it.id]=blob;F.urls[it.id]=URL.createObjectURL(blob);
    }
    if(el.dataset.st!=='loading')return;
    const box=el.querySelector('.f-media'),u=F.urls[it.id];
    if(it.type==='video'){
      box.innerHTML=`<video src="${u}" playsinline loop preload="auto" muted></video>`;
      const v=box.querySelector('video'),bar=el.querySelector('.f-prog i');
      v.ontimeupdate=()=>{if(bar&&v.duration)bar.style.width=(v.currentTime/v.duration*100)+'%'};
      if(k===F.cur)feedPlay(v);
    }else{
      box.innerHTML=`<img src="${u}" alt="">`;
      box.querySelector('img').onerror=()=>{box.innerHTML='<div class="f-err">This browser can\'t show this format.</div>'};
    }
    el.dataset.st='ready';
  }catch(e){console.warn('feed',e);el.dataset.st='err';el.querySelector('.f-media').innerHTML='<div class="f-err">Could not open this file.</div>'}
}
function feedUnload(k){
  const it=F.list[k],el=F.els[k];if(!it||!el||!el.dataset.st)return;
  el.querySelector('.f-media').innerHTML='<div class="spin"></div>';delete el.dataset.st;el.classList.remove('paused');
  if(F.urls[it.id]){URL.revokeObjectURL(F.urls[it.id]);delete F.urls[it.id];delete F.blobs[it.id]}
}
async function feedPlay(v){
  v.muted=F.muted;
  try{await v.play()}catch{ if(!v.muted){v.muted=true;F.muted=true;drawSound();try{await v.play()}catch{}} }
}
function feedActivate(k){
  if(k===F.cur){const v=F.els[k]?.querySelector('video');if(v&&v.paused&&!F.els[k].classList.contains('paused'))feedPlay(v);return}
  const prev=F.els[F.cur];if(prev){prev.classList.remove('on','paused');prev.querySelector('video')?.pause()}
  F.cur=k;const el=F.els[k];if(!el)return;
  el.classList.add('on');
  if(k>0&&!cfg.feedHinted){cfg.feedHinted=true;saveCfg();F.els[0]?.querySelector('.f-hint')?.remove()}
  const v=el.querySelector('video');if(v){v.currentTime=0;feedPlay(v)}
  for(let j=k-1;j<=k+2;j++)feedLoad(j);
  F.els.forEach((_,j)=>{if(j<k-3||j>k+4)feedUnload(j)});
}
function drawSound(){
  const hasVideo=F.list.some(i=>i.type==='video');
  $('#fSound').style.visibility=hasVideo?'visible':'hidden';
  $('#fSound').innerHTML=F.muted?I.soundOff:I.soundOn;$('#fSound').setAttribute('aria-label',F.muted?'Turn sound on':'Mute');
}
function releaseFeed(){
  F.io?.disconnect();F.io=null;
  for(const id in F.urls)URL.revokeObjectURL(F.urls[id]);F.urls={};F.blobs={};
  $('#fScroll').querySelectorAll('video').forEach(v=>v.pause());
  $('#fScroll').innerHTML='';F.els=[];F.cur=-1;
}
function closeFeed(silent){
  if($('#feed').hidden)return;
  releaseFeed();$('#feed').hidden=true;if(!silent)render();
}
function feedLike(el,on){
  const it=vault.items.find(i=>i.id===F.list[+el.dataset.k]?.id);if(!it)return;
  it.fav=on??!it.fav;saveVault();F.list[+el.dataset.k]=it;
  const b=el.querySelector('[data-f=like]');b.classList.toggle('liked',it.fav);b.lastChild.textContent=it.fav?'Starred':'Star';
}
function burst(el,x,y){
  const r=el.getBoundingClientRect();
  const h=document.createElementNS('http://www.w3.org/2000/svg','svg');h.setAttribute('viewBox','0 0 24 24');h.setAttribute('class','f-burst');
  h.innerHTML='<path d="M12 3.5l2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z"/>';
  h.style.left=(x-r.left)+'px';h.style.top=(y-r.top)+'px';h.style.setProperty('--r',(Math.random()*30-15)+'deg');
  el.appendChild(h);setTimeout(()=>h.remove(),900);
}
function feedTogglePlay(el){
  const v=el.querySelector('video');
  if(!v){$('#feed').classList.toggle('clean');return}
  if(v.paused){feedPlay(v);el.classList.remove('paused')}else{v.pause();el.classList.add('paused')}
}
// taps: single = play/pause (video) or hide UI (photo); double = like with a heart burst
$('#fScroll').addEventListener('click',async e=>{
  const btn=e.target.closest('[data-f]');const el=e.target.closest('.f-item');
  if(btn){
    const f=btn.dataset.f;
    if(f==='again'){if(F.mode==='foryou'&&!F.album)buildFeed();else $('#fScroll').scrollTo({top:0,behavior:'smooth'});return}
    const it=F.list[+el.dataset.k];
    if(f==='like')feedLike(el);
    else if(f==='album')pickAlbum([it.id],()=>{const n=vault.items.find(i=>i.id===it.id);F.list[+el.dataset.k]=n;el.querySelector('.f-cap b').textContent=relDate(n.date)+(n.album?` · ${n.album}`:'')});
    else if(f==='share'){const b=F.blobs[it.id];if(!b){toast('Still opening…');return}await saveFile(new File([b],it.name,{type:it.mime}))}
    else if(f==='del'){
      const k=+el.dataset.k;feedUnload(k);removeItems([it.id]);
      F.list.splice(k,1);el.remove();F.els=[...$('#fScroll').children];F.els.forEach((x,j)=>{if(x.dataset.k!==undefined&&!x.classList.contains('f-end'))x.dataset.k=j});
      F.cur=-1;if(!F.list.length){closeFeed();return}
      feedActivate(Math.min(k,F.list.length-1));
    }
    return;
  }
  if(!el||el.classList.contains('f-end'))return;
  const now=Date.now();
  if(F.tap&&now-F.tap.t<300&&Math.hypot(e.clientX-F.tap.x,e.clientY-F.tap.y)<40){
    clearTimeout(F.tap.timer);F.tap=null;burst(el,e.clientX,e.clientY);feedLike(el,true);return;
  }
  F.tap={t:now,x:e.clientX,y:e.clientY,timer:setTimeout(()=>{F.tap=null;feedTogglePlay(el)},300)};
});
$('#fClose').onclick=()=>closeFeed();
$('#fSound').onclick=()=>{F.muted=!F.muted;drawSound();const el=F.els[F.cur],v=el?.querySelector('video');if(v){v.muted=F.muted;if(v.paused){feedPlay(v);el.classList.remove('paused')}}};
$('#fTabs').onclick=e=>{const b=e.target.closest('[data-mode]');if(!b||b.dataset.mode===F.mode)return;F.mode=cfg.feedMode=b.dataset.mode;saveCfg();buildFeed()};
function feedKey(e){
  const sc=$('#fScroll'),h=sc.clientHeight;
  if(e.key==='ArrowDown'||e.key==='j'){e.preventDefault();sc.scrollTo({top:(F.cur+1)*h,behavior:'smooth'})}
  else if(e.key==='ArrowUp'||e.key==='k'){e.preventDefault();sc.scrollTo({top:Math.max(0,F.cur-1)*h,behavior:'smooth'})}
  else if(e.key===' '){e.preventDefault();const el=F.els[F.cur];if(el)feedTogglePlay(el)}
  else if(e.key==='m')$('#fSound').click();
  else if(e.key==='l'){const el=F.els[F.cur];if(el&&!el.classList.contains('f-end'))feedLike(el)}
  else if(e.key==='Escape'){if($('#layer .scrim'))closeSheet();else closeFeed()}
}

/* ================= backup & restore =================
   File format (.stash):  "STASHBK1" | uint32 header length | header JSON | (iv, ciphertext) per record
   The header holds the PIN-wrapped key and record sizes. All content stays encrypted, so a backup is
   as safe as the vault and is opened with the PIN you had when it was made. */
const ago=t=>{const d=Math.floor((Date.now()-t)/DAY);return d<1?'today':d===1?'yesterday':d+' days ago'};
function backupStatus(){
  const lb=lastBk();if(!lb)return 'Never backed up';
  const missing=items().filter(i=>(i.added||0)>lb).length;
  return `Last backup ${ago(lb)}${missing?` · ${missing} new item${missing>1?'s':''} not in it`:''}`;
}
function needsBackup(){
  const lb=lastBk(),live=items();
  if(!live.length||cfg.nagUntil>Date.now())return false;
  if(!lb)return true;
  return live.some(i=>(i.added||0)>lb)&&Date.now()-lb>3*DAY;
}
function progressSheet(title,lead){
  const sh=openSheet(`<h4>${title}</h4><p class="lead">${lead}</p><div class="qi"><div class="m"><div class="bar"><i></i></div><div class="st"></div></div></div><div class="pact"></div>`);
  return {sh,
    set(f,txt){sh.querySelector('.bar i').style.width=Math.round(f*100)+'%';if(txt!=null)sh.querySelector('.st').textContent=txt},
    done(t,l,btns){sh.querySelector('h4').textContent=t;sh.querySelector('.lead').innerHTML=l;sh.querySelector('.qi').hidden=true;sh.querySelector('.pact').innerHTML=btns||'<button class="btn" data-close>Done</button>';
      sh.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeSheet)}};
}
async function exportBackup(){
  const live=items();
  if(!live.length){toast('Nothing to back up yet');return}
  busy++;importing=true;
  const P=progressSheet('Preparing backup…','Your files stay encrypted inside the backup.');
  try{
    await saveChain;
    // Recently deleted items are left out of backups
    const keys=['meta',...live.flatMap(i=>i.thumb?[i.id,i.id+'.t']:[i.id])];
    const entries=[],parts=[];
    for(let n=0;n<keys.length;n++){
      const rec=keys[n]==='meta'?await seal(te.encode(JSON.stringify({...vault,items:live}))):await get(keys[n]);if(!rec)continue;
      const ct=rec.ct instanceof Blob?rec.ct:new Blob([rec.ct]);
      entries.push({k:keys[n],i:rec.iv.byteLength,c:ct.size});parts.push(rec.iv,ct);
      P.set((n+1)/keys.length,`${n+1} of ${keys.length}`);
    }
    const K=keyInfo();
    const header=te.encode(JSON.stringify({v:1,app:'stash',created:Date.now(),count:live.length,
      key:{salt:K.salt,wiv:K.wiv,wrapped:K.wrapped,iter:K.iter},entries}));
    const len=new Uint8Array(4);new DataView(len.buffer).setUint32(0,header.length);
    const blob=new Blob([te.encode('STASHBK1'),len,header,...parts],{type:'application/octet-stream'});
    const file=new File([blob],`Arkiv-backup-${new Date().toISOString().slice(0,10)}.arkiv`,{type:'application/octet-stream'});
    const n=live.length;
    P.done('Backup ready',`${n} item${n>1?'s':''} · ${fmtSize(file.size)}. Save it somewhere off this phone, like <b style="color:var(--ink)">iCloud Drive</b> in Files. To open it you'll need <b style="color:var(--ink)">the PIN you have now</b>.`,
      '<button class="btn" id="bkSave">Save backup</button><button class="btn sec" data-close>Cancel</button>');
    P.sh.querySelector('#bkSave').onclick=async()=>{         // fresh tap = user gesture for the share sheet
      if(await saveFile(file)){setLastBk(Date.now());cfg.nagUntil=0;saveCfg();closeSheet();render();toast('Backup saved')}
    };
  }catch(e){console.error(e);P.done('Backup failed','Something went wrong while reading the vault. Try again.')}
  finally{busy--;importing=false}
}
async function parseBackup(file){
  if(file.size<12||td.decode(await file.slice(0,8).arrayBuffer())!=='STASHBK1')throw Object.assign(new Error('not a backup'),{user:'That file isn\'t an Arkiv backup.'});
  const len=new DataView(await file.slice(8,12).arrayBuffer()).getUint32(0);
  const h=JSON.parse(td.decode(await file.slice(12,12+len).arrayBuffer()));
  let pos=12+len;for(const e of h.entries){e.p=pos;pos+=e.i+e.c}
  if(pos!==file.size)throw Object.assign(new Error('size mismatch'),{user:'This backup looks incomplete or damaged.'});
  h.byKey=Object.fromEntries(h.entries.map(e=>[e.k,e]));
  return h;
}
const recAt=async(file,e)=>({iv:new Uint8Array(await file.slice(e.p,e.p+e.i).arrayBuffer()),ct:new Blob([await file.slice(e.p+e.i,e.p+e.i+e.c).arrayBuffer()])});
function askPin(title,lead,check){              // resolves with the result of check(pin), or null if dismissed
  return new Promise(res=>{
    const sh=openSheet(`<h4>${title}</h4><p class="lead">${lead}</p>
      <input class="field" id="ap" type="password" inputmode="numeric" maxlength="${PIN_LEN}" autocomplete="off" placeholder="PIN">
      <button class="btn" id="apGo">Continue</button>`);
    const inp=sh.querySelector('#ap'),go=sh.querySelector('#apGo');setTimeout(()=>inp.focus(),60);
    const scrim=sh.parentElement;new MutationObserver((_,o)=>{if(!scrim.isConnected){o.disconnect();res(null)}}).observe($('#layer'),{childList:true});
    const tryit=async()=>{go.disabled=true;go.textContent='Checking…';const r=await check(inp.value);go.disabled=false;go.textContent='Continue';
      if(r){res(r);}else{inp.value='';inp.classList.add('bad');inp.placeholder='Wrong PIN';inp.focus()}};
    go.onclick=tryit;inp.oninput=()=>{inp.classList.remove('bad');if(inp.value.length===PIN_LEN)tryit()};
  });
}
async function readBackupFile(){
  const [file]=await pickFile('',false);if(!file)return null;
  try{return {file,h:await parseBackup(file)}}catch(e){console.warn(e);toast(e.user||'Could not read that file');return null}
}
// First run: adopt the backup as this device's vault (records are copied as-is, no re-encryption).
async function restoreFresh(){
  const b=await readBackupFile();if(!b)return;
  const {file,h}=b;
  const dek=await askPin('Restore backup',`${h.count} item${h.count===1?'':'s'} from ${longDate(h.created)}. Enter the PIN you had when this backup was made. It becomes your PIN on this device.`,pin=>unwrapWith(h.key,pin));
  if(!dek)return;
  busy++;importing=true;
  const P=progressSheet('Restoring…','Keep Arkiv open.');
  try{
    for(let n=0;n<h.entries.length;n++){const e=h.entries[n];await put(e.k,await recAt(file,e));P.set((n+1)/h.entries.length,`${n+1} of ${h.entries.length}`)}
    cfg={settings:{autolock:true},created:Date.now(),fails:0,salt:h.key.salt,wiv:h.key.wiv,wrapped:h.key.wrapped,iter:h.key.iter,lastBackup:h.created};
    saveCfg();DEK=dek;MODE='main';await loadVault();closeSheet();navigator.storage?.persist?.();enterApp();toast(`Restored ${vault.items.length} items`);
  }catch(e){console.error(e);P.done('Restore failed',e?.name==='QuotaExceededError'?'Not enough storage on this device.':'The backup could not be restored.')}
  finally{busy--;importing=false}
}
// Existing vault: decrypt with the backup's key, re-encrypt with this vault's key, skip items already here.
async function restoreMerge(){
  const b=await readBackupFile();if(!b)return;
  const {file,h}=b;
  const bdek=await askPin('Restore backup',`${h.count} item${h.count===1?'':'s'} from ${longDate(h.created)}. Enter the PIN that was set when this backup was made.`,pin=>unwrapWith(h.key,pin));
  if(!bdek)return;
  busy++;importing=true;
  const P=progressSheet('Restoring…','Re-encrypting with this vault\'s key. Keep Arkiv open.');
  let added=0;
  try{
    const meta=JSON.parse(td.decode(await decryptWith(bdek,await recAt(file,h.byKey.meta))));
    const have=new Set(vault.items.map(i=>i.id));const todo=meta.items.filter(i=>!have.has(i.id)&&!i.deletedAt);
    for(let n=0;n<todo.length;n++){
      const it=todo[n];
      for(const k of [it.id,it.id+'.t']){const e=h.byKey[k];if(e)await put(k,await seal(await decryptWith(bdek,await recAt(file,e))))}
      vault.items.push(it);added++;
      if(it.album&&!vault.albums.includes(it.album))vault.albums.push(it.album);
      await saveVault();P.set((n+1)/todo.length,`${n+1} of ${todo.length}`);
    }
    for(const a of meta.albums)if(!vault.albums.includes(a))vault.albums.push(a);
    await saveVault();loadThumbs();render();
    P.done('Restore complete',added?`Added ${added} item${added>1?'s':''}. ${meta.items.length-added?`${meta.items.length-added} were already here.`:''}`:'Everything in this backup is already in your vault.');
  }catch(e){console.error(e);await saveVault();render();P.done('Restore stopped',`${added} item${added===1?'':'s'} added before an error${e?.name==='QuotaExceededError'?': the device is out of storage':''}.`)}
  finally{busy--;importing=false}
}
$('#restoreLink').onclick=restoreFresh;

/* ================= welcome (browser tab, no vault yet) ================= */
const isBrowserTab=()=>!(matchMedia('(display-mode: standalone)').matches||navigator.standalone);
const UA=navigator.userAgent;
const isIOS=/iPhone|iPad|iPod/.test(UA)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isAndroid=/Android/i.test(UA);
let installEvt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(!$('#welcome').hidden)drawInstall()});
window.addEventListener('appinstalled',()=>{installEvt=null;if(!$('#welcome').hidden)drawInstall(true)});
const SHARE='<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
const PLUSBOX='<svg viewBox="0 0 24 24" style="color:var(--ink)"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/></svg>';
function drawInstall(installed){
  const c=$('#wInstall');
  if(installed){c.innerHTML=`<h4>Installed</h4><p class="lead" style="margin:0">Open Arkiv from your home screen to get started.</p>`;return}
  if(isIOS){
    const safari=!/CriOS|FxiOS|EdgiOS|OPiOS/.test(UA);
    c.innerHTML=`<h4>Install it first</h4><p class="lead">Arkiv works best as an app on your home screen. It opens full-screen, works offline and can unlock with Face ID.</p>
      <ol class="w-steps">
        <li><span>Tap <span class="kbd">${SHARE}Share</span> ${safari?'in Safari\'s toolbar':'in your browser\'s menu'}</span></li>
        <li><span>Scroll down and tap <span class="kbd">${PLUSBOX}Add to Home Screen</span></span></li>
        <li><span>Open <b>Arkiv</b> from your home screen and create your PIN</span></li>
      </ol>`;
  }else if(isAndroid){
    c.innerHTML=`<h4>Install it first</h4><p class="lead">Arkiv works best as an app on your home screen. It opens full-screen, works offline and can unlock with your fingerprint.</p>
      ${installEvt?'<button class="btn" id="wInstallBtn">Install Arkiv</button>':`<ol class="w-steps">
        <li><span>Tap the <span class="kbd">⋮</span> menu in your browser</span></li>
        <li><span>Tap <span class="kbd">Install app</span> or <span class="kbd">Add to Home screen</span></span></li>
        <li><span>Open <b>Arkiv</b> from your home screen and create your PIN</span></li></ol>`}`;
  }else{
    c.innerHTML=`<h4>Best on your phone</h4><p class="lead">Open <b style="color:var(--ink)">${esc(location.host+location.pathname)}</b> on your phone and add it to your home screen. You can also use Arkiv right here in this browser${installEvt?' or install it as a desktop app':''}.</p>
      ${installEvt?'<button class="btn sec" id="wInstallBtn">Install on this computer</button>':''}`;
  }
  const b=$('#wInstallBtn');
  if(b)b.onclick=async()=>{const e=installEvt;if(!e)return;e.prompt();const r=await e.userChoice;installEvt=null;if(r.outcome==='accepted')drawInstall(true);else drawInstall()};
}
function showWelcome(){
  drawInstall();
  // on a computer, using it in the browser is a normal choice; on a phone it's the fallback
  $('#wBrowser').textContent=isIOS||isAndroid?'Continue in the browser instead':'Get started';
  $('#wBrowser').className=isIOS||isAndroid?'btn sec':'btn';
  $('#lock').hidden=true;$('#welcome').hidden=false;
}
$('#wBrowser').onclick=()=>{$('#welcome').hidden=true;$('#lock').hidden=false;lockScreen()};
$('#wRestore').onclick=()=>restoreFresh();
$('#lockBack').onclick=()=>{firstPin=null;showWelcome()};

/* ================= boot ================= */
if(!window.isSecureContext||!crypto?.subtle){
  $('#lockMsg').textContent='Open Arkiv over HTTPS';
  $('#lockHint').textContent='Encryption only works on a secure (https://) address.';
  drawKeypad();$('#keypad').classList.add('off');
}else if(!cfg&&isBrowserTab())showWelcome();
else lockScreen();

if('serviceWorker' in navigator&&window.isSecureContext){
  navigator.serviceWorker.register('sw.js').catch(e=>console.warn('SW',e));
}
