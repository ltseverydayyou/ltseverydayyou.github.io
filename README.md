# ServiceResolver.luau and UIprotector.luau

Executor-only Luau helpers.

- `ServiceResolver.luau`: gets Roblox services safely.
- `UIprotector.luau`: manages a native `BasePlayerGui` or a fallback `Folder`, repairs moved containers, and protects your UI.

Repeated loads return the same initialized helper in shared executor environments. Loading the UI helper from another script also installs the aliases in that script's environment. `destroy()` clears its cache so the next load starts fresh.

## Load

```luau
local SR = loadstring(game:HttpGet("https://gitlab.com/ltseverydayyou/ltseverydayyou.gitlab.io/-/raw/main/ServiceResolver.luau"))()
local UIP = loadstring(game:HttpGet("https://gitlab.com/ltseverydayyou/ltseverydayyou.gitlab.io/-/raw/main/UIprotector.luau"))()
```

## Proper UI Usage

Create your UI first, then protect it:

```luau
local UIP = loadstring(game:HttpGet("https://gitlab.com/ltseverydayyou/ltseverydayyou.gitlab.io/-/raw/main/UIprotector.luau"))()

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

The recent resolver rework has been rolled back while a native executor crash is isolated. The service acquisition and method-call behavior below matches the implementation before that rework. Shared caches from the reverted builds are replaced when this helper is loaded.

`gs` returns raw services. `cs(name, cloneref)` selects cloning and retains the previous raw fallback if the reference function fails. Acquisition uses `FindService`, then `Instance.new`, then `GetService`. `cm` makes one method call; automatic raw-receiver retries from the rework are withdrawn.


```luau
local SR = loadstring(game:HttpGet("https://gitlab.com/ltseverydayyou/ltseverydayyou.gitlab.io/-/raw/main/ServiceResolver.luau"))()

local Players = SR.cs("Players", cloneref)
local RunService = SR.gs("RunService")
local CoreGui = SR.cs("CoreGui", cloneref)
```

Use `SR.gs("ServiceName")` for normal service grabbing.

Use `SR.cs("ServiceName", cloneref)` when you want a cloned/ref-safe service.

Use `SR.cm("ServiceName", "MethodName", ...)` to call a method on a resolved service.

```luau
local player = SR.cm("Players", "GetPlayerFromCharacter", character)
```

## ServiceResolver Methods

| Method | Use |
| --- | --- |
| `sv(value)` | Checks if `value` is an `Instance`. |
| `fs(name)` | Safe `game:FindService(name)`. |
| `gfs(name)` | Safe `game:GetService(name)`. |
| `ns(name)` | Safe `Instance.new(name)`. |
| `gs(name)` | Main service getter. Returns service/fallback or `nil`. |
| `cv(value)` | Runs `cloneref(value)` if possible. |
| `cs(name, refFn)` | Gets service and passes it through `refFn`. |
| `ig(method)` | Checks if a method name is an allowed child/descendant lookup. |
| `cm(name, method, ...)` | Gets a service and calls `service[method](service, ...)`. |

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

`UIprotector` installs its `gethui` override when loaded. It retains a native `BasePlayerGui` returned by the executor. Luau does not construct that abstract class. When the executor returns a `Folder`, the helper places its managed `Folder` inside that native hierarchy. For a `CoreGui` alias, a legacy `ScreenGui`, an unsupported root, or no native root, it creates a managed `Folder` under `CoreGui`, with `PlayerGui` as the service-availability fallback. Rendering uses child `ScreenGui` instances.

The helper reads and caches the original native root before changing any aliases or installing hooks. Later lookups use that snapshot, so executor getters that delegate to another alias cannot recursively call the new manager. Reentrant initialization and recovery callbacks receive the pending container.

The helper overrides the aliases in every registered environment. Where `hookfunction` works, existing references to the captured native functions also forward to the manager. Without that capability, existing local copies of executor functions retain their original behavior. Repeated loads reuse the hook transport and current container.

Moving the manager or its native Folder host schedules recovery. The next getter also checks immediately. Recovery creates a fresh `Folder`, moves existing children, retargets their parent locks, and releases the old manager's connections and markers. A moved native `BasePlayerGui` also falls back to a `Folder`, because Luau cannot construct a replacement native root. Reacquire `gethui()` when creating more UI after recovery; previously cached container instances become ordinary instances. The watchdog also repairs alias assignments and locked properties while installed. Already destroyed UI cannot be resurrected.

Container identity is held in private per-session records. Copied attributes never authorize another instance, and foreign containers are neither adopted nor deleted. Attribute names vary by session; values use checked native `crypt` AES encryption when available, otherwise opaque random markers. `UIP.status().metadataMode` reports `encrypted`, `opaque`, or `mixed`. The encryption key stays in the helper's closure.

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
| `getCustomHui(parent)` | Returns the current manager or creates its fallback `Folder`. |
| `huiGrabber()` | Main protected UI parent getter. |
| `getScreenGui(name)` | Gets/creates protected `ScreenGui`. |
| `resolveParent(opts)` | Resolves parent from options or hidden UI. |
| `parent()` | Alias for `huiGrabber()`. |
| `protectUI(gui, opts)` | Main method for protecting UI. |
| `protectName(obj, prop)` | Randomizes `prop` or `Name`. |
| `installGetHuiOverride()` | Installs `gethui`/hidden UI overrides. |
| `install()` | Alias for `installGetHuiOverride()`. |
| `restore()` | Disables hook forwarding and restores aliases still owned by this helper. |
| `cleanup(obj)` | Stops tracking one object. |
| `cleanup()` | Stops all tracking and watchdog connections; install/getters can reattach manager checks. |
| `destroy()` | Cleans up, restores functions, destroys created containers. |
| `support()` | Returns available executor helper functions. |
| `status()` | Returns protector state, metadata mode, native hook count, and recovery count. |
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

Put this in autoexec if you want `stuffs.luau` and `game_checker.luau` to load automatically:

```luau
-- ltseverydayyou's autoexec shit lol
local queueOnTeleport = true

local urls = {
	"https://gitlab.com/ltseverydayyou/ltseverydayyou.gitlab.io/-/raw/main/stuffs.luau",
	"https://gitlab.com/ltseverydayyou/ltseverydayyou.gitlab.io/-/raw/main/game_checker.luau",
}

local loaded: { [string]: boolean } = {}

local function run(url: string)
	if loaded[url] then
		return
	end

	loaded[url] = true

	task.spawn(function()
		local okSrc, src = pcall(game.HttpGet, game, url)

		if not okSrc or type(src) ~= "string" or #src == 0 then
			warn("[Loader] failed:", url)
			loaded[url] = nil
			return
		end

		local fn, err = loadstring(src)

		if type(fn) ~= "function" then
			warn("[Loader] compile error:", url, err)
			loaded[url] = nil
			return
		end

		local ok, res = xpcall(fn, function(e)
			return debug.traceback(tostring(e), 2)
		end)

		if not ok then
			warn("[Loader] runtime error:", url, res)
			loaded[url] = nil
		end
	end)
end

if not game:IsLoaded() then
	game.Loaded:Wait()
end

for _, url in urls do
	run(url)
end

if queueOnTeleport then
	local queue =
		queue_on_teleport
		or queueonteleport
		or (syn and syn.queue_on_teleport)

	if type(queue) == "function" then
		local queuedUrls = {}

		for i, url in urls do
			queuedUrls[i] = string.format("%q", url)
		end

		queue(([[
local urls = {
	%s
}

if not game:IsLoaded() then
	game.Loaded:Wait()
end

for _, url in urls do
	task.spawn(function()
		local okSrc, src = pcall(game.HttpGet, game, url)

		if not okSrc or type(src) ~= "string" or #src == 0 then
			return
		end

		local fn = loadstring(src)

		if type(fn) == "function" then
			pcall(fn)
		end
	end)
end
]]):format("\t" .. table.concat(queuedUrls, ",\n\t")))
	end
end
```

