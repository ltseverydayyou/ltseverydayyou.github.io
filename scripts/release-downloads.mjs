const GITLAB = "https://gitlab.com";
const OWNER = "ltseverydayyou";
const GITHUB = "https://github.com/pass-with-high-score/blockads-android";
const VERSION = /^v(\d+\.\d+\.\d+)$/i;
const OPTIMIZER_PACKAGE = /^https:\/\/gitlab\.com\/api\/v4\/projects\/88913030\/packages\/generic\/(vyperia-optimizer(?:-android|-windows)?)\/(\d+\.\d+\.\d+)(?:-r\d+(?:-[a-z0-9]+)?)?\/(Vyperia-Optimizer\.(?:exe|apk))$/i;
const formats = { android: "APK", portable: "ZIP", windows: "EXE" };

const projects = {
    mcp: {
        id: 87649006, slug: "roblox-mcp-bridge",
        files: {
            windows: /^RobloxMcpManager-v\d+\.\d+\.\d+\.exe$/,
            android: /^RobloxMcpManager-Android-v\d+\.\d+\.\d+\.apk$/,
        },
    },
    hub: {
        id: 87649078, slug: "ltseverydayyou.gitlab.io",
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
        version(asset, file, platform) {
            return /\/releases\/android-v(\d+\.\d+\.\d+)\/downloads\//i.exec(asset.direct_asset_url || "")?.[1] || "";
        },
    },
    rpc: {
        id: 89062021, slug: "vyperia-rpc",
        files: { android: /^Vyperia-RPC-v\d+\.\d+\.\d+\.apk$/ },
    },
    optimizer: {
        id: 88913030, slug: "vyperia-optimizer",
        files: { windows: /^Vyperia-Optimizer\.exe$/, android: /^Vyperia-Optimizer\.apk$/ },
        version(asset, file, platform) {
            const match = OPTIMIZER_PACKAGE.exec(asset.url || "");
            if (!match || match[3] !== file) return "";
            const covered = platform === "windows" ? ["vyperia-optimizer-windows", "vyperia-optimizer"] : ["vyperia-optimizer-android"];
            return covered.includes(match[1].toLowerCase()) ? match[2] : "";
        },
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

function fileName(link, page) {
    const prefix = page + "/downloads/";
    const url = link.direct_asset_url;
    if (typeof url !== "string" || !url.startsWith(prefix)) return "";
    const name = url.slice(prefix.length);
    return /^[\w.-]+$/.test(name) ? name : "";
}

export function selectReleaseAssets(releases, kind) {
    const config = projects[kind];
    const found = {};
    if (!config || !Array.isArray(releases)) return found;
    for (const release of releases) {
        if (release.upcoming_release) continue;
        const tag = release.tag_name || "";
        const tagVersion = (config.tags || VERSION).exec(tag)?.[1];
        if (!tagVersion || !Array.isArray(release.assets?.links)) continue;
        const page = `${GITLAB}/${OWNER}/${config.slug}/-/releases/${tag}`;
        for (const asset of release.assets.links) {
            const name = fileName(asset, page);
            for (const [platform, pattern] of Object.entries(config.files)) {
                if (!pattern.test(name)) continue;
                const version = config.version?.(asset, name, platform)
                    ?? (/v(\d+\.\d+\.\d+)/i.exec(name)?.[1] || tagVersion);
                if (!version || found[platform] && compare(version, found[platform].version) <= 0) continue;
                found[platform] = { name, url: asset.direct_asset_url, version, tag, page };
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

async function fetchReleases(url, accept = "application/json") {
    const response = await fetch(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Release lookup returned HTTP ${response.status}.`);
    return response.json();
}

async function syncDownloads(kind) {
    const links = document.querySelectorAll(`[data-${kind}-platform]`);
    if (!links.length) return;
    const selected = selectReleaseAssets(await fetchReleases(`${GITLAB}/api/v4/projects/${projects[kind].id}/releases?per_page=100`), kind);
    links.forEach(link => {
        const platform = link.getAttribute(`data-${kind}-platform`);
        const asset = selected[platform];
        if (!asset) return;
        link.href = asset.url;
        const label = link.querySelector(`[data-${kind}-asset-version]`);
        if (label) label.textContent = `${formats[platform]} · v${asset.version}`;
    });
    const release = selected.windows || selected.android;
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
