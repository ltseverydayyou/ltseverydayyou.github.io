import { readFile, writeFile } from "node:fs/promises";
import { projects, selectReleaseAssets, fetchReleases, blockAdsAndroid } from "./release-downloads.mjs";

const file = new URL("../index.html", import.meta.url);
const formats = { android: "APK", windows: "EXE", portable: "ZIP" };
const results = await Promise.all(Object.entries(projects).map(async ([kind, config]) => {
    const releases = await fetchReleases("https://api.github.com/repos/ltseverydayyou/" + config.slug + "/releases?per_page=100");
    return [kind, selectReleaseAssets(releases, kind)];
}));
const upstream = blockAdsAndroid(await fetchReleases("https://api.github.com/repos/pass-with-high-score/blockads-android/releases?per_page=100", "application/vnd.github+json"))[0];
if (!upstream) throw new Error("No BlockAds Android APK found.");

let html = await readFile(file, "utf8");
for (const [kind, selected] of results) {
    for (const [platform, asset] of Object.entries(selected)) {
        const pattern = new RegExp('(<a\\b[^>]*\\bdata-' + kind + '-platform="' + platform + '"[^>]*>)([\\s\\S]*?)(</a>)', "g");
        html = html.replace(pattern, (_, open, body, close) => {
            const label = new RegExp('(\\bdata-' + kind + '-asset-version>)[^<]*(</span>)');
            if (!label.test(body)) return open + body + close;
            return open.replace(/href="[^"]*"/, 'href="' + asset.url + '"') + body.replace(label, "$1" + formats[platform] + " · v" + asset.version + "$2") + close;
        });
        console.log(kind, platform, "v" + asset.version);
    }
    const release = selected.windows || selected.android || selected.portable;
    if (!release) continue;
    html = html.replace(new RegExp('(\\bdata-' + kind + '-release-version>)[^<]*(</span>)', "g"), (_, a, b) => a + release.tag + b);
    html = html.replace(new RegExp('<a\\b[^>]*\\bdata-' + kind + '-release-link(?=[\\s>])[^>]*>', "g"), open => open.replace(/href="[^"]*"/, 'href="' + release.page + '"'));
}

html = html.replace(/(<select id="blockads-version"[^>]*>\s*<option>)[^<]*(<\/option>)/, (_, a, b) => a + upstream.tag + " · Latest" + b);
html = html.replace(/<a\b[^>]*\bid="blockads-download"[^>]*>/, open => open.replace(/href="[^"]*"/, 'href="' + upstream.url + '"'));
html = html.replace(/(\bid="blockads-download-version">)[^<]*(<\/span>)/, (_, a, b) => a + "APK · " + upstream.tag + b);
console.log("blockads android", upstream.tag);
await writeFile(file, html, "utf8");
