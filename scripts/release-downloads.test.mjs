import assert from "node:assert/strict";
import {selectReleaseAssets as select} from "./release-downloads.mjs";
const make = (slug,tag_name,names,extra={}) => ({
    tag_name, ...extra, assets:names.map(name=>({name,browser_download_url:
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
