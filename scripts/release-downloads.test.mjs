import assert from "node:assert/strict";
import { selectReleaseAssets } from "./release-downloads.mjs";

const pkg = (platform, version, ext) => "https://gitlab.com/api/v4/projects/88913030/packages/generic/vyperia-optimizer-" + platform + "/" + version + "/Vyperia-Optimizer." + ext;
const release = (tag_name, links) => ({ tag_name, assets: { links } });
const direct = url => ({ url, direct_asset_url: url });
const old = { url: pkg("windows", "1.0.2", "exe"), direct_asset_url: "https://gitlab.com/ltseverydayyou/vyperia-optimizer/-/releases/v1.1.0/downloads/Vyperia-Optimizer.exe" };
const current = pkg("windows", "1.1.0", "exe");
const android = pkg("android", "1.1.0", "apk");
const selected = selectReleaseAssets([release("v1.1.0", [old]), release("v1.1.0-windows", [direct(current), direct(android), direct(current + ".sha256")])], "optimizer");
assert.equal(selected.windows.version, "1.1.0");
assert.equal(selected.windows.url, current);
assert.equal(selected.android.version, "1.1.0");
assert.equal(selectReleaseAssets([release("v1.1.0", [old])], "optimizer").windows.version, "1.0.2");
const mcpBase = "https://gitlab.com/ltseverydayyou/roblox-mcp-bridge/-/releases/v2.7.0/downloads/";
const mcp = selectReleaseAssets([release("v2.7.0", [direct(mcpBase + "RobloxMcpManager-Android-v0.6.3.apk"), direct(mcpBase + "RobloxMcpManager-v2.7.0.exe")])], "mcp");
assert.equal(mcp.android.version, "0.6.3");
assert.equal(mcp.windows.version, "2.7.0");
assert.deepEqual(selectReleaseAssets([release("v9.0.0", [direct("https://example.com/Vyperia-Optimizer.exe"), direct(pkg("windows", "9.0.0", "exe").replace("88913030", "123"))])], "optimizer"), {});
const rpc = "https://gitlab.com/api/v4/projects/ltseverydayyou%2Fvyperia-rpc/packages/generic/release-assets/v1%2E1%2E1/Vyperia-RPC-v1%2E1%2E1%2Eapk";
assert.equal(selectReleaseAssets([release("v1.1.1", [direct(rpc)])], "rpc").android.version, "1.1.1");
assert.deepEqual(selectReleaseAssets([release("v9.0.0-beta", [direct(current)]), { ...release("v9.0.0", [direct(current)]), upcoming_release: true }], "optimizer"), {});
const lagApk = "https://gitlab.com/api/v4/projects/ltseverydayyou%2FLag-Switcher/packages/generic/android-release/android-v1%2E1%2E1/VyperiaLagSwitch-Android-v1%2E1%2E1%2Eapk";
const lagExe = "https://gitlab.com/ltseverydayyou/Lag-Switcher/-/releases/windows-v1.0.0/downloads/VyperiaLagSwitch.exe";
const lag = selectReleaseAssets([
    release("android-v1.1.1", [direct(lagApk), direct(lagApk + ".sha256")]),
    release("android-v1.1.0", [direct(lagApk.replaceAll("1%2E1%2E1", "1%2E1%2E0"))]),
    release("windows-v1.0.0", [direct(lagExe)]),
], "lag");
assert.equal(lag.android.version, "1.1.1");
assert.equal(lag.android.url, lagApk);
assert.equal(lag.windows.version, "1.0.0");
assert.equal(lag.windows.url, lagExe);
assert.deepEqual(selectReleaseAssets([release("android-v1.1.1", [direct(lagApk.replace("Lag-Switcher", "other-project"))])], "lag"), {});
console.log("Release resolver regression tests passed.");
