import assert from "node:assert/strict";
import {selectReleaseAssets as select} from "./release-downloads.mjs";
const make = (slug,tag_name,names,extra={}) => ({
    tag_name, ...extra, assets:names.map(name=>({name,state:"uploaded",browser_download_url:
        "https://github.com/ltseverydayyou/"+slug+"/releases/download/"+tag_name+"/"+name}))
});
const opt=(tag,extra)=>make("vyperia-optimizer",tag,["Vyperia-Optimizer.apk","Vyperia-Optimizer.exe","Vyperia-Optimizer.exe.sha256"],extra);
const picked=select([opt("v1.1.0"),opt("v1.1.0-windows"),opt("v1.0.2"),opt("v2.0.0",{draft:true}),opt("v2.0.1",{prerelease:true})],"optimizer");
assert.equal(picked.android.version,"1.1.0");
assert.equal(picked.windows.tag,"v1.1.0-windows");
assert.deepEqual(select([make("elsewhere","v1.0.0",["Vyperia-Optimizer.exe"])],"optimizer"),{});
const bad=opt("v9.0.0");
for (const asset of bad.assets) asset.browser_download_url="https://example.com/"+asset.name;
assert.deepEqual(select([bad],"optimizer"),{});
const mcp=select([make("roblox-mcp-bridge","v2.8.1",["RobloxMcpManager-Android-v0.6.6.apk","RobloxMcpManager-v2.8.1.exe"])],"mcp");
assert.equal(mcp.windows.version,"2.8.1");
assert.equal(mcp.android.version,"0.6.6");
const lag=select([make("Lag-Switcher","android-v1.1.1",["VyperiaLagSwitch-Android-v1.1.1.apk"]),make("Lag-Switcher","windows-v1.0.0",["VyperiaLagSwitch.exe"])],"lag");
assert.equal(lag.android.version,"1.1.1");
assert.equal(lag.windows.url,"https://github.com/ltseverydayyou/Lag-Switcher/releases/download/windows-v1.0.0/VyperiaLagSwitch.exe");
assert.equal(select([make("vyperia-rpc","v1.1.1",["Vyperia-RPC-v1.1.1.apk"])],"rpc").android.version,"1.1.1");
const iconManager=select([
    make("Vyperia-Icon-Manager","v1.0.0",["Vyperia-Icon-Manager-v1.0.0.apk","Vyperia-Icon-Manager-v1.0.0.apk.sha256"]),
    make("Vyperia-Icon-Manager","v1.2.0",["Vyperia-Icon-Manager-v1.2.0.apk"],{draft:true}),
    make("Vyperia-Icon-Manager","v2.0.0",["Vyperia-Icon-Manager-v2.0.0.apk"],{prerelease:true}),
],"icon-manager");
assert.equal(iconManager.android.version,"1.0.0");
assert.equal(iconManager.android.url,"https://github.com/ltseverydayyou/Vyperia-Icon-Manager/releases/download/v1.0.0/Vyperia-Icon-Manager-v1.0.0.apk");
assert.deepEqual(select([make("elsewhere","v1.0.0",["Vyperia-Icon-Manager-v1.0.0.apk"])],"icon-manager"),{});
console.log("GitHub release selection tests passed.");

import { applyReleaseUpdates, collectReleaseUpdates } from "./refresh-release-downloads.mjs";
import { blockAdsAndroid, fetchReleases, bindBlockAdsAndroid } from "./release-downloads.mjs";

const newIcon = select([make("Vyperia-Icon-Manager","v1.0.1",["Vyperia-Icon-Manager-v1.0.1.apk"])],"icon-manager");
const incomplete = make("Vyperia-Icon-Manager","v99.0.0",["Vyperia-Icon-Manager-v99.0.0.apk"]);
incomplete.assets[0].state = "new";
assert.deepEqual(select([incomplete],"icon-manager"),{});
const sample = '<a data-icon-manager-platform="android" href="old"><span data-icon-manager-asset-version>APK · v1.0.0</span></a>' +
 '<a data-rpc-platform="android" href="known"><span data-rpc-asset-version>APK · v1.1.1</span></a>' +
 '<select id="blockads-version" disabled><option>v7.0.0 · Latest</option></select>' +
 '<a id="blockads-download" href="original"><span id="blockads-download-version">APK · v7.0.0</span></a>';
const upstream = [{tag:"v7.2.2",version:"7.2.2",url:"https://github.com/pass-with-high-score/blockads-android/releases/download/v7.2.2/app-github-universal-release.apk"},
 {tag:"v7.2.1",version:"7.2.1",url:"https://github.com/pass-with-high-score/blockads-android/releases/download/v7.2.1/app-github-universal-release.apk"}];
const result = applyReleaseUpdates(sample,[["icon-manager",newIcon]],upstream);
assert.match(result,/Vyperia-Icon-Manager-v1\.0\.1\.apk/);
assert.match(result,/APK · v1\.0\.1/);
assert.match(result,/data-rpc-platform="android" href="known"/);
assert.match(result,/data-tag="v7\.2\.1"/);
assert.equal(applyReleaseUpdates(result,[["icon-manager",newIcon]],upstream),result);
assert.equal(applyReleaseUpdates(result,[["icon-manager",iconManager]],[]),result);
assert.equal(applyReleaseUpdates(result,[],[]),result);
assert.deepEqual(blockAdsAndroid([{tag_name:"v7.2.2",assets:[{name:"app-github-universal-release.apk",state:"uploaded",browser_download_url:upstream[0].url}]}]),[upstream[0]]);

let request;
await fetchReleases("https://api.github.com/repos/example/example/releases","application/json","test-token",async (url, opts) => {
 request={url,opts};return {ok:true,json:async()=>[]};
});
assert.equal(request.opts.headers.Authorization,"Bearer test-token");
assert.equal(request.opts.redirect,"error");
await assert.rejects(() => fetchReleases("https://example.com/releases","application/json","test-token",()=>{throw new Error("should not fetch")}),/Untrusted/);
let calls=0;
const quiet={log(){},warn(){}};
const partial=await collectReleaseUpdates("test-token",async (url,accept,token)=>{
 assert.equal(token,"test-token");calls++;
 if(url.includes("/Vyperia-Icon-Manager/"))return [make("Vyperia-Icon-Manager","v1.0.1",["Vyperia-Icon-Manager-v1.0.1.apk"])];
 throw new Error("simulated 403");
},quiet);
assert.equal(partial.results.length,1);
assert.ok(partial.failed.includes("rpc")&&partial.failed.includes("blockads-android"));
assert.ok(calls>10);
const selectNode={options:upstream.map(a=>({value:a.url,dataset:{tag:a.tag}})),selectedIndex:0,disabled:true,addEventListener(_,fn){this.onChange=fn;}};
const downloadNode={},labelNode={},statusNode={};
const doc={getElementById(id){return {"blockads-version":selectNode,"blockads-download":downloadNode,"blockads-download-version":labelNode,"blockads-status":statusNode}[id];}};
bindBlockAdsAndroid(doc);assert.equal(selectNode.disabled,false);assert.equal(downloadNode.href,upstream[0].url);
selectNode.selectedIndex=1;selectNode.onChange();assert.equal(downloadNode.href,upstream[1].url);
console.log("Authenticated static refresh, partial failure, no downgrade, and offline picker tests passed.");

// Phone Cloner has three independent stable release streams.
const phone = (tag, name, extra) => make("phone-cloner",tag,[name,name+".sha256"],extra);
const phoneCurrent = select([
    phone("v1.4.1","VyperiaPhoneCloner-v1.4.1.apk"),
    phone("v1.4.0","VyperiaPhoneCloner-v1.4.0.apk"),
    phone("windows-v1.0.0","VyperiaPhoneCloner-Windows-v1.0.0-x64.exe"),
    phone("tv-v1.0.0","VyperiaPhoneCloner-TV-v1.0.0.apk"),
    phone("tv-v9.0.0","VyperiaPhoneCloner-TV-v9.0.0.apk",{prerelease:true}),
    phone("windows-v9.0.0","VyperiaPhoneCloner-Windows-v9.0.0-x64.exe",{draft:true}),
],"phone");
assert.deepEqual(Object.keys(phoneCurrent).sort(),["android","tv","windows"]);
assert.equal(phoneCurrent.android.version,"1.4.1");
assert.equal(phoneCurrent.windows.tag,"windows-v1.0.0");
assert.equal(phoneCurrent.tv.tag,"tv-v1.0.0");
const phoneCard = ["android","windows","tv"].map(p=>'<a data-phone-platform="'+p+'" href="old-'+p+'"><span data-phone-asset-version>v0.1.0</span></a>').join("");
const currentCard = applyReleaseUpdates(phoneCard,[["phone",phoneCurrent]],[]);
assert.match(currentCard,/data-phone-platform="android" href="[^"]+v1\.4\.1\.apk"><span data-phone-asset-version>APK \u00b7 v1\.4\.1/);
assert.match(currentCard,/data-phone-platform="windows" href="[^"]+v1\.0\.0-x64\.exe"><span data-phone-asset-version>EXE \u00b7 v1\.0\.0/);
assert.match(currentCard,/data-phone-platform="tv" href="[^"]+VyperiaPhoneCloner-TV-v1\.0\.0\.apk"><span data-phone-asset-version>APK \u00b7 v1\.0\.0/);
const tvNew = select([phone("tv-v1.2.0","VyperiaPhoneCloner-TV-v1.2.0.apk")],"phone");
const nextCard = applyReleaseUpdates(currentCard,[["phone",tvNew]],[]);
assert.equal(nextCard, currentCard.replaceAll("tv-v1.0.0","tv-v1.2.0").replace("TV-v1.0.0.apk","TV-v1.2.0.apk").replace(/(data-phone-platform="tv"[\s\S]*?APK \u00b7 v)1\.0\.0/,(_,prefix)=>prefix+"1.2.0"));
assert.equal(applyReleaseUpdates(nextCard,[["phone",phoneCurrent]],[]),nextCard);
assert.equal(applyReleaseUpdates(nextCard,[],[]),nextCard);
console.log("Phone Cloner independent Android, Windows, TV release refresh tests passed.");

const component = select([make("android-google-component-control","v1.0.0",["Vyperia-Component-Control-1.0.0.apk","safetycore-placeholder.apk","verifier-placeholder.apk","contactkeys-placeholder.apk"]),make("android-google-component-control","safetycore-placeholder-v2147483647",["SafetyCore-Placeholder-v2147483647.apk"]),make("android-google-component-control","v9.0.0",["Vyperia-Component-Control-9.0.0.apk"],{draft:true})],"component-control");
assert.deepEqual(Object.keys(component),["android"]);
assert.equal(component.android.version,"1.0.0");
assert.equal(component.android.name,"Vyperia-Component-Control-1.0.0.apk");
const componentCard = '<a data-component-control-platform="android" href="old"><span data-component-control-asset-version>v0.1.0</span></a>';
assert.match(applyReleaseUpdates(componentCard,[["component-control",component]],[]),/Vyperia-Component-Control-1\.0\.0\.apk/);
console.log("Component Control release selection tests passed.");

const ytApk = "Vyperia-Android-arm64.apk", ytExe = "Vyperia.exe";
const ytRelease = (tag, files, extra) => make("vyperia-yt-dlp", tag, files, extra);
const ytStable = select([
    ytRelease("v1.0.0", [ytApk, ytExe]),
    ytRelease("v1.1.0", [ytApk]),
    ytRelease("v1.2.0", [ytExe], { draft: true }),
    ytRelease("v2.0.0", [ytApk, ytExe], { prerelease: true }),
    ytRelease("v3.0.0", ["Vyperia-Windows-x64.zip", ytExe+".sha256", "Vyperia-Android-x86.apk"]),
    make("other", "v4.0.0", [ytApk, ytExe]),
], "ytdlp");
assert.equal(ytStable.android.tag, "v1.1.0");
assert.equal(ytStable.windows.tag, "v1.0.0");
const ytCard = ["android","windows"].map(p => '<a data-ytdlp-platform="'+p+'" href="old"><span data-ytdlp-asset-version>v0.1.0</span></a>').join("");
const ytLinks = applyReleaseUpdates(ytCard, [["ytdlp",ytStable]], []);
assert.match(ytLinks, /v1\.1\.0\/Vyperia-Android-arm64\.apk"><span data-ytdlp-asset-version>APK \u00b7 v1\.1\.0/);
assert.match(ytLinks, /v1\.0\.0\/Vyperia\.exe"><span data-ytdlp-asset-version>EXE \u00b7 v1\.0\.0/);
const ytOlder = select([ytRelease("v0.9.9", [ytApk, ytExe])], "ytdlp");
assert.equal(applyReleaseUpdates(ytLinks, [["ytdlp",ytOlder]], []), ytLinks);
console.log("Vyperia yt-dlp Android APK and Windows EXE release refresh tests passed.");
