import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { projects, compare, selectReleaseAssets, fetchReleases, blockAdsAndroid } from "./release-downloads.mjs";

const defaultFile = new URL("../index.html", import.meta.url);
const formats = { android: "APK", windows: "EXE", portable: "ZIP", tv: "APK" };
const attr = value => String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// All URLs are checked by the release selector. Keep the last working static
// links whenever a repo is unavailable or has no compatible stable asset.
export function applyReleaseUpdates(html, results, upstream) {
    for (const [kind, selected] of results) {
        for (const [platform, asset] of Object.entries(selected)) {
            const pattern = new RegExp('(<a\\b[^>]*\\bdata-' + kind + '-platform="' + platform + '"[^>]*>)([\\s\\S]*?)(</a>)', "g");
            html = html.replace(pattern, (_, open, body, close) => {
                const label = new RegExp('(\\bdata-' + kind + '-asset-version>)([^<]*)(</span>)');
                const current = label.exec(body)?.[2]?.match(/v(\d+(?:\.\d+)+)/i)?.[1];
                if (current && compare(asset.version, current) < 0) return open + body + close;
                const text = formats[platform] + " · v" + asset.version;
                let nextBody;
                if (label.test(body)) nextBody = body.replace(label, (_, a, old, b) => a + text + b);
                else {
                    // Hub Android initially links to the releases page rather than an APK.
                    nextBody = body.replace(">Android releases<", ">Download Android<") +
                        '<span class="download-entry__version" data-' + kind + '-asset-version>' + text + '</span>';
                }
                return open.replace(/href="[^"]*"/, 'href="' + attr(asset.url) + '"') + nextBody + close;
            });
        }
        const release = selected.windows || selected.android || selected.portable;
        if (!release) continue;
        html = html.replace(new RegExp('(\\bdata-' + kind + '-release-version>)[^<]*(</span>)', "g"), (_, a, b) => a + release.tag + b);
        html = html.replace(new RegExp('<a\\b[^>]*\\bdata-' + kind + '-release-link(?=[\\s>])[^>]*>', "g"), open => open.replace(/href="[^"]*"/, 'href="' + attr(release.page) + '"'));
    }

    if (upstream?.length) {
        const latest = upstream[0];
        const current = html.match(/\bid="blockads-download-version">[^<]*v(\d+(?:\.\d+)+)/i)?.[1];
        // Don't replace a newer known-good Android version with an incomplete
        // or stale API result. The picker otherwise includes every stable APK.
        if (!current || compare(latest.version, current) >= 0) {
            const options = upstream.map((apk, i) => '<option value="' + attr(apk.url) +
                '" data-tag="' + attr(apk.tag) + '">' + attr(apk.tag) + (i === 0 ? " · Latest" : "") + "</option>");
            html = html.replace(/(<select id="blockads-version"[^>]*>)[\s\S]*?(<\/select>)/, (_, a, b) => a + "\n" +
                options.map(o => "                                                                        " + o).join("\n") +
                "\n                                                                    " + b);
            html = html.replace(/<a\b[^>]*\bid="blockads-download"[^>]*>/, open => open.replace(/href="[^"]*"/, 'href="' + attr(latest.url) + '"'));
            html = html.replace(/(\bid="blockads-download-version">)[^<]*(<\/span>)/, (_, a, b) => a + "APK · " + latest.tag + b);
        }
    }
    return html.replace("scripts/release-downloads.mjs?v=8", "scripts/release-downloads.mjs?v=9");
}

async function allReleases(repo, token, fetchPage) {
    const releases = [];
    // The limit is a guard against unexpected infinite pagination. An incomplete
    // response is not a successful refresh (the existing links stay untouched).
    for (let page = 1; page <= 20; page++) {
        const pageResults = await fetchPage("https://api.github.com/repos/" + repo + "/releases?per_page=100&page=" + page,
            "application/vnd.github+json", token);
        releases.push(...pageResults);
        if (pageResults.length < 100) return releases;
    }
    throw new Error("Release list exceeds pagination limit.");
}

export async function collectReleaseUpdates(token, fetchPage = fetchReleases, log = console) {
    const results = [];
    const failed = [];
    // Sequential API calls avoid creating a burst of rate-limited requests.
    for (const [kind, config] of Object.entries(projects)) {
        try {
            const selected = selectReleaseAssets(await allReleases("ltseverydayyou/" + config.slug, token, fetchPage), kind);
            if (!Object.keys(selected).length) throw new Error("No compatible stable release assets.");
            results.push([kind, selected]);
            for (const [platform, asset] of Object.entries(selected)) log.log(kind, platform, "v" + asset.version);
        } catch (error) {
            failed.push(kind);
            log.warn(kind + ": preserving existing links (" + error.message + ")");
        }
    }
    let upstream = [];
    try {
        upstream = blockAdsAndroid(await allReleases("pass-with-high-score/blockads-android", token, fetchPage));
        if (!upstream.length) throw new Error("No supported Android releases.");
        log.log("blockads android", upstream[0].tag, "(" + upstream.length + " versions)");
    } catch (error) {
        failed.push("blockads-android");
        log.warn("blockads android: preserving existing picker (" + error.message + ")");
    }
    return {results, upstream, failed};
}

async function main() {
    const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || "";
    if (!token && process.env.GITHUB_ACTIONS) throw new Error("GitHub Actions token is missing.");
    const {results, upstream, failed} = await collectReleaseUpdates(token);
    if (!results.length && !upstream.length) throw new Error("No release lookups succeeded; nothing was changed.");
    const files = process.argv.length > 2 ? process.argv.slice(2).map(p => resolve(p)) : [defaultFile];
    for (const file of files) {
        const html = await readFile(file, "utf8");
        const updated = applyReleaseUpdates(html, results, upstream);
        if (updated !== html) {
            await writeFile(file, updated, "utf8");
            console.log("Updated", String(file));
        } else console.log("Already current:", String(file));
    }
    if (failed.length) console.warn("Partial refresh: " + failed.join(", "));
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    await main();
}
