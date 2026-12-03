/* ISBN lookup and opt-in camera scanner. */
(function(){
'use strict';
const byId=id=>document.getElementById(id);
const normalize=x=>String(x||'').replace(/[０-９]/g,c=>String(c.charCodeAt(0)-65296)).replace(/[\s\-‐‑–—]/g,'').toUpperCase();
function isbn13(input){
 const s=normalize(input);
 if(/^\d{9}[\dX]$/.test(s)){
  if([...s].reduce((n,c,i)=>n+(c==='X'?10:Number(c))*(10-i),0)%11)return null;
  const base='978'+s.slice(0,9);return base+((10-[...base].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10)%10);
 }
 if(!/^97[89]\d{10}$/.test(s))return null;
 return [...s].reduce((n,c,i)=>n+Number(c)*(i%2?3:1),0)%10===0?s:null;
}
let libPromise=null,session=null;
function loadScanner(){
 if(window.Html5Qrcode)return Promise.resolve();
 if(!libPromise)libPromise=new Promise((resolve,reject)=>{
  const tag=document.createElement('script');tag.src='https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';tag.async=true;
  let timer=setTimeout(()=>{tag.remove();reject(new Error('timeout'))},12000);
  tag.onload=()=>{clearTimeout(timer);window.Html5Qrcode?resolve():reject(new Error('library'))};
  tag.onerror=()=>{clearTimeout(timer);tag.remove();reject(new Error('network'))};
  document.head.append(tag);
 }).catch(err=>{libPromise=null;throw err});
 return libPromise;
}
async function stopCamera(s=session){
 if(!s)return;
 s.cancelled=true;if(session===s)session=null;
 if(s.starting)try{await s.starting}catch{}
 if(s.scanner){try{if(s.scanner.isScanning)await s.scanner.stop()}catch{}try{s.scanner.clear()}catch{}}
 if(s.reader?.isConnected)s.reader.hidden=true;
 if(s.form?.isConnected){const b=s.form.querySelector('[data-isbn-camera]');if(b)b.disabled=false;const c=s.form.querySelector('[data-isbn-stop]');if(c)c.hidden=true}
}
async function json(url,signal){
 const c=new AbortController(),abort=()=>c.abort();if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});
 const timer=setTimeout(abort,8000);
 try{const r=await fetch(url,{signal:c.signal,credentials:'omit'});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(timer);signal.removeEventListener('abort',abort)}
}
async function lookupISBN(isbn,signal){
 let reached=false;
 try{
  const rows=await json('https://api.openbd.jp/v1/get?isbn='+encodeURIComponent(isbn),signal);reached=true;
  const book=rows?.[0],sum=book?.summary;
  if(sum?.title){const ext=book?.onix?.DescriptiveDetail?.Extent||[];const entry=ext.find(x=>['00','08','11'].includes(String(x.ExtentType))&&String(x.ExtentUnit)==='03');return {title:sum.title,author:sum.author||'',pages:Number(entry?.ExtentValue)||0,source:'openBD（国立国会図書館等の書誌）'}}
 }catch(e){if(signal.aborted)throw e}
 try{
  const key='ISBN:'+isbn;const books=await json('https://openlibrary.org/api/books?bibkeys='+encodeURIComponent(key)+'&format=json&jscmd=data',signal);reached=true;
  const b=books?.[key];if(b?.title)return {title:b.title,author:(b.authors||[]).map(x=>x.name).filter(Boolean).join('、'),pages:Number(b.number_of_pages)||0,source:'Open Library'};
 }catch(e){if(signal.aborted)throw e}
 if(!reached)throw Error('network');return null;
}
function setup(form){
 if(!form||form.dataset.isbnReady)return;
 form.dataset.isbnReady='1';
 const input=form.elements.isbn;
 const ui=document.createElement('div');ui.className='isbn-tools full';
 ui.innerHTML='<div class="isbn-title">バーコードで本をさがす</div><p>本の裏の「978」または「979」から始まる上段のバーコードを読み取ろう。</p><div class="isbn-buttons"><button type="button" class="primary" data-isbn-camera>カメラで読み取る</button><button type="button" class="secondary" data-isbn-search>ISBNで検索</button><button type="button" class="secondary" data-isbn-stop hidden>カメラを閉じる</button></div><div id="isbnReader" class="isbn-reader" hidden></div><div class="isbn-status" role="status" aria-live="polite"></div><small>検索時はISBNのみ書誌サービスに送信します。カメラ映像は端末内で処理します。</small>';
 form.querySelector('.fields').insertBefore(ui,form.elements.title.closest('label'));
 const isbnLabel=input.closest('label');ui.insertBefore(isbnLabel,ui.querySelector('.isbn-buttons'));isbnLabel.firstChild.textContent='ISBN番号（手入力もできます）';input.placeholder='978… または 10桁のISBN';
 const camera=ui.querySelector('[data-isbn-camera]'),search=ui.querySelector('[data-isbn-search]'),stop=ui.querySelector('[data-isbn-stop]'),reader=byId('isbnReader'),status=ui.querySelector('.isbn-status');
 let query=null;
 const active=()=>form.isConnected&&byId('overlay')?.classList.contains('open');
 const say=x=>{if(active())status.textContent=x};
 async function runLookup(){
  const code=isbn13(input.value);
  if(!code){say('正しいISBN（10桁または13桁）を入力してね。');return}
  input.value=code;query?.abort();const c=new AbortController();query=c;search.disabled=true;say('本の情報をさがしています…');
  try{
   const b=await lookupISBN(code,c.signal);
   if(!active()||c.signal.aborted||isbn13(input.value)!==code)return;
   if(!b){say('本が見つかりませんでした。書名を手入力できます。');return}
   if(form.elements.title.value.trim()&&form.elements.title.value.trim()!==b.title&&!confirm('検索した本の情報で書名・著者・ページ数を更新しますか？')){say('入力済みの内容を残しました。');return}
   form.elements.title.value=b.title.slice(0,150);if(b.author)form.elements.author.value=b.author.slice(0,100);
   if(Number.isFinite(b.pages)&&b.pages>0&&b.pages<=100000){form.elements.pages.value=Math.floor(b.pages);form.elements.pages.dispatchEvent(new Event('input',{bubbles:true}))}
   say('見つかったよ！ 内容を確認して「きろくする」を押してね。 出典：'+b.source);
  }catch(e){if(!c.signal.aborted)say('通信できませんでした。再試行するか、手入力してください。')}
  finally{if(query===c){query=null;search.disabled=false}}
 }
 search.onclick=runLookup;input.addEventListener('input',()=>{query?.abort();search.disabled=false;status.textContent=''});
 stop.onclick=()=>{stopCamera();say('カメラを閉じました。ISBNを手入力することもできます。')};
 camera.onclick=async()=>{
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia){say('この端末ではカメラを利用できません。ISBNを手入力してください。');return}
  await stopCamera();if(!active())return;
  const s={form,reader,cancelled:false,scanner:null,starting:null};session=s;camera.disabled=true;stop.hidden=false;reader.hidden=false;say('カメラの使用を許可してください。');
  try{
   await loadScanner();if(s.cancelled||!active()){await stopCamera(s);return}
   const scanner=s.scanner=new Html5Qrcode('isbnReader',{formatsToSupport:[Html5QrcodeSupportedFormats.EAN_13],verbose:false});
   s.starting=scanner.start({facingMode:'environment'},{fps:8,qrbox:(w,h)=>({width:Math.max(1,Math.floor(w*.9)),height:Math.max(1,Math.floor(Math.min(h*.65,130)))})},raw=>{
    if(s.cancelled||!active())return;
    const code=isbn13(raw);if(!code){say('ISBNではないバーコードです。978／979から始まる方をかざしてね。');return}
    input.value=code;stopCamera(s);runLookup();
   },()=>{});
   await s.starting;if(s.cancelled||!active()){await stopCamera(s);return}say('本のバーコードを枠の中に入れてね。');
  }catch(e){await stopCamera(s);say('カメラを使えませんでした。許可設定を確認するか、ISBNを入力してください。')}
 };
 const watch=new MutationObserver(()=>{if(!active()){query?.abort();if(session?.form===form)stopCamera();watch.disconnect()}});
 watch.observe(byId('overlay'),{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
}
const overlay=byId('overlay');
new MutationObserver(()=>{if(overlay.classList.contains('open'))setup(byId('bookForm'))}).observe(overlay,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
window.addEventListener('pagehide',()=>stopCamera());document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera()});
})();
