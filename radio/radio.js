"use strict";
const stations = {
  radio1: {site:"https://radio1rock.bg/",name:"Радио 1 Рок", urls:["https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO_1_ROCKAAC_H.aac?dist=WEBSITEBG","https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO_1_ROCKAAC_L.aac?dist=WEBSITEBG"]},
  classic: {site:"https://www.radio.net/s/classicmetal",name:"Classic Metal Radio",urls:["https://quincy.torontocast.com:2100/stream"]},
  zrock: {site:"https://zrock.bg/",name:"Z-Rock",urls:["https://cdn.bweb.bg/radio/z-rock.mp3"]},
  naxi: {site:"https://www.naxi.rs/live",name:"Naxi Radio",urls:["https://naxi128ssl.streaming.rs:9152/;stream.nsv","https://naxi128ssl.streaming.rs:9152/"]},
  vanilla: {site:"https://vanillaradio.com/listen-smooth-flavors/",name:"Vanilla Radio – Smooth Flavors",urls:["https://smooth.vanillaradio.com:8032/live"]},
  hardradio:{site:"https://www.radio.net/s/hardradio",name:"HardRadio",urls:["https://audio.cloudrad.io/f2c5b909/live"]},
  bgradio:{site:"https://www.bgradio.bg/",name:"БГ Радио",urls:["https://playerservices.streamtheworld.com/api/livestream-redirect/BG_RADIOAAC_H.aac?dist=WEBSITEBG","https://playerservices.streamtheworld.com/api/livestream-redirect/BG_RADIOAAC_L.aac?dist=WEBSITEBG"]}
};
const $ = id => document.getElementById(id);
const read = (key, fallback) => {try{return localStorage.getItem("radio:"+key) ?? fallback}catch{return fallback}};
const save = (key,value) => {try{localStorage.setItem("radio:"+key,value)}catch{}};
let selected=read("station","radio1");
if(!Object.hasOwn(stations,selected)) selected="radio1";
let volume=Math.max(0,Math.min(100,Number(read("volume","100"))||0));
let current=null, wanted=false, state="ready", generation=0, attempt=0, sourceIndex=0, retryTimer=null, startTimer=null, lastProgress=0, lastPosition=-1, lastTick=0, playStarted=0;
const statusText={ready:"Готово за слушане",connecting:"Свързване…",playing:"Радиото свири",stopped:"Радиото е спряно",buffering:"Зареждане на звука…",offline:"Няма интернет. Изчакване…",blocked:"Натиснете Пусни, за да продължите"};
let renderedStation=null;
function render(next, message){
  state=next;
  const changed=renderedStation!==null&&renderedStation!==selected;
  renderedStation=selected;
  document.querySelector(".desk").dataset.state=state;
  $("selected").textContent=stations[selected].name;
  if(changed&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
    const title=document.querySelector(".now-text");
    if(title?.animate){
      title.getAnimations().forEach(animation=>animation.cancel());
      title.animate([{opacity:0.32,transform:"translateY(5px)"},{opacity:1,transform:"translateY(0)"}],{duration:280,easing:"cubic-bezier(.2,.8,.2,1)"});
    }
  }
  $("official").href=stations[selected].site;
  $("status").textContent=message||statusText[state]||"Свързване отново…";
  $("playText").textContent=wanted?"Спри":"Пусни";
  $("play").setAttribute("aria-label",wanted?"Спри радиото":"Пусни радиото");
  $("playIcon").setAttribute("d",wanted?"M6 5h4v14H6zm8 0h4v14h-4z":"M8 5v14l12-7z");
  $("connection").textContent=state==="playing"?"Свързано":state==="offline"?"Изчакване на интернет":"Автоматично възстановяване";
  for(const button of document.querySelectorAll("[data-station]")){
    const on=button.dataset.station===selected;
    button.setAttribute("aria-pressed",String(on));
    button.querySelector(".station-action").textContent=on&&wanted?"■":"▶";
  }
  try{if(navigator.mediaSession) navigator.mediaSession.playbackState=state==="playing"?"playing":wanted?"paused":"none"}catch{}
}
function clearTimers(){clearTimeout(retryTimer);clearTimeout(startTimer);retryTimer=startTimer=null}
function disconnect(){
  generation++;clearTimers();
  if(current){const old=current;current=null;old.pause();old.removeAttribute("src");old.load()}
}
function mediaMetadata(){
  try{if(navigator.mediaSession&&typeof MediaMetadata!=="undefined")navigator.mediaSession.metadata=new MediaMetadata({title:stations[selected].name,artist:"Радио на живо"})}catch{}
}
function stop(mode="stopped"){
  wanted=false;attempt=0;sourceIndex=0;disconnect();render(mode)
}
function retry(reason){
  if(!wanted)return;
  disconnect();
  if(!navigator.onLine){render("offline");return}
  const index=attempt++;
  sourceIndex=(sourceIndex+1)%stations[selected].urls.length;
  const seconds=Math.min(30,2**Math.min(index+1,5));
  render("retry","Прекъсната връзка. Нов опит след "+seconds+" сек.");
  retryTimer=setTimeout(()=>{retryTimer=null;if(wanted)connect()},seconds*1000)
}
function connect(){
  if(!wanted)return;
  disconnect();
  if(!navigator.onLine){render("offline");return}
  const token=generation;
  const audio=new Audio();
  current=audio;
  audio.preload="none";audio.volume=volume/100;
  lastProgress=Date.now();lastPosition=-1;lastTick=Date.now();playStarted=0;
  const active=()=>wanted&&token===generation&&audio===current;
  const on=(event,callback)=>audio.addEventListener(event,()=>{if(active())callback()});
  const progressed=()=>{lastPosition=audio.currentTime;lastProgress=Date.now();if(playStarted&&lastProgress-playStarted>15000)attempt=0};
  on("playing",()=>{clearTimeout(startTimer);startTimer=null;playStarted=Date.now();progressed();render("playing")});
  on("timeupdate",()=>{if(audio.currentTime!==lastPosition){progressed();if(state==="buffering")render("playing")}});
  on("waiting",()=>{if(state==="playing")render("buffering")});
  on("stalled",()=>{if(state==="playing")render("buffering")});
  on("error",()=>retry("error"));
  on("ended",()=>retry("ended"));
  audio.src=stations[selected].urls[sourceIndex];
  render("connecting");
  startTimer=setTimeout(()=>{if(active())retry("timeout")},18000);
  try{
    const pending=audio.play();
    if(pending&&typeof pending.catch==="function")pending.catch(error=>{
      if(!active())return;
      if(error.name==="NotAllowedError"){stop("blocked");return}
      retry("play");
    });
  }catch{if(active())retry("play")}
}
function start(id=selected){
  if(!Object.hasOwn(stations,id))return;
  if(wanted&&id===selected){stop();return}
  selected=id;save("station",id);wanted=true;attempt=0;sourceIndex=0;mediaMetadata();connect()
}
function watchdog(){
  if(!wanted||!current)return;
  const now=Date.now(),gap=now-lastTick;
  lastTick=now;
  if(!navigator.onLine){disconnect();render("offline");return}
  if(current.currentTime!==lastPosition){lastPosition=current.currentTime;lastProgress=now;if(playStarted&&now-playStarted>15000)attempt=0;return}
  if(gap>12000){lastProgress=now;return}
  if(now-lastProgress>20000)retry("watchdog");
}
for(const button of document.querySelectorAll("[data-station]"))button.addEventListener("click",()=>start(button.dataset.station));
$("play").addEventListener("click",()=>start());
$("retry").addEventListener("click",()=>{wanted=true;attempt=0;sourceIndex=0;mediaMetadata();connect()});
function renderVolume(){$("vol").value=String(volume);$("vol").style.setProperty("--volume",volume+"%");$("volValue").textContent=volume+"%"}
$("vol").addEventListener("input",()=>{volume=Number($("vol").value);save("volume",volume);if(current)current.volume=volume/100;renderVolume()});
window.addEventListener("offline",()=>{if(wanted){disconnect();render("offline")}});
window.addEventListener("online",()=>{if(wanted&&(state==="offline"||state==="retry"))connect()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){if(wanted&&state==="offline"&&navigator.onLine)connect();else watchdog()}});
try{if(navigator.mediaSession){navigator.mediaSession.setActionHandler("play",()=>{if(!wanted)start()});navigator.mediaSession.setActionHandler("pause",()=>stop());navigator.mediaSession.setActionHandler("stop",()=>stop())}}catch{}
setInterval(watchdog,3000);
renderVolume();render("ready");mediaMetadata();
