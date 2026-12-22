const SITE = "https://github.com";
const OWNER = "ltseverydayyou";
const GITHUB = "https://github.com/pass-with-high-score/blockads-android";
const VERSION = /^v(\d+\.\d+\.\d+)(?:-(?:windows|android|portable|win|win64|win-x64|arm64))?$/i;

const formats = { android: "APK", portable: "ZIP", windows: "EXE" };

export const projects = {
    mcp: {
        id: 87649006, slug: "roblox-mcp-bridge",
        files: {
            windows: /^RobloxMcpManager-v\d+\.\d+\.\d+\.exe$/,
            android: /^RobloxMcpManager-Android-v\d+\.\d+\.\d+\.apk$/,
        },
    },
    hub: {
        id: 87649078, slug: "ltseverydayyou.github.io",
        tags: /^(?:dungeon-windows-v|dungeon-)(\d+\.\d+(?:\.\d+)?)$/,
        files: { windows: /^ltseverydayyou-Hub-Windows\.exe$/, android: /^ltseverydayyou-Hub\.apk$/ },
    },
    phone: {
        id: 87851186, slug: "phone-cloner",
        files: { android: /^VyperiaPhoneCloner-v\d+\.\d+\.\d+\.apk$/ },
    },
    app: {
        id: 88041049, slug: "app-cloner",
        files: { android: /^VyperiaAppCloner-v\d+\.\d+\.\d+\.apk$/ },
    },
    guard: {
        id: 88721203, slug: "home-guard",
        files: { android: /^HomeGuard(?:-v\d+\.\d+\.\d+)?\.apk$/ },
    },
    git: {
        id: 89206236, slug: "vyperia-git",
        files: { android: /^VyperiaGit-v\d+\.\d+\.\d+\.apk$/ },
    },
    sourcegit: {
        id: 89860076, slug: "sourcegit",
        tags: /^android-v(\d+\.\d+\.\d+)$/i,
        files: { android: /^SourceGit-[\w.-]+-arm64(?:-v8a)?\.apk$/i },
        version(asset, file, platform, tagVersion) {
            return tagVersion;
        },
    },
    rpc: {
        id: 89062021, slug: "vyperia-rpc",
        files: { android: /^Vyperia-RPC-v\d+\.\d+\.\d+\.apk$/ },
    },
    "icon-manager": {
        slug: "Vyperia-Icon-Manager",
        files: { android: /^Vyperia-Icon-Manager-v\d+\.\d+\.\d+\.apk$/ },
    },
    lag: {
        id: 87649096, slug: "Lag-Switcher",
        tags: /^(?:android-v|windows-v|v)(\d+\.\d+\.\d+)$/i,
        files: {
            android: /^VyperiaLagSwitch-Android(?:-v\d+\.\d+\.\d+)?\.apk$/i,
            windows: /^VyperiaLagSwitch(?:-Windows)?(?:-v\d+\.\d+\.\d+)?\.exe$/i,
        },
    },
    optimizer: {
        id: 88913030, slug: "vyperia-optimizer",
        files: { windows: /^Vyperia-Optimizer\.exe$/, android: /^Vyperia-Optimizer\.apk$/ },

    },
    blockads: {
        id: 87649496, slug: "blockads-android",
        tags: /^windows-v(\d+\.\d+(?:\.\d+)?)$/,
        files: {
            windows: /^BlockAds-Windows-Setup-v\d+\.\d+(?:\.\d+)?\.exe$/,
            portable: /^BlockAds-Windows-Portable-v\d+\.\d+(?:\.\d+)?\.zip$/,
        },
    },
    compressor: {
        id: 87649088, slug: "WindowsCompressor",
        files: { windows: /^Compressor\.exe$/ },
    },
    "android-mcp": {
        id: 87710146, slug: "android-mcp",
        files: { android: /^AndroidMcp-v\d+\.\d+\.\d+\.apk$/ },
    },
    "windows-mcp": {
        id: 87724873, slug: "Windows-MCP",
        files: { portable: /^Windows-MCP-\d+\.\d+\.\d+-win-x64\.zip$/ },
    },
};

function compare(left, right) {
    const a = left.split(".").map(Number), b = right.split(".").map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const delta = (a[i] || 0) - (b[i] || 0);
        if (delta) return Math.sign(delta);
    }
    return 0;
}

export function selectReleaseAssets(releases, kind) {
    const config = projects[kind];
    const found = {};
    if (!config || !Array.isArray(releases)) return found;
    for (const release of releases) {
        const tag = release.tag_name || "";
        const v = (config.tags || VERSION).exec(tag)?.[1];
        if (!v || release.draft || release.prerelease || !Array.isArray(release.assets)) continue;
        const root = SITE + "/" + OWNER + "/" + config.slug + "/releases/";
        const page = root + "tag/" + encodeURIComponent(tag);
        for (const asset of release.assets) {
            const name = asset.name || "";
            if (asset.browser_download_url !== root + "download/" + encodeURIComponent(tag) + "/" + encodeURIComponent(name)) continue;
            for (const [platform, pattern] of Object.entries(config.files)) {
                if (!pattern.test(name)) continue;
                const version = config.version?.(asset, name, platform, v) || /v(\d+\.\d+\.\d+)/i.exec(name)?.[1] || v;
                const old = found[platform];
                if (old) {
                    const order = compare(version, old.version);
                    if (order < 0 || (order === 0 && !tag.endsWith("-" + platform))) continue;
                }
                found[platform] = {name, url: asset.browser_download_url, version, tag, page};
            }
        }
    }
    return found;
}

export function blockAdsAndroid(releases) {
    if (!Array.isArray(releases)) return [];
    return releases.flatMap(release => {
        const tag = release.tag_name || "";
        const version = VERSION.exec(tag)?.[1];
        if (!version || release.draft || release.prerelease || !Array.isArray(release.assets)) return [];
        const apks = release.assets.filter(asset => {
            const name = asset.name || "";
            return /^[\w.-]+\.apk$/i.test(name) && !/blockads[-_.]?tv|(?:^|[-_.])(?:android[-_.]?tv|tv)(?:[-_.]|$)/i.test(name)
                && asset.browser_download_url === `${GITHUB}/releases/download/${tag}/${name}`;
        });
        const apk = apks.find(asset => /github.*universal/i.test(asset.name))
            || apks.find(asset => /universal/i.test(asset.name))
            || apks.find(asset => /arm64/i.test(asset.name))
            || apks[0];
        return apk ? [{ tag, version, url: apk.browser_download_url }] : [];
    }).sort((a, b) => compare(b.version, a.version));
}

export async function fetchReleases(url, accept = "application/json") {
    let error;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const response = await fetch(url, { cache: "no-store", headers: { Accept: accept }, signal: AbortSignal.timeout(15000) });
            if (!response.ok) {
                if (response.status < 500 && response.status !== 429) throw Object.assign(new Error(`Release lookup returned HTTP ${response.status}.`), { permanent: true });
                throw new Error(`Release lookup returned HTTP ${response.status}.`);
            }
            return await response.json();
        } catch (err) {
            if (err.permanent) throw err;
            error = err;
            if (!attempt) await new Promise(resolve => setTimeout(resolve, 750));
        }
    }
    throw error;
}

async function syncDownloads(kind) {
    const links = document.querySelectorAll(`[data-${kind}-platform]`);
    if (!links.length) return;
    const selected = selectReleaseAssets(await fetchReleases("https://api.github.com/repos/" + OWNER + "/" + projects[kind].slug + "/releases?per_page=100"), kind);
    links.forEach(link => {
        const platform = link.getAttribute(`data-${kind}-platform`);
        const asset = selected[platform];
        if (!asset) return;
        link.href = asset.url;
        const label = link.querySelector(`[data-${kind}-asset-version]`);
        if (label) label.textContent = `${formats[platform]} · v${asset.version}`;
    });
    const release = selected.windows || selected.android || selected.portable;
    if (!release) return;
    document.querySelectorAll(`[data-${kind}-release-version]`).forEach(label => { label.textContent = release.tag; });
    document.querySelectorAll(`[data-${kind}-release-link]`).forEach(link => { link.href = release.page; });
}

async function syncBlockAdsAndroid() {
    const select = document.getElementById("blockads-version");
    const download = document.getElementById("blockads-download");
    const label = document.getElementById("blockads-download-version");
    const status = document.getElementById("blockads-status");
    if (!select || !download || !label || !status) return;
    try {
        const releaseApi = "https://api.github.com/repos/pass-with-high-score/blockads-android/releases?per_page=100";
        const apks = blockAdsAndroid(await fetchReleases(releaseApi, "application/vnd.github+json"));
        if (!apks.length) throw new Error("No Android APKs found.");
        select.replaceChildren(...apks.map((asset, index) => new Option(index === 0 ? `${asset.tag} · Latest` : asset.tag, asset.url)));
        const show = () => {
            const asset = apks[select.selectedIndex];
            if (!asset) return;
            download.href = asset.url;
            label.textContent = `APK · ${asset.tag}`;
        };
        select.disabled = false;
        select.addEventListener("change", show);
        show();
    } catch {
        status.textContent = "Release history unavailable. The listed APK is still available.";
    }
}

if (typeof document !== "undefined") {
    const start = () => Promise.allSettled([...Object.keys(projects).map(syncDownloads), syncBlockAdsAndroid()]);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
}