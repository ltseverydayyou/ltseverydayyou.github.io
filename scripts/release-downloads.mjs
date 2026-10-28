const projects = {
    mcp: {
        id: 87649006,
        project: "https://gitlab.com/ltseverydayyou/roblox-mcp-bridge",
        tags: /^v(\d+\.\d+\.\d+)$/,
        files: {
            windows: /^RobloxMcpManager-v\d+\.\d+\.\d+\.exe$/,
            android: /^RobloxMcpManager-Android-v\d+(?:\.\d+)+\.apk$/,
        },
    },
    hub: {
        id: 87649078,
        project: "https://gitlab.com/ltseverydayyou/ltseverydayyou.gitlab.io",
        tags: /^(?:dungeon-windows-v|dungeon-)(\d+\.\d+(?:\.\d+)?)$/,
        files: { windows: /^ltseverydayyou-Hub-Windows\.exe$/, android: /^ltseverydayyou-Hub\.apk$/ },
    },
    phone: {
        id: 87851186,
        project: "https://gitlab.com/ltseverydayyou/phone-cloner",
        tags: /^v(\d+\.\d+\.\d+)$/i,
        files: { android: /^VyperiaPhoneCloner-v\d+\.\d+\.\d+\.apk$/ },
    },
    app: {
        id: 88041049,
        project: "https://gitlab.com/ltseverydayyou/app-cloner",
        tags: /^v(\d+\.\d+\.\d+)$/i,
        files: { android: /^VyperiaAppCloner-v\d+\.\d+\.\d+\.apk$/ },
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
        if (release.upcoming_release) continue;
        const version = config.tags.exec(release.tag_name || "")?.[1];
        if (!version || !Array.isArray(release.assets?.links)) continue;
        for (const [platform, pattern] of Object.entries(config.files)) {
            if (found[platform] && compare(version, found[platform].version) <= 0) continue;
            const asset = release.assets.links.find(value => pattern.test(value.name || "")
                && value.direct_asset_url === `${config.project}/-/releases/${release.tag_name}/downloads/${value.name}`);
            if (!asset) continue;
            found[platform] = {
                name: asset.name, url: asset.direct_asset_url, version, tag: release.tag_name,
                page: `${config.project}/-/releases/${release.tag_name}`,
            };
        }
    }
    return found;
}

async function syncDownloads(kind) {
    const config = projects[kind];
    const response = await fetch(`https://gitlab.com/api/v4/projects/${config.id}/releases?per_page=100`, {
        headers: { Accept: "application/json" }, signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return;
    const selected = selectReleaseAssets(await response.json(), kind);
    document.querySelectorAll(`[data-${kind}-platform]`).forEach(link => {
        const platform = link.getAttribute(`data-${kind}-platform`);
        const asset = selected[platform];
        if (!asset) return;
        link.href = asset.url;
        const label = link.querySelector(`[data-${kind}-asset-version]`);
        if (label) {
            const matches = asset.name.match(/v\d+(?:\.\d+)+/g);
            const version = matches?.at(-1) || `v${asset.version}`;
            const prefix = /^(download|view)/i.test(label.textContent.trim()) ? "Download " : "";
            label.textContent = `${prefix}${platform === "android" ? ".apk" : ".exe"} · ${version}`;
        }
    });
    const release = selected.windows || selected.android;
    if (!release) return;
    document.querySelectorAll(`[data-${kind}-release-version]`).forEach(label => { label.textContent = release.tag; });
    document.querySelectorAll(`[data-${kind}-release-link]`).forEach(link => { link.href = release.page; });
}

if (typeof document !== "undefined") {
    const start = () => Promise.allSettled(Object.keys(projects).map(syncDownloads));
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
}
