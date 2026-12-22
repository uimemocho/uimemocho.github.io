
(function(){
'use strict';
const $=id=>document.getElementById(id),ctx=id=>$(id).getContext('2d'),random=Math.random,clamp=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)),pad=n=>String(n).padStart(2,'0'),num=n=>n.toLocaleString('ja-JP'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const sources={"a":"a.webp","b":"b.webp","c":"c.webp","d":"d.webp","e":"e.webp","key":"key.webp","room":"room.webp","story":"story.webp"},images={};
const poses=[
'定番の心霊写真','遺影でピース','舌出し九十度','呪いのハート','霊長類最強','小顔の秘訣','次はお前だ','腕組み師匠','絶叫の肖像',
'冥界コレクション','地獄のフィーバー','白鳥の怨霊','成仏ジャンプ','土俵入り','見返り幽霊','空中遊泳','黄泉の拳法','最後のお辞儀',
'投げキッス','証明写真','激おこ生首','底なしの口','逆さ吊り','片目でぺろり','風速百メートル','未練の涙','満面の呪み',
'撮り返し','消える手品','怨歌の女王','大物の休日','情熱の一輪','笑ってごらん','彼岸の花嫁','扇の向こう','ひげ眼鏡の師匠',
'二人で一人','六本の腕','ろくろ首','額縁の内側','こっちへおいで','決めの一発','首の手品','化け猫ポーズ','見ぃつけた',
'地獄の三人組','生首三姉妹','冥界歌劇団','怪談漫才','百鬼の行進','全員が主役','喜怒哀楽','心霊撮影会','分身大合唱'
];
const groups=[[1,5,3],[20,19,23],[9,11,14],[35,32],[15,12,10,16,17],[31,30,33],[19,20,25,23],[27,39,27],[29,29,29]];
const ranks=[["SSS","伝説の神カメラマン",36000,22,24],["SS+","一瞬を極めた写真家",32500,20,22],["SS","決定的瞬間の巨匠",30000,18,20],["S+","構図の名匠",27000,16,17],["S","凄腕プロカメラマン",24000,14,15],["A+","売れっ子写真家",21500,11,11],["A","一人前のカメラマン",19000,8,8],["B+","シャッターの巧者",16500,5,5],["B","腕利きの写真部員",14000,0,0],["C+","構図のわかる新人",11500,0,0],["C","駆け出し写真家",8500,0,0],["D+","見習いカメラマン",5500,0,0],["D","手ぶれ常習犯",2200,0,0],["E","レンズキャップ外し忘れ",0,0,0]];
const grudges=["集合写真の端っこ","ダブルピース","舌出しNG","片思い","筋肉自慢","小顔補正","逆指名","腕組み師匠","絶叫大会","パリコレ落選","ディスコ帰り","主役を逃した白鳥","跳びすぎ","土俵際","見返り美人","無重力","道場破り","カーテンコール","投げキッス","証明写真","ふくれっ面","空腹","逆さ吊り","ウインク","強風注意報","もらい泣き","作り笑い","逆撮影","種明かし","カラオケ延長","芸能人気取り","情熱の薔薇","笑い待ち","六月の花嫁","扇子芸","ひげ眼鏡","二重人格","千手未満","首を長くした客","額縁モデル","レンズ泥棒","決めポーズ","手乗り生首","猫かぶり","のぞき見","三人組","生首三姉妹","歌劇団","相方不在","深夜行列","センター争い","情緒不安定","撮影会","音痴合唱団"].map(x=>x+'の怨念');
let mode='title',overlay='',game,seq=0,chapter=[],storyIndex=0,afterStory,card,fileToSend,shareText,toastTimer,ready=false;
let memory={seen:[],high:0,sound:true,rank:'—',last:-1};
try{Object.assign(memory,JSON.parse(localStorage.getItem('oboro_reishaki_1')||'{}'))}catch{}
const saveMemory=()=>{try{localStorage.setItem('oboro_reishaki_1',JSON.stringify(memory))}catch{}};
function show(id){
 mode=id;seq++;overlay='';
 for(const el of document.querySelectorAll('section'))el.classList.toggle('on',el.id===id);
 $('toast').hidden=true;
}
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,2100)}
function animate(el,frames,ms){try{if(el.animate){if(el.getAnimations)el.getAnimations().forEach(a=>a.cancel());el.animate(frames,{duration:reduce?Math.min(ms,120):ms,easing:'ease-out',fill:'both'});return}}catch(e){} if(el.id==='badge'){clearTimeout(el.hideAt);el.hideAt=setTimeout(()=>el.hidden=true,ms)}}
function flash(v=.55){
 const el=$('flash');
 el.style.background=v===.48?'#ffe4ad':'radial-gradient(ellipse at 50% 38%,#fff 8%,#fffdf6 60%,#ffdcb9)';
 if(!el.animate){el.style.opacity=reduce?.06:v;setTimeout(()=>el.style.opacity=0,72);return}
 animate(el,[{opacity:reduce?.06:v},{opacity:reduce?.04:v*.73,offset:.18},{opacity:0}],138)
}
function title(){silence(game);show('title');game=null;fileToSend=card=null}
function soundIcon(){$('sound').querySelector('use').setAttribute('href',memory.sound?'#volume':'#mute');$('sound').setAttribute('aria-pressed',String(memory.sound))}
let ac,master,noiseBuffer,beat=0;
function audio(){
 if(!memory.sound)return;
 try{
 if(!ac){
 ac=new (window.AudioContext||window.webkitAudioContext)();master=ac.createGain();master.gain.value=.58;master.connect(ac.destination);
 noiseBuffer=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);let ar=noiseBuffer.getChannelData(0);for(let i=0;i<ar.length;i++)ar[i]=random()*2-1;
 let n=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();n.buffer=noiseBuffer;n.loop=true;f.type='lowpass';f.frequency.value=690;g.gain.value=.088;n.connect(f);f.connect(g);g.connect(master);n.start();
 for(let h of [53,53.28,79.3]){let o=ac.createOscillator(),v=ac.createGain();o.frequency.value=h;v.gain.value=.038;o.connect(v);v.connect(master);o.start()}
 setInterval(music,420)
 }
 if(ac.state!=='running')ac.resume().catch(()=>{});master.gain.value=.58;
 }catch{}
}
function play(...args){try{playSound(...args)}catch(e){}}
function playSound(f,d,v,delay=0,end=f,type='sine',attack=.006){
 if(!ac||!memory.sound||!master)return;
 let t=ac.currentTime+delay,g=ac.createGain(),o;
 if(type==='noise'){o=ac.createBufferSource();o.buffer=noiseBuffer;let l=ac.createBiquadFilter();l.type='bandpass';l.frequency.value=f;l.Q.value=.8;o.connect(l);l.connect(g)}
 else{o=ac.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(end,t+d);o.connect(g)}
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(v,t+attack);g.gain.exponentialRampToValueAtTime(.0001,t+d);g.connect(master);o.start(t);o.stop(t+d+.02)
}
function bell(f,v=.1,delay=0){play(f,1.7,v,delay,f*.997);play(f*2.013,.64,v*.34,delay);play(f*3.98,.31,v*.09,delay)}
// The lead, percussion, countdown, camera cues and motion share the same timeline.
function music(){
 if(!memory.sound||document.hidden||overlay==='pause'||mode==='play'||mode==='endfx')return;
 const i=beat++%32;
 if(i%2===0){const n=[523,494,0,392,370,0,247,0,262,0,370,392,0,0,185,0][i/2];if(n)bell(n,.04)}
 if(i%16===0)play(160,1.9,.21,0,160,'noise',.6)
}
const hz=n=>440*Math.pow(2,(n-69)/12);
function sequence(g){
 const q=[];
 for(let i=3;i>=1;i--)q.push({at:-i*60/96,count:i});
 const roots=[38,34,36,33,38,38,34,36,33,38,34,36,38,33,38];
 const riffs=[
 [0,0,7,0,10,7,5,3],
 [12,7,5,3,0,3,7,10],
 [7,10,12,15,12,10,7,5],
 [0,4,7,10,12,10,7,4]
 ];
 let bar=0;
 sections.forEach(({bpm},s)=>{
  for(let i=0;i<bpm*2/3;i++){
   const n=i%16,root=roots[bar],at=s*10+i*15/bpm;
   const shot=g.run.find(p=>p.phase===s&&p.step===i);
   const lead=g.run.some(p=>p.phase===s&&p.step===i+2);
   const phrase=bar%4;
   q.push({at,n,root,bpm,s,shot,lead,note:riffs[root===33?3:phrase===3?2:phrase][Math.floor(n/2)],turn:i>=bpm*2/3-4});
   if(n===15)bar++
  }
 });
 return q
}
function scheduleNote(e,at,bus){
 // Oscillators use short envelopes so the phone speaker can carry the bass rhythm.
 function voice(kind,hz,vol,len,offset=0,end=hz,rise=.003){
  const start=at+offset,amp=ac.createGain();let src;
  if(kind==='noise'){
   src=ac.createBufferSource();src.buffer=noiseBuffer;
   const filter=ac.createBiquadFilter();filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=.85;src.connect(filter);filter.connect(amp)
  }else{
   src=ac.createOscillator();src.type=kind;src.frequency.setValueAtTime(hz,start);
   if(end!==hz)src.frequency.exponentialRampToValueAtTime(end,start+len*.67);src.connect(amp)
  }
  amp.gain.setValueAtTime(.0001,start);amp.gain.exponentialRampToValueAtTime(vol,start+rise);
  amp.gain.exponentialRampToValueAtTime(.0001,start+len);amp.connect(bus);src.start(start);src.stop(start+len+.01)
 }
 if(e.count){voice('triangle',e.count===1?880:440,.2,.21);voice('noise',2600,.25,.06);return}
 const {s,n,root,bpm,shot,lead,note,turn}=e,L=60/bpm,f=hz(root);
 const kick=n%4===0||s>0&&n===11||s===2&&n===6;
 if(kick){
  voice('sine',161,.62,.29,0,42);voice('triangle',133,.21,.136,0,56);voice('noise',2180,.13,.047)
 }
 if(n===4||n===12||turn&&n%2===1){
  voice('noise',1730,.41,.144);voice('noise',3860,.23,.135,.018);voice('triangle',225,.19,.112,0,159)
 }
 if(n%2===0||s===2&&n%4===3||turn){
  voice('noise',7540,n%4===2?.21:.093,n%4===2?.112:.055)
 }
 if(n===0||n===6||n===8||n===14||s&&n===3||s===2&&n===11){
  const b=f*(n===6?1.5:n===14?2:1);
  voice('triangle',b,.33,L*.65);voice('sine',b*2,.16,L*.51);voice('sawtooth',b*2,.041,L*.31)
 }
 if(n===0||n===8){
  for(let step of [12,root===38?15:16,19])voice('triangle',hz(root+step),.054,L*1.85,.002, hz(root+step),.045)
 }
 if(!shot&&(n%4===2||s>=1&&n%4===0||s===2&&[5,13].includes(n))){
  const m=hz(root+24+note);
  voice('triangle',m,.16,L*.48);voice('sine',m*2.012,.065,L*.29);voice('triangle',m,.044,L*.37,L*.75)
 }
 if(lead){voice('triangle',640,.1,.07,0,438);voice('noise',4100,.13,.07)}
 if(shot){
  const p=hz([74,77,81,79,77,74,72,69][e.shot.i%8]);
  voice('sine',p,.25,.39);voice('triangle',p*2,.105,.24);voice('sine',p*3.006,.065,.135);
  voice('triangle',324,.24,.089,0,155);voice('noise',2150,.2,.047)
 }
}
function silence(g){
 if(!g)return;
 clearInterval(g.audioTimer);
 if(g.bus&&ac){let b=g.bus;g.bus=null;b.gain.setTargetAtTime(.00001,ac.currentTime,.008);setTimeout(()=>b.disconnect(),120)}
}
function scoreMusic(g){
 silence(g);
 if(!ac||!master||!memory.sound)return;
 try{
 const bus=g.bus=ac.createGain();bus.gain.value=.84;bus.connect(master);
 const q=g.notes;let j=0;
 function pump(){
  if(game!==g||mode!=='play'||overlay||!memory.sound||ac.state!=='running')return;
  const elapsed=(performance.now()-g.origin)/1000,now=ac.currentTime;
  const lag=clamp(ac.outputLatency||0,0,.13);
  while(j<q.length&&q[j].at<elapsed+.155+lag){
   const e=q[j++],remaining=e.at-elapsed-lag;
   if(remaining>-.043)scheduleNote(e,now+Math.max(.002,remaining),bus)
  }
 }
 pump();g.audioTimer=setInterval(pump,29)
 }catch{silence(g)}
}
function shutter(){
 play(4700,.046,.84,0,0,'noise');play(335,.076,.28,0,94,'triangle');
 play(1350,.118,.84,.042,0,'noise');play(270,.066,.22,.057,76,'triangle');play(3600,.082,.14,.132,0,'noise')
}
function clickSound(){try{audio();play(1590,.08,.2,0,0,'noise');play(330,.1,.07,0,137)}catch(e){}}
$('sound').onclick=()=>{memory.sound=!memory.sound;soundIcon();saveMemory();if(memory.sound){audio();bell(660)}else if(master)master.gain.value=0};soundIcon();
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(mode==='play'&&!overlay)pause();if(ac&&ac.suspend)try{ac.suspend().catch(()=>{})}catch(e){}}else if(ac&&memory.sound)audio()});
window.addEventListener('pagehide',()=>{if(mode==='play'&&!overlay)pause()});
function grain(){
 let c=ctx('grain');c.clearRect(0,0,360,640);c.fillStyle='#b4cbb9';
 for(let j=0;j<170;j++){let r=random();c.globalAlpha=r*.45;c.fillRect(random()*360,random()*640,r*1.4,1)}
 if(random()<.18){c.globalAlpha=.17;c.fillRect(random()*360,0,.6,640)}
}
setInterval(()=>{if(!document.hidden&&!reduce)grain()},145);
const intro=[
 [0,'昭和六十三年　午前二時','雨の夜。場末の朧写真館に、\nずぶ濡れの娘がやって来た。\n閉店の札を、裏返す音がした。'],
 [1,'客人　美緒','「両親の結婚写真です。\n　裏、見てもらえますか」\nそこには、爪で刻んだような字で\n〈 次は　わたしを　撮って 〉'],
 [2,'禁じられた二眼レフ','娘に憑いた霊を剥がせるのは、\n祖父の遺した「霊写機」だけだ。\n猶予は三十秒。祓い損ねれば、\n呪いは撮った者に移る。'],
 [4,'ファインダーの中','「あの人、カメラを向けると……」\n娘の背後で、白い顔が笑った。\n\n「すごく、張り切るんです」']
];
const endings=[
 [[2,'終幕　憑依','娘の背中から、気配が消えた。\nほっとして、霊写機を置く。\nけれど、なぜか右手だけが\n勝手にピースをしている。'],[5,'呪いは、あなたに移った','耳もとで、女がささやいた。\n\n「今度は、あなたが写る番ね」']],
 [[3,'終幕　朝の光','夜が明けた。\n「肩、こんなに軽かったんだ」\n娘が笑った。ファインダーの中に、\nもう、あの女はいない。'],[0,'その日の夕方','店先の郵便受けに、注文票が一枚。\n\n〈 焼き増し、百枚お願いします。\n　全部、親戚に配るので 〉']],
 [[3,'真の終幕　家族写真','「あれ……おばあちゃん？」\n娘は、現像した写真に見入っていた。\n写真嫌いだと聞かされてきた。\n家には、遺影すらなかったという。'],[1,'結婚写真の裏','あの文字は、消えていた。\n代わりに、几帳面な字でひと言。\n\n〈 一番いいのを、仏壇にね 〉']]
];
function story(list,done){show('story');chapter=list;afterStory=done;storyIndex=0;page()}
let turnAt=0;
function page(){
 turnAt=performance.now();let [n,s,t]=chapter[storyIndex],st=$('still');
 st.style.backgroundImage='url('+sources[n<4?'story':n===4?'room':'key']+')';
 st.style.backgroundSize=n<4?'201% auto':'cover';st.style.backgroundPosition=n<4?((n%2?'100%':'0%')+' '+(n<2?'top':'bottom')):'center top';
 if(n<4){st.style.height='min(132cqw,73cqh)'}else st.style.height='80%';
 $('visitor').hidden=n!==4;
 if(n===4){
 const c=ctx('visitor');c.clearRect(0,0,440,440);drawGhost(c,1,220,220,436,.91);
 animate($('visitor'),[{opacity:0},{opacity:0,offset:.3},{opacity:.47,offset:.49},{opacity:.18,offset:.59},{opacity:1}],1350);
 play(620,1.1,.18,.26,0,'noise',.42)
 }
 if(n===5){st.style.backgroundSize='160% auto';st.style.backgroundPosition='right top'}
 $('scene').textContent=s;$('lines').textContent=t;
 $('next').textContent=storyIndex===chapter.length-1?(chapter===intro?'霊写機を構える':'撮影結果へ'):'次へ';
 animate(st,[{opacity:.1,transform:'scale(1.04)'},{opacity:1,transform:'scale(1.02)',offset:.15},{opacity:1,transform:'scale(1)'}],2400);
 animate($('caption'),[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],490);
 if(storyIndex===0)bell(chapter===intro?247:330,.085);else play(1450,.31,.18,0,0,'noise')
}
function advance(){if(overlay||performance.now()-turnAt<250)return;if(++storyIndex===chapter.length)afterStory();else page()}
$('story').onclick=e=>{if(e.target===$('skip'))afterStory();else advance()};
function modal(kind,head,body,yes,fn,no,fn2){
 overlay=kind;$('cover').classList.add('on');$('head').textContent=head;$('explain').innerHTML=body;$('ok').textContent=yes;$('sub').hidden=!no;$('sub').textContent=no||'';
 $('manualArt').hidden=kind!=='help'&&kind!=='ready';
 const choose=action=>{clickSound();$('cover').classList.remove('on');overlay='';action()};
 $('ok').onclick=()=>choose(fn);$('sub').onclick=()=>choose(fn2)
}
function manual(start){
 modal(start?'ready':'help',start?'霊写機を構えた':'撮影の心得',
 '<p><b>30秒以内に除霊ゲージを満タンに。</b><br>音に合わせて輪が重なる瞬間にタップ。緑で高得点、金なら最高評価です。</p><p>全24ポーズ、各一枚。フェイントに注意！<br>連続で成功すると<b>8連写から得点1.5倍。</b></p>'+(start?'':'<p>除霊後も撮影し、S以上で真の結末へ。<br>SSSの条件は36,000点、PERFECT 22枚、24連写のすべてを達成すること。</p>'),
 start?'撮影開始':'閉じる',start?begin:()=>{},start?'タイトルへ':null,title);
 let c=ctx('manualArt');let vign=c.createRadialGradient(290,120,10,290,120,265);vign.addColorStop(0,"#294142");vign.addColorStop(1,"#0a1011");c.fillStyle=vign;c.fillRect(0,0,580,240);drawGhost(c,0,290,122,232,1);brackets(c,290,120,122,99,'#86ffcf',4);
 c.strokeStyle='#c9e6d3aa';c.beginPath();for(let x of [70,510]){let d=x===70?1:-1;c.moveTo(x,120);c.lineTo(x+57*d,120);c.lineTo(x+44*d,110);c.moveTo(x+57*d,120);c.lineTo(x+44*d,130)}c.stroke()
}
function pause(){if(overlay||mode!=='play')return;silence(game);game.paused=performance.now();modal('pause','撮影中断','<p style="text-align:center">縮む輪と内側の輪が重なったらタップ。<br>金色の枠で PERFECT。</p>','撮影に戻る',()=>{game.origin+=performance.now()-game.paused;scoreMusic(game);frame()},'タイトルへ',title)}
$('pause').onclick=pause;
$('start').onclick=()=>{clickSound();story(intro,()=>{title();manual(true)})};
$('how').onclick=()=>{clickSound();manual(false)};
$('backTitle').onclick=$('closeAlbum').onclick=()=>{clickSound();title()};
$('retry').onclick=()=>{clickSound();begin()};
const W=720,twopi=2*Math.PI;
let H=1280,CY=451;
function resize(){
 let box=$('app').getBoundingClientRect();
 H=clamp(Math.round(W*box.height/box.width),1125,1692);CY=Math.round(H*.3525);
 for(let el of [$('world'),$('aim')])if(el.height!==H)el.height=H
 if(mode==='play'&&game&&overlay==='pause'){if(game.elapsed>=0){paint(game,game.elapsed);drawFocus(game,game.elapsed)}else room(ctx('world'),0)}
}
if(window.ResizeObserver)new ResizeObserver(resize).observe($('app'));else window.addEventListener('resize',resize);resize();
function brackets(c,x,y,w,h,color,l){
 c.save();c.strokeStyle=color;c.lineWidth=l;c.shadowColor='#000';c.shadowBlur=4;c.beginPath();
 for(let a of [-1,1])for(let b of [-1,1]){
 c.moveTo(x+(w-34)*a,y+h*b);c.lineTo(x+w*a,y+h*b);c.lineTo(x+w*a,y+(h-34)*b)
 }c.stroke();c.restore()
}
function drawGhost(c,id,x,y,size,alpha=1,angle=0,flip=1){
 c.save();c.translate(x,y);c.rotate(angle);c.scale(flip,1);c.globalCompositeOperation='screen';c.globalAlpha=clamp(alpha);
 if(id>=45){
 let g=groups[id-45],n=g.length;
 let layout=n===2?[[-.244,.018,.55,-.1],[.244,.018,.55,.1]]:
 n===3?[[-.31,.08,.424,-.18],[.31,.08,.424,.18],[0,-.086,.58,0]]:
 n===4?[[-.21,-.17,.45,-.1],[.21,-.17,.45,.1],[-.24,.2,.43,-.15],[.24,.2,.43,.15]]:
 [[-.32,-.08,.38,-.28],[.32,-.08,.38,.28],[0,-.18,.48,0],[-.16,.21,.42,-.1],[.16,.21,.42,.1]];
 layout.forEach(([dx,dy,s,r],i)=>drawGhost(c,g[i],dx*size,dy*size,s*size,alpha,r,i===1?-1:1))
 }else{
 let im=images['abcde'[Math.floor(id/9)]],u=im.width/3,v=im.height/3;
 c.drawImage(im,(id%3)*u+2,(Math.floor(id/3)%3)*v+2,u-4,v-4,-size/2,-size/2,size,size)
 }c.restore()
}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
// Each phrase is exactly ten seconds. Chart values are sixteenth notes.
const sections=[
 {bpm:96,charts:[[4,16,24,36,46,58],[4,16,26,32,44,56],[4,16,24,38,48,56]]},
 {bpm:120,charts:[[4,14,24,30,44,52,62,74],[4,12,22,36,42,54,60,74],[4,16,22,34,44,56,62,72]]},
 {bpm:144,charts:[[4,12,22,28,40,50,56,68,76,90],[4,14,20,32,42,48,60,68,82,88],[4,12,26,32,42,52,62,68,80,90]]}
];
const countIn=60/96*3;
function buildRun(){
 const pool=Array.from({length:6},(_,k)=>shuffle(Array.from({length:9},(_,i)=>k*9+i))),order=[];
 for(let i=0;i<4;i++)order.push(...shuffle(pool.map(g=>g.pop())));
 const paths=[0,1,...shuffle([2,3,4,5]),...shuffle([6,7,8,9,10,11,12,13]),...shuffle([4,5,7,8,9,10,11,12,13,14])];
 const run=[];
 sections.forEach(({bpm,charts},phase)=>{
  let chart=charts[Math.floor(random()*charts.length)];
  for(let step of chart){
   const i=run.length,id=order[i],hit=phase*10+step*15/bpm;
   run.push({i,id,hit,step,phase,path:paths[i],dir:random()<.5?-1:1,turn:(random()-.5)*.42,flip:random()<.5?-1:1})
  }
 });
 run.forEach((p,i)=>{
  p.start=i?(run[i-1].hit+p.hit)*.5:0;
  p.dur=(i<run.length-1?(run[i+1].hit+p.hit)*.5:30)-p.start;
  p.peak=(p.hit-p.start)/p.dur;
  p.windows=[[.080,.163,.248],[.068,.146,.224],[.058,.128,.198]][p.phase]
 });
 return run
}
function getPose(p,elapsed){
 const u=clamp((elapsed-p.start)/p.dur),dt=elapsed-p.hit,a=Math.abs(dt),[tight,green,good]=p.windows;
 const near=dt<0?p.hit-p.start:p.start+p.dur-p.hit;
 const r=clamp(a/near),d=clamp((a-good)/(near-good)),dir=p.dir;
 const grade=a<=tight?3:a<=green?2:a<=good?1:0;
 // All feints stay outside the scoring radius. The last approach is always readable.
 const error=grade===3?43*a/tight:grade===2?43+63*(a-tight)/(green-tight):grade===1?106+66*(a-green)/(good-green):172+192*d;
 let radius=error,theta=0,roll=p.turn*r,z=1-r*r*.32,alpha=clamp((1-r)*5),wave=Math.sin(d*Math.PI);
 let path=reduce?0:p.path;
 switch(path){
 case 1:theta=.68;break;
 case 2:theta=-1.36+.55*r;break;
 case 3:theta=.84*Math.sin(5*r);break;
 case 4:radius+=128*Math.sin(d*twopi)*wave;theta=-.36;break;
 case 5:theta=1.5;z+=.76*wave;break;
 case 6:theta=-.5+3.35*r*r;roll+=r*1.2;break;
 case 7:theta=.16+Math.PI*clamp((d-.34)*9);alpha*=1-.96*Math.exp(-Math.pow((d-.395)*21,2));break;
 case 8:theta=-.42+.53*Math.sin(9*r);roll+=.58*Math.sin(6*r);break;
 case 9:radius+=125*wave;theta=-1.46;roll+=Math.PI*clamp(2.1*d);break;
 case 10:radius=grade?error:172+145*d+121*wave*Math.sin(10*d);theta=.22+wave*.64;break;
 case 11:theta=1.1-4.78*r*r;z*=1-.55*wave;break;
 case 12:theta=-.88;z+=.64*wave;roll-=wave;break;
 case 13:theta=.15;radius=grade?error:172+52*d+162*Math.pow(d,7);alpha*=1-.76*wave;break;
 case 14:theta=.55*Math.sin(7*r)+Math.PI*clamp((d-.1)*2);roll-=twopi*r*r;break;
 }
 if(!grade)radius=Math.max(178,radius);
 const side=dt<0?-1:1, x=360+side*dir*radius*Math.cos(theta), y=CY+side*radius*Math.sin(theta)*.85;
 const base=p.id>=45?605:p.id>=9&&p.id<=17?486:p.id>=18&&p.id<27?386:449;
 return {x,y,size:base*z,alpha,angle:(roll+p.turn*.16)*dir,grade,error,id:p.id,flip:p.flip,u}
}
function room(c,t){
 c.fillStyle='#050707';c.fillRect(0,0,W,H);
 let w=Math.max(W,H*9/16);c.drawImage(images.room,(W-w)/2,(H-w*16/9)*.52,w,w*16/9);
 let mist=c.createRadialGradient(350+87*Math.sin(t*.85),430,0,360,450,475);
 mist.addColorStop(0,'#44878720');mist.addColorStop(1,'#02131600');c.fillStyle=mist;c.fillRect(0,0,W,H*.78);
 c.fillStyle='#ecd9b793';
 for(let j=0;j<31;j++){let x=360+352*Math.sin(23*j+t*.102),y=877-((j*139+t*(12+j%7))%850);c.globalAlpha=.3+.26*Math.cos(t*3+j);c.fillRect(x,y,2+j%3,2+j%2)}
 c.globalAlpha=1
}
function paint(g,t){
 let c=ctx('world'),p=g.run[g.index],o=p.shot||getPose(p,t);g.view=o;
 room(c,t);
 let age=p.shot?t-p.caught:0;
 let opa=o.alpha*clamp(1-(age-.16)*3.7);
 if(opa>0){
 let {x,y,size,angle,id,flip}=o;
 if(!p.shot&&o.grade===0&&!reduce){
  const trail=getPose(p,t-.046);
  drawGhost(c,id,trail.x,trail.y,trail.size,.18*opa,trail.angle,flip)
 }
 drawGhost(c,id,x,y,size,opa,angle,flip);
 if(!p.shot&&o.grade>=2)drawGhost(c,id,x,y,size,.23,angle,flip)
 }
 if(g.gauge===100||t>=24){
 let v=c.createRadialGradient(360,520,185,360,520,630);
 v.addColorStop(0,'transparent');v.addColorStop(1,g.gauge===100?'#bf872359':'rgba(166,6,5,'+(.28+.15*Math.sin(t*8))+')');
 c.fillStyle=v;c.fillRect(0,0,W,H)
 }
}
function drawFocus(g,t){
 const c=ctx('aim'),p=g.run[g.index],o=g.view,used=p.shot,grade=used?-1:o.grade;
 c.clearRect(0,0,W,H);
 const until=p.hit-t, speed=sections[p.phase].bpm/60;
 const pulse=reduce?0:Math.pow(1-((t-p.phase*10)*speed%1),5);
 if(!used&&until>-.105){
  const a=clamp(until/Math.min(.66,p.hit-p.start));
  c.save();c.translate(360,CY);
  c.globalAlpha=clamp((1-a)*3.8)*clamp(1+until/.105);
  c.strokeStyle=grade===3?'#fff2a0':grade===2?'#90ffcf':'#e9dfc7';
  c.lineWidth=grade>=2?5:3;
  const ring=188+(reduce?45:127)*a;
  for(let j=0;j<4;j++){c.rotate(Math.PI/2);c.beginPath();c.arc(0,0,ring,-.56,.56);c.stroke()}
  c.restore()
 }
 c.save();c.globalAlpha=.32+.6*pulse;c.fillStyle=g.gauge===100?'#ffe287':'#f6dbab';
 for(let j=0;j<4;j++){let active=Math.floor((t-p.phase*10)*speed)%4===j;c.fillRect(320+22*j,H*.145,14,active?5+3*pulse:2)}
 c.restore();
 let color=['#fa6352','#f4e6c9','#79ffc2','#ffdb76'][grade]||'#dfd8be66';
 brackets(c,360,H*.441,319,H*.288,'#edeade8e',2.4);
 c.save();c.translate(360,CY);c.strokeStyle=color;c.fillStyle=color;
 c.globalAlpha=grade>1?.75:.53;c.lineWidth=grade>1?3:1.6;
 for(let r of [183,189]){c.beginPath();c.arc(0,0,r,0,twopi);c.stroke()}
 for(let i=0;i<60;i++){c.rotate(twopi/60);c.fillRect(-1,190,2,i%5?4:13)}
 c.globalAlpha=.85;c.fillRect(-10,-1,20,2);c.fillRect(-1,-10,2,20);
 c.restore();
 brackets(c,360,CY,217,210,color,grade>1?6:3);
 if(!used&&o.alpha>.12){
 c.save();c.translate(o.x,o.y);c.rotate(Math.PI/4);c.strokeStyle=color;c.lineWidth=2.5;c.shadowColor='#000';c.shadowBlur=4;c.strokeRect(-9,-9,18,18);c.restore()
 }
 if(g.burst&&t-g.burst.at<.58){
 let a=(t-g.burst.at)/.58;c.save();c.globalAlpha=1-a;c.fillStyle=g.burst.color;
 for(let j=0;j<30;j++){let r=(48+j%7*19)*(1+1.3*a),k=j*12.7,x=360+r*Math.cos(k),y=CY+r*Math.sin(k)-a*56;c.fillRect(x,y,2+j%4,3+j%5)}
 c.restore()
 }
 let ft=$('focusText');ft.style.top='63%';
 let message=used||t<g.feedbackUntil?'':grade===3?'◆　絶　好　機　◆':grade===2?'◇　撮 影 好 機　◇':g.index<2?'輪が重なったらタップ':'';
 if(ft.textContent!==message)ft.textContent=message;
 ft.style.color=grade>1?color:'#fff4da'
}
function display(g){
 $('pct').textContent=g.gauge===100?'MAX':g.gauge+'%';$('fill').style.width=g.gauge+'%';$('fill').classList.toggle('max',g.gauge===100);
 $('bpm').textContent=sections[g.run[g.index].phase].bpm+' BPM';
 $('metername').textContent=g.gauge===100?'除霊完了':'除霊ゲージ';
 $('metername').style.color=g.gauge===100?'#ffe287':'';
 $('combo').textContent=g.combo?(g.combo>=8?'覚醒　':'')+g.combo+' 連写':'';
 $('combo').style.color=g.combo>=8?'#ffdc8b':'';
 $('score').textContent=String(g.score).padStart(6,'0')+'  pt';
 $('stock').innerHTML=pad(g.index+1)+'<small> / 24</small>';
 $('hint').textContent=g.gauge===100?'除霊完了　さらに高得点を狙え':g.index<3?'輪が重なる瞬間にタップ':'緑で撮影　金なら PERFECT';
 $('snap').style.opacity=g.run[g.index].shot?.42:1;
}
let raf=0;
function begin(){
 resize();
 show('play');$('badge').hidden=true;ctx('thumb').clearRect(0,0,120,150);
 let g=game={origin:performance.now()+countIn*1000,run:buildRun(),index:0,combo:0,longest:0,score:0,gauge:0,perfect:0,shots:0,photos:[],elapsed:-countIn,tick:99};
 $('purified').hidden=true;$('victory').hidden=true;
 g.notes=sequence(g);scoreMusic(g);display(g);frame()
}
function frame(){
 cancelAnimationFrame(raf);
 if(mode!=='play'||overlay)return;
 let g=game,t=(performance.now()-g.origin)/1000;g.elapsed=t;
 if(t>=30){finish();return}
 if(t<0){
 room(ctx('world'),0);let c=ctx('aim');c.clearRect(0,0,W,H);brackets(c,360,CY,217,210,'#e2d4b9',4);
 let count=Math.ceil(-t*96/60);
 if(count!==g.tick){g.tick=count;$('focusText').style.top="";$('focusText').style.color='#f5ecd4';$('focusText').textContent='撮 影 開 始　　'+count;$('left').innerHTML='30<small>.0</small>'}
 $('left').style.color='';
 }else{
 while(g.index<23&&t>=g.run[g.index+1].start){
 if(!g.run[g.index].shot){g.combo=0;feedback('見逃し','連写中断','#ecc3b1');game.feedbackUntil=t+.13;animate($('badge'),[{opacity:.88},{opacity:0}],150)}
 g.index++;display(g)
 }
 let tick=Math.ceil((30-t)*10);
 if(g.tick!==tick){
 g.tick=tick;$('left').innerHTML=pad(Math.floor(tick/10))+'<small>.'+(tick%10)+'</small>';
 $('left').style.color=tick<=50?'#ff6350':'';

 }
 paint(g,t);drawFocus(g,t)
 }
 raf=requestAnimationFrame(frame)
}
function feedback(a,b,color){const life=Math.min(.64,Math.max(.22,(game.run[game.index+1]?.hit??30)-game.elapsed-.22));
 game.feedbackUntil=game.elapsed+life;
 $('badge').hidden=false;$('judge').textContent=a;$('judge').style.color=color;$('posing').textContent=b;
 animate($('badge'),[{opacity:1,transform:'scale(1.14)'},{opacity:1,transform:'scale(1)',offset:.24},{opacity:1,offset:.78},{opacity:0,transform:'translateY(-5px)'}],life*1000)
}
function snapshot(canvas){
 canvas.getContext('2d').drawImage($('world'),0,CY-332,720,855,0,0,canvas.width,canvas.height)
}
function capture(){
 if(mode!=='play'||overlay||document.hidden)return;
 let g=game,p=g.run[g.index],t=(performance.now()-g.origin)/1000;
 if(t<0||t>=30||!g.view||p.shot||t>=p.start+p.dur)return;
 let o=g.view,k=o.grade;p.shot=o;p.caught=t;g.shots++;shutter();flash(.56);
 let name=['MISS','GOOD','GREAT','PERFECT'][k],col=['#ff6157','#f2e6c8','#96ffcd','#ffe09a'][k];
 snapshot($('thumb'));
 // Keep the four best compositions from this roll, recycling the least precise frame.
 let list=g.photos;
 if(list.length<4||o.error<list[3].error){
 let pic=list.length===4?list.pop().pic:document.createElement('canvas');
 if(pic.width!==640){pic.width=640;pic.height=760}
 snapshot(pic);list.push({id:o.id,error:o.error,grade:k,pic});list.sort((a,b)=>a.error-b.error)
 }
 if(k){
 g.combo++;g.longest=Math.max(g.longest,g.combo);if(k===3)g.perfect++;
 let pts=[0,350,680,1000][k]+Math.round((184-o.error)*.8/10)*10;
 if(g.combo>=8)pts=Math.round(pts*1.5/10)*10;g.score+=pts;
 let before=g.gauge;g.gauge=Math.min(100,before+[0,3,5,6][k]);
 g.burst={at:t,color:col};bell([0,370,494,740][k],.09,.055);
 if(g.combo===8||g.gauge===100&&before<100){[523,659,784,988].forEach((f,i)=>bell(f,.11,.13*i))}
 
 if(!memory.seen.includes(o.id)){memory.seen.push(o.id);saveMemory()}
 feedback(name,poses[o.id]+'　+'+num(pts),col);
 if(before<100&&g.gauge===100){
  $('purified').hidden=false;
  animate($('purified'),[{opacity:0,transform:'scale(1.3)'},{opacity:1,transform:'scale(.98)',offset:.11},{opacity:1,transform:'scale(1)',offset:.84},{opacity:0}],1520)
 }
 }else{
 g.combo=0;play(130,.47,.21,0,49,'triangle');feedback(name,t<p.hit?'少し早い':'少し遅い',col)
 }
 display(g);drawFocus(g,t)
}
let pressAt=-1000;
function press(e){
 if(mode!=='play'||overlay||$('pause').contains(e.target)||e.button>0||e.isPrimary===false)return;
 if(e.cancelable)e.preventDefault();
 pressAt=performance.now();capture()
}
if(window.PointerEvent)$('play').addEventListener('pointerdown',press);
else $('play').addEventListener('touchstart',press,{passive:false});
$('play').addEventListener('click',e=>{
 if(!$('pause').contains(e.target)&&performance.now()-pressAt>550)capture()
});
function finish(){
 let g=game;silence(g);show('endfx');let tag=seq;
 g.rank=ranks.findIndex(r=>g.score>=r[2]&&g.perfect>=r[3]&&g.longest>=r[4]);
 g.win=g.gauge>=100;g.end=!g.win?0:g.rank<=4?2:1;
 let list=g.photos;
 if(list.length){
 let picks=list.filter(f=>f.grade===list[0].grade).slice(0,4);
 if(picks.length>1)picks=picks.filter(f=>f.id!==memory.last);
 g.best=picks[Math.floor(random()*picks.length)];memory.last=g.best.id;g.photos=[g.best]
 }else{g.best=null;room(ctx('world'),0)}
 if(g.score>memory.high){memory.high=g.score;memory.rank=ranks[g.rank][0]}
 saveMemory();
 let c=ctx('ending'),start=performance.now();
 if(g.win){
 $('victory').hidden=false;animate($('victory'),[{opacity:0,transform:'scale(1.25)'},{opacity:1,transform:'scale(1)',offset:.19},{opacity:1,transform:'scale(1.02)'}],1480);
 [247,370,494,740,988].forEach((f,i)=>bell(f,.135,i*.13));flash(.48)}
 else{play(86,1.9,.33,0,34,'triangle');play(490,1.1,.25,.33,33,'sawtooth',.025);play(855,1.5,.45,.32,0,'noise')}
 function fx(){
 if(tag!==seq)return;
 let t=(performance.now()-start)/1000;
 if(t>1.72){story(endings[g.end],result);return}
 c.save();c.fillStyle='#010203';c.fillRect(0,0,540,960);
 if(g.win){
 c.drawImage(images.room,0,0,540,960);c.fillStyle='#ffeac3';c.globalAlpha=clamp(t*.83);c.fillRect(0,0,540,960);
 for(let i=0;i<96;i++){let y=810-(t*193+i*79)%850;c.fillStyle='#fff';c.fillRect(268+246*Math.sin(i+t),y,4,4)}
 }else if(t>.31){
 let r=reduce?705:548+335*Math.min(1,t)+9*Math.sin(74*t);
 drawGhost(c,t>.83?26:21,270+(reduce?0:6*Math.sin(t*53)),435,r,1);
 c.fillStyle='#bd0d0650';c.fillRect(0,0,540,960);
 if(!reduce)for(let j=0;j<7;j++){let y=random()*925;c.drawImage($('ending'),0,y,540,14,random()*60-30,y,540,14)}
 }
 c.restore();requestAnimationFrame(fx)
 }fx()
}
function result(){
 show('result');let g=game,r=ranks[g.rank],label=g.best?(g.best.grade?grudges[g.best.id]:'見切れの怨念'):'空振りの怨念';
 $('outcome').textContent=g.win?'除霊完了':'憑依・呪縛';$('outcome').style.color=g.win?'#f5d594':'#ff6857';
 if(g.best)ctx('best').drawImage(g.best.pic,0,0);else snapshot($('best'));
 $('label').textContent=(g.best?'BEST SHOT　':'未撮影　')+label;
 $('rank').textContent=r[0];$('honor').textContent='「'+r[1]+'」';
 $('summary').innerHTML='<strong>'+num(g.score)+' pt</strong>　 除霊 '+g.gauge+'%<br>撮影 '+g.shots+' 枚　 PERFECT '+g.perfect+' 枚　 最大 '+g.longest+' 連写';
 let url=location.protocol==='https:'&&location.hostname==='uimemocho.github.io'?'\n'+location.origin+location.pathname.replace(/index\.html$/,''):'';
 shareText='『霊写機』'+(g.win?'除霊完了！':'撮影者の私が呪われました。')+'\nランク '+r[0]+'「'+r[1]+'」 '+num(g.score)+'pt\n'+(g.best?'ベストショット「'+label+'」\n':'')+url+'\n#霊写機 #ホラーゲーム #個人開発';
 $('post').href='https://twitter.com/intent/tweet?text='+encodeURIComponent(shareText);
 card=makeCard(g,r,label);fileToSend=null;let id=seq;
 card.toBlob(blob=>{if(id===seq&&blob&&typeof File!=='undefined')fileToSend=new File([blob],'reishaki.jpg',{type:'image/jpeg'})},'image/jpeg',.94);
 animate($('photo'),[{opacity:0,transform:'translateY(-21px) rotate(3deg)'},{opacity:1,transform:'rotate(-2.4deg)'}],440)
}
function makeCard(g,r,label){
 let a=document.createElement('canvas');a.width=960;a.height=1200;let c=a.getContext('2d'),ff=getComputedStyle(document.body).fontFamily;
 function txt(s,x,y,z,color,align='center',max=900,latin=false){c.fillStyle=color;c.font='bold '+z+'px '+(latin?'"Times New Roman",serif':ff);c.textAlign=align;c.fillText(s,x,y,max)}
 c.fillStyle='#090e0e';c.fillRect(0,0,960,1200);c.globalAlpha=.24;c.drawImage(images.room,0,0,960,1670);c.globalAlpha=1;
 c.strokeStyle='#9c8760';c.lineWidth=2;c.strokeRect(25,25,910,1150);
 txt('霊 写 機',70,108,56,'#eee7d5','left');txt(g.win?'除 霊 完 了':'憑 依 ・ 呪 縛',890,102,40,g.win?'#ffe2a2':'#fa5144','right');
 c.save();c.translate(480,546);c.rotate(-.035);c.fillStyle='#e4dfcd';c.fillRect(-330,-400,660,813);c.drawImage($('best'),-315,-385,630,748);
 txt((g.best?'BEST SHOT　':'')+label,0,398,26,'#161410','center',604);c.restore();
 c.save();c.translate(805,823);c.rotate(.14);c.fillStyle='#dbd2bbee';c.fillRect(-115,-71,230,142);c.strokeStyle='#ac2016';c.lineWidth=6;c.strokeRect(-111,-67,222,134);txt(r[0],0,37,103,'#ac2016','center',204,true);c.restore();
 txt('「'+r[1]+'」',480,1045,48,'#f2dfba');txt(num(g.score)+' pt　 / 　除霊 '+g.gauge+'%　 / 　最大 '+g.longest+' 連写',480,1120,34,'#e8dcc7');
 return a
}
function enlarge(src,text){overlay='image';$('large').src=src;$('largeLabel').textContent=text;$('imageView').classList.add('on')}
$('photo').onclick=()=>enlarge(card.toDataURL('image/jpeg',.94),'撮影記録');
$('shut').onclick=()=>{overlay='';$('large').removeAttribute('src');$('imageView').classList.remove('on')};
$('save').onclick=async()=>{
 if(fileToSend&&navigator.share&&navigator.canShare){
 try{if(navigator.canShare({files:[fileToSend]})){await navigator.share({files:[fileToSend],text:shareText});return}}catch(e){if(e.name==='AbortError')return}
 }
 let link=document.createElement('a');link.download='reishaki.jpg';link.href=card.toDataURL('image/jpeg',.94);
 if(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.maxTouchPoints>1){enlarge(link.href,'画像を長押しして保存');return}
 document.body.append(link);link.click();link.remove();toast('共有用の画像を保存しました')
};
$('book').onclick=()=>{
 clickSound();show('album');$('record').textContent=memory.seen.length+' / '+poses.length+' 種　　最高記録 '+num(memory.high)+' pt  '+memory.rank;
 let grid=$('grid');grid.innerHTML='';
 poses.forEach((name,i)=>{
 let b=document.createElement('button'),a=document.createElement('canvas');a.width=a.height=196;let c=a.getContext('2d');b.append(a);
 if(memory.seen.includes(i)){
 drawGhost(c,i,98,98,183);b.append(name);b.onclick=()=>{clickSound();let big=document.createElement('canvas');big.width=big.height=828;let bc=big.getContext('2d');bc.fillStyle='#050909';bc.fillRect(0,0,828,828);drawGhost(bc,i,414,414,773);enlarge(big.toDataURL('image/jpeg',.93),'第'+pad(i+1)+'番　'+name)}
 }else{b.disabled=true;b.append('未撮影');c.fillStyle='#ac9c7c';c.textAlign='center';c.font='33px serif';c.fillText('— '+pad(i+1)+' —',98,108)}
 grid.append(b)
 });grid.scrollTop=0
};
window.addEventListener('keydown',e=>{
 if(e.repeat||!ready)return;
 if(e.key==='Escape'){if(overlay==='image')$('shut').click();else if(overlay==='pause')$('ok').click();else if(mode==='play')pause();else if(mode==='album')title();return}
 if(e.code!=='Space'&&e.code!=='Enter')return;
 if(mode==='play'&&!overlay){if(e.target===$('pause')&&e.code==='Enter')return;e.preventDefault();capture();return}
 if(e.target.tagName==='BUTTON'||e.target.tagName==='A')return;
 e.preventDefault();if(overlay==='image')$('shut').click();else if(overlay)$('ok').click();else if(mode==='story')advance();else if(mode==='title')$('start').click();else if(mode==='result')$('retry').click()
});
$('art').style.backgroundImage=$('back').style.backgroundImage='url('+sources.key+')';
function setLoading(v){for(let id of ['start','book','how'])$(id).disabled=v}
let boot=$('boot');boot.hidden=true;setLoading(true);let copy=$('start').innerHTML;$('start').textContent='現像中…';
Promise.all(Object.entries(sources).map(([id,url])=>new Promise((ok,no)=>{let im=images[id]=new Image();let timer=setTimeout(no,18000);im.onload=()=>{clearTimeout(timer);ok()};im.onerror=()=>{clearTimeout(timer);no()};im.src=url}))).then(()=>{ready=true;setLoading(false);$('start').innerHTML=copy}).catch(()=>{$('start').textContent='再読み込み';$('warn').textContent='画像を開けませんでした。再読み込みしてください。';$('start').disabled=false;$('start').onclick=()=>location.reload()})

})();
