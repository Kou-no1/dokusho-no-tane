/* Usage guide: prefer a prerecorded VOICEVOX MP4, otherwise offer optional device narration. */
(function(){
'use strict';
const button=document.getElementById('guideButton');
if(!button)return;
const cues=[
 [0,'まずは、本をきろくする、を押そう。'],
 [6,'本の裏にある、上のバーコードを読み取ろう。'],
 [12,'本の名前とページ数を確認して、きろくしよう。'],
 [18,'家族を追加すれば、みんなで読書を楽しめるよ。'],
 [24,'つみあげで、読んだ本の高さを見てみよう。'],
 [30,'学校では、学校モードに切り替えよう。']
];
let media=null;
const synth=window.speechSynthesis;
function chooseVoice(){
 const list=synth?.getVoices().filter(v=>/^ja(?:[-_]|$)/i.test(v.lang))||[];
 return list.find(v=>v.localService&&/kyoko|nanami|haruka|ayumi|女性/i.test(v.name))||list.find(v=>v.localService)||list[0];
}
async function loadVideo(path){
 const res=await fetch(path,{cache:'no-cache'});
 if(!res.ok)throw Error('video');
 const base=(await res.text()).trim();
 if(!base.startsWith('AAAA'))throw Error('bad media');
 const bytes=Uint8Array.from(atob(base),c=>c.charCodeAt(0));
 return URL.createObjectURL(new Blob([bytes],{type:'video/mp4'}));
}
button.addEventListener('click',async()=>{
 openDialog('どくしょのたねの使い方', '<div class="guide-dialog"><video id="readingGuideVideo" class="guide-video" controls playsinline preload="metadata" poster="assets/forest.webp" aria-label="使い方動画（字幕付き）"></video><p id="guideStatus" role="status">動画を読み込んでいます…</p><button id="narratedGuidePlay" type="button" class="primary" disabled>▶ 音声付きで再生</button><label><input type="checkbox" id="guideNarration" checked disabled> ナレーションを聞く</label><p id="guideCredit" class="note">約35秒・字幕付き</p><details><summary>文字で使い方を見る</summary><ol><li>本をきろくするを押す。</li><li>カメラで978・979から始まるISBNを読み取るか、ISBNを手入力して検索。</li><li>情報を確認して読書の状態を選び、記録する。</li><li>家族を追加したいときは「＋ 家族を追加」。</li><li>つみあげ・読書の森で成長を確認。</li><li>学校では上部の「学校」ボタンで個人用に切り替える。</li></ol></details></div>');
 const video=document.getElementById('readingGuideVideo'),status=document.getElementById('guideStatus'),play=document.getElementById('narratedGuidePlay'),narration=document.getElementById('guideNarration'),credit=document.getElementById('guideCredit');
 const active=()=>video.isConnected&&document.getElementById('overlay').classList.contains('open');
 let cue=-1,ownedUtterance=null,embedded=false,ready=false,deviceEnabled=false;
 function stopSpeech(){if(ownedUtterance){ownedUtterance=null;synth?.cancel()}}
 function readCue(){
  if(!active()||!ready||embedded||!deviceEnabled||!narration.checked||video.paused||video.seeking||video.ended)return;
  let i=cues.length-1;while(i>0&&video.currentTime<cues[i][0])i--;
  if(i===cue)return;
  stopSpeech();cue=i;
  if(video.currentTime-cues[i][0]>1.7)return;
  const voice=chooseVoice();
  if(!voice){status.textContent='日本語音声が見つかりません。端末の読み上げ設定をご確認ください。字幕でもご覧いただけます。';return}
  const u=new SpeechSynthesisUtterance(cues[i][1]);u.lang='ja-JP';u.voice=voice;u.rate=Math.max(.5,Math.min(2,.95*video.playbackRate));u.pitch=1;u.volume=1;ownedUtterance=u;
  u.onend=()=>{if(ownedUtterance===u)ownedUtterance=null};
  u.onerror=e=>{if(ownedUtterance!==u)return;ownedUtterance=null;if(e.error!=='canceled'&&e.error!=='interrupted'&&active())status.textContent='端末の音声を再生できません。字幕でご覧ください。'};
  synth.speak(u);
 }
 function paused(){stopSpeech();cue=-1}
 const onHide=()=>{if(document.hidden){video.pause();paused()}};
 const watch=new MutationObserver(()=>{if(!active()){video.pause();paused();document.removeEventListener('visibilitychange',onHide);watch.disconnect()}});
 watch.observe(document.getElementById('overlay'),{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
 document.addEventListener('visibilitychange',onHide);
 video.addEventListener('timeupdate',readCue);video.addEventListener('play',readCue);
 video.addEventListener('pause',paused);video.addEventListener('ended',paused);video.addEventListener('seeking',paused);
 video.addEventListener('seeked',readCue);
 video.addEventListener('ratechange',()=>{paused();readCue()});
 video.addEventListener('volumechange',()=>{if(!embedded&&video.muted){narration.checked=false;paused()}});
 narration.onchange=()=>{if(embedded){video.muted=!narration.checked;return}deviceEnabled=narration.checked;if(!deviceEnabled)paused();else{cue=-1;readCue()}};
 play.onclick=()=>{if(!ready)return;narration.checked=true;if(embedded)video.muted=false;else deviceEnabled=true;if(video.ended||video.currentTime>0.2)video.currentTime=0;cue=-1;video.play().then(readCue).catch(()=>status.textContent='動画の▶ボタンから再生してください。')};
 try{
  if(!media){
   try{
    const src=await loadVideo('assets/guide-voice.mp4.b64');
    let source='VOICEVOX:東北ずん子';try{const r=await fetch('assets/guide-voice-credit.txt');if(r.ok)source=(await r.text()).trim().slice(0,100)||source}catch{}
    media={src,embedded:true,credit:source};
   }catch{media={src:await loadVideo('assets/guide.mp4.b64'),embedded:false}}
  }
  if(!active())return;
  embedded=media.embedded;video.src=media.src;ready=true;
  const supported=embedded||Boolean(synth&&window.SpeechSynthesisUtterance);
  play.disabled=!supported;narration.disabled=!supported;narration.checked=embedded;
  if(embedded){credit.textContent='約35秒・字幕付き ／ ナレーション '+media.credit;status.textContent='音声付き動画を再生できます。'}
  else if(supported){credit.textContent='約35秒・字幕付き ／ 端末の日本語音声で読み上げ（VOICEVOXの録音ではありません）';status.textContent='「音声付きで再生」で端末の音声を使えます。普通の▶ボタンは字幕のみです。'}
  else{credit.textContent='約35秒・字幕付き';status.textContent='この端末では読み上げに対応していません。字幕をご覧ください。'}
  video.addEventListener('error',()=>{status.textContent='動画を再生できません。下の文字ガイドをご利用ください。';paused()});
 }catch(e){status.textContent='動画を読み込めませんでした。下の文字ガイドをご利用ください。'}
});
window.addEventListener('pagehide',()=>{synth?.cancel();if(media){URL.revokeObjectURL(media.src);media=null}});
})();
