"use strict";
(()=>{
const config=window.RadioConfig;
if(!config)return;
const stations=config.stations;
const keys=Object.keys(stations);
const $=id=>document.getElementById(id);
const audio=$("radioAudio");
const embeddedHost=$("embeddedPlayer"),embeddedFrame=$("embeddedFrame"),fallbackButton=$("fallbackPlayer");
let embeddedActive=false;
const read=(key,fallback)=>{try{return localStorage.getItem(config.key+":"+key)??fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem(config.key+":"+key,value)}catch{}};
let selected=read("station",config.defaultStation);
if(!Object.hasOwn(stations,selected)){selected=config.aliases?.[selected]||config.defaultStation;if(!Object.hasOwn(stations,selected))selected=config.defaultStation;save("station",selected)}
let volume=Math.max(0,Math.min(100,Number(read("volume","100"))||0));
let wanted=false,paused=false,attached=false,state="ready",generation=0,attempt=0,sourceIndex=0,retryTimer=null,startTimer=null,retryDue=0,lastProgress=0,lastPosition=-1,lastTick=0,playStarted=0,listeners=null,renderedStation=null;
const statusText={ready:"Готово за слушане",connecting:"Свързване…",playing:"Радиото свири",stopped:"Радиото е спряно",paused:"На пауза",buffering:"Зареждане на звука…",offline:"Няма интернет. Изчакване…",blocked:"Натиснете Пусни, за да продължите",embeddedReady:"Готов вграден плеър",embedded:"Натиснете ▶ във вградения плеър.",external:"Няма достъпен плеър. Използвайте Сайт."};
const paths={play:"M8 5v14l12-7z",pause:"M6 5h4v14H6zm8 0h4v14h-4z",external:"M5 5h8v2H7v10h10v-6h2v8H5zM14 4h6v6h-2V7.5l-7 7-1.5-1.5 7-7H14z"};
const streamable=id=>Array.isArray(stations[id]?.urls)&&stations[id].urls.length>0;
const embeddable=id=>Boolean(embeddedHost&&embeddedFrame&&stations[id]?.embed?.url);
const playable=id=>streamable(id)||embeddable(id);
const session=()=>navigator.mediaSession;
function mediaState(){
  try{if(session())session().playbackState=wanted?"playing":paused?"paused":"none"}catch{}
}
function mediaMetadata(){
  try{
    if(session()&&typeof MediaMetadata!=="undefined"){
      session().metadata=new MediaMetadata({
        title:stations[selected].name,artist:config.title,album:"Радио на живо",
        artwork:[{src:new URL(document.querySelector('[data-station="'+selected+'"] .station-logo img')?.getAttribute("src")?.replace(/\.png$/,"-art.png")||"icon-192.png",location.href).href,sizes:"256x256",type:"image/png"}]
      });
      if(typeof session().setPositionState==="function")session().setPositionState();
    }
  }catch{}
}
function render(next,message){
  state=next;
  const changed=renderedStation!==null&&renderedStation!==selected;
  renderedStation=selected;
  const external=!playable(selected),embedMode=embeddedActive||(!streamable(selected)&&embeddable(selected)),active=wanted||embeddedActive;
  document.querySelector(".desk").dataset.state=state;
  $("selected").textContent=stations[selected].name;
  if(changed&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
    const title=document.querySelector(".now-text");
    if(title?.animate){title.getAnimations().forEach(a=>a.cancel());title.animate([{opacity:.32,transform:"translateY(5px)"},{opacity:1,transform:"translateY(0)"}],{duration:280,easing:"cubic-bezier(.2,.8,.2,1)"});}
  }
  $("official").href=stations[selected].site;
  $("status").textContent=message||statusText[state]||"Свързване отново…";
  $("playText").textContent=external?"Няма плеър":embeddedActive?"Затвори":embedMode?"Отвори плеъра":wanted?"Спри":"Пусни";
  $("play").setAttribute("aria-label",$("playText").textContent);
  $("playIcon").setAttribute("d",external?paths.external:active?paths.pause:paths.play);
  $("play").disabled=external;
  $("retry").disabled=external;
  $("connection").textContent=embedMode?"Вграден плеър":external?"Няма плеър":state==="playing"?"Свързано":state==="offline"?"Изчакване на интернет":"Автоматично възстановяване";
  if($("volumeRow"))$("volumeRow").hidden=embedMode;
  if(fallbackButton)fallbackButton.hidden=!(streamable(selected)&&embeddable(selected)&&!embeddedActive&&["retry","blocked","connecting"].includes(state));
  for(const button of document.querySelectorAll("[data-station]")){
    const id=button.dataset.station,on=id===selected;
    button.setAttribute("aria-pressed",String(on));
    button.querySelector(".station-action").textContent=!playable(id)?"↗":on&&active?"■":"▶";
  }
  document.title=selected&&active?stations[selected].name+" • "+config.title:config.title;
  mediaState();
}
function clearTimers(){clearTimeout(retryTimer);clearTimeout(startTimer);retryTimer=startTimer=null;retryDue=0}
function detach(keepSource=false){
  generation++;clearTimers();
  listeners?.abort();listeners=null;attached=false;
  audio.pause();
  if(!keepSource){audio.removeAttribute("src");audio.load()}
}
function closeEmbedded(){
  if(embeddedHost){embeddedFrame.replaceChildren();embeddedHost.hidden=true}
  embeddedActive=false;
}
function openEmbedded(id=selected,message){
  if(!embeddable(id))return;
  wanted=false;paused=false;detach();closeEmbedded();
  if(id!==selected)select(id);
  const spec=stations[id].embed;
  const frame=document.createElement("iframe");
  frame.src=new URL(spec.url,location.href).href;
  frame.title=stations[id].name+" • "+spec.provider;
  frame.style.height=Math.max(70,Math.min(300,Number(spec.height)||120))+"px";
  frame.setAttribute("allow","autoplay; encrypted-media; fullscreen");
  frame.setAttribute("sandbox",spec.local?"allow-scripts allow-presentation":"allow-scripts allow-same-origin allow-presentation");
  frame.referrerPolicy="strict-origin-when-cross-origin";
  $("embeddedTitle").textContent=spec.provider;
  embeddedFrame.append(frame);
  embeddedHost.hidden=false;embeddedActive=true;render("embedded",message);
}
function stop(mode="stopped"){
  wanted=false;paused=false;attempt=0;sourceIndex=0;detach();closeEmbedded();render(!streamable(selected)&&embeddable(selected)?"embeddedReady":mode)
}
function pauseSession(){
  wanted=false;paused=true;detach(true);render("paused")
}
function retry(){
  if(!wanted||!streamable(selected))return;
  detach();
  if(!navigator.onLine){render("offline");return}
  const index=attempt++;
  if(embeddable(selected)&&attempt>=Math.max(2,stations[selected].urls.length)){openEmbedded(selected,"Използвайте резервния плеър по-долу.");return}
  sourceIndex=(sourceIndex+1)%stations[selected].urls.length;
  const seconds=Math.min(30,2**Math.min(index+1,5));
  render("retry","Прекъсната връзка. Нов опит след "+seconds+" сек.");
  retryDue=Date.now()+seconds*1000;
  retryTimer=setTimeout(()=>{retryTimer=null;if(wanted)connect()},seconds*1000)
}
function connect(){
  if(!wanted||!streamable(selected))return;
  detach();
  if(!navigator.onLine){render("offline");return}
  const token=generation;
  attached=true;paused=false;listeners=new AbortController();
  audio.preload="none";
  audio.volume=volume/100;
  lastProgress=Date.now();lastPosition=-1;lastTick=Date.now();playStarted=0;
  const source=stations[selected].urls[sourceIndex];
  const url=stations[selected].cacheBust?(()=>{const u=new URL(source);u.searchParams.set("t",String(Date.now()));return u.href})():source;
  const active=()=>wanted&&token===generation&&attached&&audio.getAttribute("src")===url;
  const on=(event,callback)=>audio.addEventListener(event,()=>{if(active())callback()},{signal:listeners.signal});
  const progressed=()=>{lastPosition=audio.currentTime;lastProgress=Date.now();if(playStarted&&lastProgress-playStarted>15000)attempt=0};
  on("playing",()=>{clearTimeout(startTimer);startTimer=null;playStarted=Date.now();progressed();render("playing")});
  on("timeupdate",()=>{if(audio.currentTime!==lastPosition){progressed();if(state==="buffering")render("playing")}});
  on("waiting",()=>{if(state==="playing")render("buffering")});
  on("stalled",()=>{if(state==="playing")render("buffering")});
  on("pause",()=>{if(state==="playing"&&audio.paused&&!audio.ended&&!audio.error)pauseSession()});
  on("error",retry);on("ended",retry);
  audio.setAttribute("src",url);
  render("connecting");
  startTimer=setTimeout(()=>{if(active())retry()},18000);
  try{
    const pending=audio.play();
    if(pending&&typeof pending.catch==="function")pending.catch(error=>{
      if(!active())return;
      if(error.name==="NotAllowedError"){stop("blocked");return}
      if(error.name!=="AbortError")retry();
    });
  }catch{if(active())retry()}
}
function select(id){
  selected=id;save("station",id);attempt=0;sourceIndex=0;mediaMetadata()
}
function start(id=selected,toggle=true){
  if(!Object.hasOwn(stations,id))return;
  if(toggle&&(wanted||embeddedActive)&&id===selected){stop();return}
  if(!streamable(id)){if(embeddable(id)){openEmbedded(id);return}stop();select(id);render("external");return}
  closeEmbedded();select(id);wanted=true;paused=false;connect()
}
function cycle(direction,includeEmbed=false){
  const available=keys.filter(includeEmbed?playable:streamable);
  if(!available.length)return;
  const i=available.indexOf(selected);
  const next=available[(i<0?(direction>0?0:available.length-1):i+direction+available.length)%available.length];
  start(next,false)
}
function watchdog(foreground=false){
  if(!wanted)return;
  if(!navigator.onLine){if(attached||state!=="offline"){detach();render("offline")}return}
  if(!attached){if(foreground&&(state==="offline"||state==="retry"&&Date.now()>=retryDue))connect();return}
  const now=Date.now(),gap=now-lastTick;
  lastTick=now;
  if(audio.currentTime!==lastPosition){lastPosition=audio.currentTime;lastProgress=now;if(playStarted&&now-playStarted>15000)attempt=0;return}
  if(audio.paused&&state==="playing"&&!audio.ended&&!audio.error){pauseSession();return}
  if(gap>12000&&!foreground){lastProgress=now;return}
  if(now-lastProgress>20000&&(gap<=12000||audio.readyState<3||state==="buffering"))retry()
}
for(const button of document.querySelectorAll("[data-station]")){button.addEventListener("click",()=>start(button.dataset.station));const logo=button.querySelector(".station-logo img");if(logo){logo.addEventListener("error",()=>{logo.hidden=true});if(logo.complete&&!logo.naturalWidth)logo.hidden=true}}
$("play").addEventListener("click",()=>start());
$("retry").addEventListener("click",()=>{if(embeddedActive||(!streamable(selected)&&embeddable(selected))){openEmbedded(selected);return}if(streamable(selected)){closeEmbedded();wanted=true;paused=false;attempt=0;sourceIndex=0;mediaMetadata();connect()}});
fallbackButton?.addEventListener("click",()=>openEmbedded(selected));
$("previous")?.addEventListener("click",()=>cycle(-1,true));
$("next")?.addEventListener("click",()=>cycle(1,true));
function renderVolume(){$("vol").value=String(volume);$("vol").style.setProperty("--volume",volume+"%");$("volValue").textContent=volume+"%"}
$("vol").addEventListener("input",()=>{volume=Number($("vol").value);save("volume",volume);audio.volume=volume/100;renderVolume()});
window.addEventListener("offline",()=>{if(wanted){detach();render("offline")}});
window.addEventListener("online",()=>{if(wanted&&(state==="offline"||state==="retry"))connect()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)watchdog(true)});
window.addEventListener("pageshow",()=>watchdog(true));
if(session()){
  for(const [action,handler] of Object.entries({
    play:()=>{if(!wanted&&!embeddedActive&&streamable(selected))start(selected,false)},
    pause:()=>{if(wanted)pauseSession()},
    stop:()=>stop(),
    previoustrack:()=>cycle(-1),
    nexttrack:()=>cycle(1)
  })){try{session().setActionHandler(action,handler)}catch{}}
  for(const action of ["seekbackward","seekforward","seekto"]){try{session().setActionHandler(action,null)}catch{}}
}
const search=$("stationSearch");
if(search)search.addEventListener("input",()=>{
  const term=search.value.trim().toLocaleLowerCase("bg");
  let count=0;
  for(const button of document.querySelectorAll("[data-station]")){
    const row=button.closest(".station"),id=button.dataset.station;
    const visible=!term||(id+" "+button.textContent+" "+stations[id].name).toLocaleLowerCase("bg").includes(term);
    row.hidden=!visible;if(visible)count++;
  }
  $("stationCount").textContent=String(count).padStart(2,"0");
  $("noStations").hidden=count!==0;
});
setInterval(()=>watchdog(false),3000);
renderVolume();render(streamable(selected)?"ready":embeddable(selected)?"embeddedReady":"external");mediaMetadata();
})();
