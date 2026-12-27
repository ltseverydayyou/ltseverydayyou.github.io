# ServiceResolver.luau and UIprotector.luau

Executor-only Luau helpers.

- `ServiceResolver.luau`: gets Roblox services safely.
- `UIprotector.luau`: manages a native `BasePlayerGui` or a fallback `Folder`, repairs moved containers, and protects your UI.

Repeated loads return the same initialized helper in shared executor environments. UIprotector follows Nameless Admin's `_na_boot.hostEnv`, private `getgenv` wrapper environments, and executor environment inheritance to register the helper in the common host as well as private script environments. This includes Dex++ wrappers defined inside NA's environment. Discovery is bounded and only follows executor environments; it does not scan garbage collection or the registry. The host's cached helper takes priority over a private cache, so separate scripts reuse its manager. Loading the UI helper from another script also installs the aliases in that script's environment. `destroy()` clears its cache so the next load starts fresh.

## Load

```luau
local SR = loadstring(game:HttpGet("https://ltseverydayyou.github.io/ServiceResolver.luau"))()
local UIP = loadstring(game:HttpGet("https://ltseverydayyou.github.io/UIprotector.luau"))()
```

## Proper UI Usage

Create your UI first, then protect it:

```luau
local UIP = loadstring(game:HttpGet("https://ltseverydayyou.github.io/UIprotector.luau"))()

local gui = Instance.new("ScreenGui")
gui.Name = "MyUI"

local frame = Instance.new("Frame")
frame.Size = UDim2.fromOffset(300, 200)
frame.Position = UDim2.fromScale(0.5, 0.5)
frame.AnchorPoint = Vector2.new(0.5, 0.5)
frame.Parent = gui

UIP.protectUI(gui, {
	name = "MyUI",
	harden = true,
	deep = true,
	watch = true,
})
```

For a single UI object that is not a `ScreenGui`:

```luau
local button = Instance.new("TextButton")
button.Size = UDim2.fromOffset(160, 40)
button.Text = "Button"

UIP.protectUI(button, {
	lockName = true,
	name = "Button",
	harden = true,
})
```

## ServiceResolver Usage

```luau
local SR = loadstring(game:HttpGet("https://ltseverydayyou.github.io/ServiceResolver.luau"))()

local Players = SR.cs("Players", cloneref)
local RunService = SR.gs("RunService")
local CoreGui = SR.gs("CoreGui")
```

`SR.gs("ServiceName")` and `SR.cs("ServiceName")` use `cloneref` automatically when available. `SR.cs("ServiceName", refFn)` selects a custom reference function with its own cache. Acquisition evaluates `FindFirstChild`, `Instance.new`, then `GetService` directly inside that function. Nil results raise a catchable Lua error before the native reference function is invoked, so a missing service never reaches `cloneref(nil)`. An error, nil, or wrong instance class advances to the next stage. Constructors run once per acquisition attempt; unsupported service classes fall through to `GetService`. Missing services can be retried on later calls.

Use `SR.cm("ServiceName", "MethodName", ...)` for receiver compatibility. It tries the cloned receiver first and retries the actual method on a raw service if the call errors or returns only nil values. Successful zero-return calls and results containing false are preserved without retry. Arguments and return values retain their nil positions. This applies to all callable service methods, including methods outside `ig()`.

A direct call such as `SR.gs("Players"):GetPlayerByUserId(id)` uses the executor's normal cloned-reference behavior. Use `SR.cm("Players", "GetPlayerByUserId", id)` for automatic fallback. A method that legitimately returns explicit nil may run again during that fallback; use direct calls where that retry would be inappropriate.

```luau
local player = SR.cm("Players", "GetPlayerFromCharacter", character)
```

## ServiceResolver Methods

| Method | Use |
| --- | --- |
| `sv(value)` | Checks if `value` is an `Instance`. |
| `fs(name)` | Clones an existing service child, or returns nil without calling `cloneref` on nil. |
| `gfs(name)` | Safe `cloneref(game:GetService(name))` when available. |
| `ns(name)` | Safe `cloneref(Instance.new(name))` when available. |
| `gs(name)` | Cached getter using the default reference function and ordered fallbacks. |
| `cv(value)` | Runs `cloneref(value)` if possible. |
| `cs(name, refFn)` | Acquires directly inside `refFn`; defaults to `cloneref` when omitted. |
| `ig(method)` | Checks if a method name is an allowed child/descendant lookup. |
| `cm(name, method, ...)` | Calls a cloned service method, with raw-receiver fallback on error or nil. |

Allowed `ig()` method names:

```luau
local allowedLookupMethods = {
	"FindFirstChild",
	"WaitForChild",
	"FindFirstChildOfClass",
	"FindFirstChildWhichIsA",
	"FindFirstAncestor",
	"FindFirstAncestorOfClass",
	"FindFirstAncestorWhichIsA",
	"GetChildren",
	"GetDescendants",
	"QueryDescendants",
}
```

## UIprotector Usage

`UIprotector` installs its `gethui` alias overrides when loaded. A native `BasePlayerGui` is the primary root; a native `Folder` is also reused directly. Neither receives changes to its attributes, name, `Archivable`, or parent, and no extra manager is nested inside it. Luau does not construct the abstract `BasePlayerGui` class. For a `CoreGui` alias, a legacy `ScreenGui`, an unsupported root, or no native root, it creates a managed `Folder` under `CoreGui`, with `PlayerGui` as the service-availability fallback. A legacy `ScreenGui` has its existing content migrated into that Folder and a child `ScreenGui` where needed. Rendering uses child `ScreenGui` instances.

The helper reads and caches the original native root before changing any aliases or installing hooks. Later lookups use that snapshot, so executor getters that delegate to another alias cannot recursively call the new manager. The helper is registered before reading the native root so another load during that lookup reuses the same module. Root getters return nil until the native lookup finishes; reentrant container setup and recovery callbacks then receive the pending container.

The helper overrides the aliases in every registered environment. Native `hookfunction` forwarding and native `crypt` calls are disabled by default. Existing local copies of executor functions retain their original behavior. Repeated loads reuse the helper, current container, and configured options.

Optional native forwarding and encryption can be enabled separately after validating the executor's support, before creating the first managed container:

```luau
UIP.install({
	nativeHooks = true,
	nativeCrypt = true,
})
```

With `nativeHooks = true`, captured native getter references forward to the manager when hooking succeeds. Setting it back to false disables that forwarding while the global aliases remain managed. `nativeCrypt` affects markers created after enabling it; existing markers retain their original encoding. `status().nativeHooksEnabled` and `status().nativeCryptEnabled` report the configured options.

Upgrades use `peekRoot()` when available and never initialize roots through the old v5 getters. Safe versions transfer their cached native root and reuse an existing owned fallback Folder when it still has the expected parent. When an owned wrapper is replaced by a native root, its children are migrated and the empty wrapper is removed. Wrappers containing children that could not be moved are retained. This avoids creating a second manager on version changes. Native roots and unrelated folders are preserved; copied markers never establish ownership. UI under older v5 versions without a passive root getter remains in place until its script reattaches it.

Moving the manager or its native Folder host schedules recovery. The next getter also checks immediately. Recovery creates a fresh `Folder`, moves surviving children, retargets their parent locks, and releases the old manager's connections and owned markers. A moved native `BasePlayerGui` also falls back to a `Folder`, because Luau cannot construct a replacement native root. Destruction callbacks only invalidate tracking and queue recovery; they do not create or reparent containers during destruction. Getters return nil while the root is being destroyed. After destruction, the manager and managed `ScreenGui` can be recreated, but already destroyed UI cannot be resurrected. Reacquire `gethui()` when creating more UI after recovery; previously cached container instances become ordinary instances. The watchdog also repairs alias assignments and locked properties while installed.

Container identity is held in private per-session records. Copied attributes never authorize another instance, and foreign containers are neither adopted nor deleted. Owned containers use attribute names that vary by session and opaque random markers by default. When `nativeCrypt` is explicitly enabled, new markers use native AES encryption only after a successful encrypt/decrypt check; otherwise they remain opaque. `UIP.status().metadataMode` reports `encrypted`, `opaque`, or `mixed`. The optional encryption key stays in the helper's closure. Executor-owned `BasePlayerGui` and `Folder` roots receive no markers and are preserved by `destroy()`; only the helper's own UI is destroyed.

Attributes remain enumerable through Roblox APIs, and equally privileged executor code can still inspect the client. Native visibility protection depends on the executor. These checks prevent accidental adoption and repair tampering; they do not provide universal invisibility.

These names point to `UIP.huiGrabber()` after install:

```luau
local hiddenUiAliases = {
	"gethui",
	"gethiddenui",
	"gethiddengui",
	"get_hidden_ui",
	"get_hidden_gui",
}
```

Get the protected parent:

```luau
local parent = UIP.parent()
```

Get a protected `ScreenGui`:

```luau
local screen = UIP.getScreenGui("MyScreen")
```

Protect an existing `ScreenGui`:

```luau
UIP.protectUI(gui, {
	name = "MyUI",
	keepName = false,
	harden = true,
	deep = true,
	watch = true,
	rename = false,
})
```

Protect an object inside the protected screen:

```luau
UIP.protectUI(frame, {
	lockName = true,
	name = "MainFrame",
	harden = true,
})
```

## `protectUI` Options

| Option | For | Use |
| --- | --- | --- |
| `parent = Instance` | `ScreenGui` | Parent to this instance. |
| `parentResolver = function()` | `ScreenGui` | Function that returns the parent. |
| `name = "Name"` | Any | Name to lock/use. |
| `keepName = true` | `ScreenGui` | Keep current name instead of renaming. |
| `lockName = true` | Non-`ScreenGui` | Lock the object's name. |
| `harden = true` | Any | Set `Archivable = false` and apply hardening. |
| `deep = true` | Any | Harden current descendants. |
| `watch = true` | Any | Harden new descendants. |
| `rename = true` | Any | Randomize hardened object names. |

## UIprotector Methods

| Method | Use |
| --- | --- |
| `has(name)` | Checks if a global/executor function exists. |
| `getFunction(name)` | Returns a global/executor function or `nil`. |
| `setSessionNameProvider(fn)` | Sets custom random-name provider. |
| `getSessionInstanceName(key)` | Gets stable session name for a key. |
| `randomString(key)` | Returns a random protected name. |
| `nativeProtect(obj)` | Runs native `protect_gui/protect_ui` functions if available. |
| `setTableReadonly(tbl, value)` | Calls `setreadonly(tbl, value)` if available. |
| `rawHuiGrabber()` | Gets the original hidden UI before override. |
| `getRawHuiKind()` | Returns `alias`, `screen`, `folder`, `root`, `other`, or `nil`. |
| `getBaseParent()` | Gets `CoreGui`, or `PlayerGui` when CoreGui is unavailable. |
| `lockInstance(obj, props)` | Locks listed properties and restores them if changed. |
| `harden(obj, opts)` | Sets `Archivable = false`, optional rename/deep/watch. |
| `getCustomHui(parent)` | Reuses the current/native manager, or creates its fallback `Folder` when no native root is available. |
| `huiGrabber()` | Main protected UI parent getter. |
| `getScreenGui(name)` | Gets/creates protected `ScreenGui`. |
| `resolveParent(opts)` | Resolves parent from options or hidden UI. |
| `parent()` | Alias for `huiGrabber()`. |
| `peekRoot()` | Returns the current root or nil without creating one or calling native getters. |
| `protectUI(gui, opts)` | Main method for protecting UI. |
| `protectName(obj, prop)` | Randomizes `prop` or `Name`. |
| `installGetHuiOverride(opts)` | Installs aliases; optional `nativeHooks` and `nativeCrypt` flags default to false. |
| `install(opts)` | Alias for `installGetHuiOverride(opts)`; omitted options retain current settings. |
| `restore()` | Disables hook forwarding and restores aliases still owned by this helper. |
| `cleanup(obj)` | Stops tracking one object. |
| `cleanup()` | Stops all tracking and watchdog connections; install/getters can reattach manager checks. |
| `destroy()` | Cleans up, restores functions, destroys created containers. |
| `support()` | Returns available executor helper functions. |
| `status()` | Returns protector state, metadata mode, native hook options/count, and recovery count. |
| `isAlive()` | Checks whether the helper has been destroyed. |
| `bindEnvironment(env)` | Registers another script environment; repeated loads do this automatically. |

## Common Calls

```luau
local status = UIP.status()
print(status.parentPath, status.screenPath, status.tracked)
print(status.metadataMode, status.nativeHooks, status.recoveries)

local support = UIP.support()
print(support.gethui, support.cloneref, support.protect_gui)

UIP.cleanup(gui)
UIP.restore()
UIP.destroy()
```

## Public Fields

```luau
local publicFields = {
	ready = UIP.ready,
	build = UIP.build,
	patch = UIP.patch,
	getHuiOverrideInstalled = UIP.getHuiOverrideInstalled,
}
```

## Autoexec

Copy this into your executor's autoexec folder. Comment out either filename under `files`. For `game_checker.luau` alone, comment out the `stuffs` line.

`queueTP` defaults to `false`. Set it to `true` to carry the selected files into the next place. Rerun the loader before teleporting to apply a new selection or turn queuing off. Each selected file starts once per place. Downloads try GitHub Pages first, then raw GitHub content.

If the old loader already queued both files, `clearteleportqueue()` clears those entries on supported executors. It clears the entire pending teleport queue. [Executor API reference](https://getlynx.gg/docs/api/misc#clearteleportqueue)

```luau
local files = {
    stuffs = "stuffs.luau",
    checker = "game_checker.luau",
}
local queueTP = false

local boot = [==[
return function(files, queueTP, boot)
    local state = shared.__lt_site_loader
    if type(state) == "table" and state.conn then
        state.conn:Disconnect()
        state.conn = nil
    end
    if type(state) ~= "table" or state.game ~= game then
        state = {game = game, started = {}}
        shared.__lt_site_loader = state
    end

    local want = {}
    for _, name in files do
        want[name] = true
    end
    state.want = want
    if not next(want) then
        return
    end

    local urls = {
        "https://ltseverydayyou.github.io/",
        "https://raw.githubusercontent.com/ltseverydayyou/ltseverydayyou.github.io/main/",
    }
    local req = request or http_request or (type(syn) == "table" and syn.request)

    local function valid(src)
        return type(src) == "string" and src:find("%S") and not src:match("^%s*<")
    end

    local function fetch(url)
        local ok, src = pcall(function()
            return game:HttpGet(url, true)
        end)
        if ok and valid(src) then
            return src
        end

        local err = ok and "empty or invalid response" or tostring(src)
        if type(req) == "function" then
            local good, res = pcall(req, {Url = url, Method = "GET"})
            if good and type(res) == "table" then
                local code = tonumber(res.StatusCode or res.Status)
                local body = res.Body or res.body
                if (not code or (code >= 200 and code < 300)) and valid(body) then
                    return body
                end
                err = "HTTP " .. tostring(code or "?") .. " or invalid response"
            elseif not good then
                err = tostring(res)
            end
        end
        return nil, err
    end

    local function run(name)
        local last
        for attempt = 1, 3 do
            for _, base in urls do
                if not state.want[name] then
                    return false
                end
                local url = base .. name
                local src, err = fetch(url)
                if src and state.want[name] then
                    local fn, why = loadstring(src, "@" .. name)
                    if fn then
                        local ok, issue = pcall(fn)
                        if not ok then
                            warn("[Loader] " .. name .. " runtime error:", issue)
                        end
                        return true
                    end
                    err = "compile error: " .. tostring(why)
                end
                last = url .. " | " .. tostring(err):sub(1, 180)
            end
            if attempt < 3 then
                task.wait(1.5 * attempt)
            end
        end
        if state.want[name] then
            warn("[Loader] " .. name .. " could not load:", last)
        end
        return false
    end

    for _, name in files do
        if not state.started[name] then
            state.started[name] = true
            task.spawn(function()
                if not run(name) then
                    state.started[name] = nil
                end
            end)
        end
    end

    if not queueTP then
        return
    end
    local queue = queue_on_teleport or queueonteleport or (type(syn) == "table" and syn.queue_on_teleport)
    if type(queue) ~= "function" then
        warn("[Loader] Queue on teleport is unavailable")
        return
    end

    local names = {}
    for _, name in files do
        names[#names + 1] = string.format("%q", name)
    end
    local src = ("local boot = %q\nassert(loadstring(boot))()({%s}, true, boot)"):format(boot, table.concat(names, ", "))
    local players = cloneref and cloneref(game:GetService("Players")) or game:GetService("Players")

    local function arm()
        local plr = players.LocalPlayer
        if not plr or state.want ~= want then
            return
        end
        if state.conn then
            state.conn:Disconnect()
        end
        state.conn = plr.OnTeleport:Connect(function(phase)
            if phase ~= Enum.TeleportState.InProgress or state.queued or state.want ~= want then
                return
            end
            local ok, err = pcall(queue, src)
            if ok then
                state.queued = true
            else
                warn("[Loader] Teleport queue failed:", err)
            end
        end)
    end

    if players.LocalPlayer then
        arm()
    else
        state.conn = players:GetPropertyChangedSignal("LocalPlayer"):Connect(arm)
    end
end
]==]

if type(loadstring) ~= "function" then
    warn("[Loader] loadstring is not available")
    return
end

local fn, err = loadstring(boot)
if fn then
    fn()({files.stuffs, files.checker}, queueTP, boot)
else
    warn("[Loader] Bootstrap compile error:", err)
end
```

## App download directory

The [Refresh app download links](.github/workflows/refresh-app-downloads.yml) GitHub Actions workflow runs every 30 minutes and can also be started manually. It uses the repository's temporary `GITHUB_TOKEN` to find compatible stable release assets, keeps the previous links when a lookup fails, and updates both `main` and the existing `gh-pages` branch. It requests a Pages build explicitly after automated pushes.

The website serves static, verified release URLs (including the BlockAds Android version picker). Visitors no longer consume GitHub REST API requests just by opening the page. App download patterns are in `scripts/release-downloads.mjs`. Add a new app there and add its `data-<kind>-platform` link in `index.html`.
