using System.Text.Json;
using LtseverydayyouHub;

var checks = 0;
void Check(bool value) { checks++; if (!value) throw new Exception("Windows release check failed: " + checks); }
object Release(string version, bool upcoming = false, string? url = null) => new {
    tag_name = "dungeon-windows-v" + version,
    upcoming_release = upcoming,
    assets = new { links = new[] { new { name = HubRelease.FileName,
        direct_asset_url = url ?? HubRelease.Project + "/-/releases/dungeon-windows-v" + version + "/downloads/" + HubRelease.FileName } } }
};
HubRelease? Find(params object[] values) {
    using var doc = JsonDocument.Parse(JsonSerializer.Serialize(values));
    return HubRelease.FindLatest(doc.RootElement, new Version(1, 1, 2, 0));
}
Check(Find(Release("1.2.0"), Release("1.10.0"), Release("1.3.0"))?.Version.ToString() == "1.10.0");
Check(Find(Release("1.1.2"))?.Version.ToString() == "1.1.2");
Check(Find(Release("1.1.1")) is null);
Check(Find(Release("1.9.0", upcoming: true)) is null);
Check(Find(Release("1.9.0-beta")) is null);
Check(Find(Release("1.9.0", url: "https://evil.invalid/app.exe")) is null);
Check(Find(Release("1.9.0", url: HubRelease.Project + "-evil/-/releases/dungeon-windows-v1.9.0/downloads/" + HubRelease.FileName)) is null);
Check(Find(new { tag_name = "runtime-latest", assets = new { links = Array.Empty<object>() } }) is null);
var hash = "sha256:" + new string('a', 64);
string Digest(object value) {
    using var doc = JsonDocument.Parse(JsonSerializer.Serialize(value));
    return HubRelease.ReadDigest(doc.RootElement);
}
Check(Digest(new { schema = 1, name = HubRelease.FileName, size = 1000, digest = hash }) == hash);
foreach (var invalid in new object[] {
    new { schema = 1, name = "other.exe", size = 1000, digest = hash },
    new { schema = 1, name = HubRelease.FileName, size = 0, digest = hash },
    new { schema = 1, name = HubRelease.FileName, size = 1000, digest = "sha256:bad" },
    new { schema = 2, name = HubRelease.FileName, size = 1000, digest = hash }
}) {
    var rejected = false;
    try { Digest(invalid); } catch (InvalidDataException) { rejected = true; }
    Check(rejected);
}
Console.WriteLine($"Windows release checks passed: {checks}");
