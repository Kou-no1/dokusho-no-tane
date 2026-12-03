/* Captioned usage video; loaded only when requested. */
(function(){
'use strict';
const button=document.getElementById('guideButton');
if(!button)return;
let url=null;
button.addEventListener('click',async()=>{
 openDialog('どくしょのたねの使い方', '<div class="guide-dialog"><video id="readingGuideVideo" class="guide-video" controls playsinline preload="metadata" poster="assets/forest.webp" aria-label="使い方動画（字幕付き）"></video><p id="guideStatus" role="status">動画を読み込んでいます…</p><p>約35秒・字幕付き・音声なし</p><details><summary>文字で使い方を見る</summary><ol><li>本をきろくするを押す。</li><li>カメラで978・979から始まるISBNを読み取るか、ISBNを手入力して検索。</li><li>情報を確認して読書の状態を選び、記録する。</li><li>家族を追加したいときは「＋ 家族を追加」。</li><li>つみあげ・読書の森で成長を確認。</li><li>学校では上部の「学校」ボタンで個人用に切り替える。</li></ol></details></div>');
 const video=document.getElementById('readingGuideVideo'),status=document.getElementById('guideStatus');
 const watch=new MutationObserver(()=>{if(!video.isConnected||!document.getElementById('overlay').classList.contains('open')){video.pause();watch.disconnect()}});
 watch.observe(document.getElementById('overlay'),{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
 try{
  if(!url){const r=await fetch('assets/guide.mp4.b64');if(!r.ok)throw Error('video');const base=(await r.text()).trim();const bytes=Uint8Array.from(atob(base),c=>c.charCodeAt(0));url=URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}))}
  if(!video.isConnected||!document.getElementById('overlay').classList.contains('open'))return;
  video.src=url;status.textContent='▶ を押して再生してください。';video.addEventListener('error',()=>status.textContent='動画を再生できません。下の文字ガイドをご利用ください。');
 }catch(e){status.textContent='動画を読み込めませんでした。下の文字ガイドをご利用ください。'}
});
window.addEventListener('pagehide',()=>{if(url){URL.revokeObjectURL(url);url=null}});
})();
