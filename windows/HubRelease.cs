using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace LtseverydayyouHub;

internal sealed record HubRelease(Version Version, string Tag, string Download, string Digest)
{
    internal const string FileName = "ltseverydayyou-Hub-Windows.exe";
    internal const string Project = "https://github.com/ltseverydayyou/ltseverydayyou.github.io";
    internal string Page => Project + "/releases/tag/" + Tag;

    internal static HubRelease? FindLatest(JsonElement releases, Version current)
    {
        if (releases.ValueKind != JsonValueKind.Array) return null;
        var installed = new Version(current.Major, current.Minor, Math.Max(current.Build, 0));
        HubRelease? best = null;
        foreach (var release in releases.EnumerateArray())
        {
            if (release.TryGetProperty("draft", out var draft) && draft.ValueKind == JsonValueKind.True) continue;
            if (release.TryGetProperty("prerelease", out var preview) && preview.ValueKind == JsonValueKind.True) continue;
            if (!release.TryGetProperty("tag_name", out var tagValue)) continue;
            var tag = tagValue.GetString() ?? "";
            if (!Regex.IsMatch(tag, @"^dungeon-windows-v\d+\.\d+\.\d+$")) continue;
            if (!Version.TryParse(tag[17..], out var version) || version < installed || best is not null && version <= best.Version) continue;
            if (!release.TryGetProperty("assets", out var links) || links.ValueKind != JsonValueKind.Array) continue;
            var expected = Project + "/releases/download/" + tag + "/" + FileName;
            foreach (var link in links.EnumerateArray())
            {
                if (!link.TryGetProperty("name", out var name) || name.GetString() != FileName) continue;
                if (!link.TryGetProperty("browser_download_url", out var url) || url.GetString() != expected) continue;
                if (!link.TryGetProperty("state", out var state) || state.GetString() != "uploaded") continue;
                best = new HubRelease(version, tag, expected, ReadDigest(link));
                break;
            }
        }
        return best;
    }

    internal static string ReadDigest(JsonElement metadata)
    {
        if (!metadata.TryGetProperty("name", out var name) || name.GetString() != FileName
            || !metadata.TryGetProperty("size", out var size) || !size.TryGetInt64(out var length) || length <= 0 || length > 200L * 1024L * 1024L
            || !metadata.TryGetProperty("digest", out var value)) throw new InvalidDataException("The GitHub release metadata is invalid.");
        var digest = value.GetString() ?? "";
        if (!Regex.IsMatch(digest, "^sha256:[0-9a-f]{64}$", RegexOptions.IgnoreCase)) throw new InvalidDataException("The GitHub release has no usable SHA-256 checksum.");
        return digest.ToLowerInvariant();
    }
}
