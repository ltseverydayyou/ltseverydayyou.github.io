import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import { selectReleaseAssets } from "../scripts/release-downloads.mjs";

test("the download module loads once and embedded HTML templates cannot break page scripts", () => {
    const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
    assert.equal(html.split('src="scripts/release-downloads.mjs"').length - 1, 1);
    let checked = 0;
    for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/\bsrc\s*=|application\/ld\+json/.test(match[1])) continue;
        new vm.Script(match[2], { filename: `page-script-${checked++}.js` });
    }
    assert.ok(checked >= 2);
});

function release(project, tag, names, extra = {}) {
    return { tag_name: tag, ...extra, assets: { links: names.map(name => ({ name,
        direct_asset_url: `https://gitlab.com/ltseverydayyou/${project}/-/releases/${tag}/downloads/${name}`,
    })) } };
}

test("MCP download cards select a published manager instead of the newer runtime channel", () => {
    const result = selectReleaseAssets([
        release("roblox-mcp-bridge", "runtime-latest", ["RobloxMcpRuntime-v2.6.1-abcdef123456.zip"]),
        release("roblox-mcp-bridge", "v2.6.1", ["RobloxMcpManager-v2.6.1.exe"]),
    ], "mcp");
    assert.equal(result.windows.version, "2.6.1");
    assert.ok(result.windows.url.endsWith("/releases/v2.6.1/downloads/RobloxMcpManager-v2.6.1.exe"));
    assert.equal(result.android, undefined);
});

test("each platform retains its newest available release asset", () => {
    const result = selectReleaseAssets([
        release("roblox-mcp-bridge", "v2.10.0", ["RobloxMcpManager-v2.10.0.exe"]),
        release("roblox-mcp-bridge", "v2.9.0", ["RobloxMcpManager-v2.9.0.exe", "RobloxMcpManager-Android-v0.5.9.apk"]),
    ], "mcp");
    assert.equal(result.windows.version, "2.10.0");
    assert.equal(result.android.version, "2.9.0");
});

test("Dungeon cards accept Windows GitLab releases and the existing Android channel", () => {
    const result = selectReleaseAssets([
        release("ltseverydayyou.gitlab.io", "dungeon-windows-v1.1.2", ["ltseverydayyou-Hub-Windows.exe"]),
        release("ltseverydayyou.gitlab.io", "dungeon-1.1", ["ltseverydayyou-Hub.apk"]),
    ], "hub");
    assert.equal(result.windows.version, "1.1.2");
    assert.equal(result.android.version, "1.1");
});

test("download cards reject external URLs, future releases and prereleases", () => {
    const bad = release("roblox-mcp-bridge", "v2.7.0", ["RobloxMcpManager-v2.7.0.exe"]);
    bad.assets.links[0].direct_asset_url = "https://evil.invalid/manager.exe";
    assert.deepEqual(selectReleaseAssets([
        bad,
        release("roblox-mcp-bridge", "v2.8.0", ["RobloxMcpManager-v2.8.0.exe"], { upcoming_release: true }),
        release("roblox-mcp-bridge", "v2.9.0-beta", ["RobloxMcpManager-v2.9.0.exe"]),
    ], "mcp"), {});
});

test("invalid API responses leave fallback links available", () => {
    assert.deepEqual(selectReleaseAssets({ message: "not found" }, "hub"), {});
    assert.deepEqual(selectReleaseAssets([], "unknown"), {});
});
