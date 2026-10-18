--!nonstrict

local build = "shared_hui_singleton_v5"
local patch = "executor_host_singleton_v7"

type AnyTable = { [any]: any }
type PropertyMap = { [string]: any }


local okEnv, globalEnv = pcall(function()
	if type(getgenv) == "function" then
		return getgenv()
	end
end)

if not okEnv or type(globalEnv) ~= "table" then
	globalEnv = type(_G) == "table" and _G or {}
end

local sharedEnv
pcall(function()
	sharedEnv = shared
end)

if type(sharedEnv) ~= "table" then
	pcall(function()
		sharedEnv = rawget(_G, "shared")
	end)
end

local cacheKey = "__lt_ui_protector"
local cacheHosts: { AnyTable } = {}
local hostEnv

local function addCacheHost(t)
	if type(t) ~= "table" then
		return
	end

	for i = 1, #cacheHosts do
		if cacheHosts[i] == t then
			return
		end
	end

	cacheHosts[#cacheHosts + 1] = t
end

addCacheHost(sharedEnv)
addCacheHost(globalEnv)

local moduleEnv
pcall(function()
	moduleEnv = getfenv()
	addCacheHost(moduleEnv)
end)

pcall(function()
	addCacheHost(_G)

	local gShared = rawget(_G, "shared")
	addCacheHost(gShared)
end)

local function addHost(env, primary)
	if type(env) ~= "table" then return end
	if primary or not hostEnv then hostEnv = env end
	addCacheHost(env)
	pcall(function()
		addCacheHost(env.shared)
		addCacheHost(env._G)
	end)
end

local hostIndex = 1
while hostIndex <= #cacheHosts and hostIndex <= 24 do
	local env = cacheHosts[hostIndex]
	pcall(function()
		local boot = env._na_boot
		if type(boot) == "table" then addHost(boot.hostEnv, true) end
		local getter = env.getgenv
		local owner = type(getter) == "function" and getfenv(getter)
		if type(owner) == "table" and owner ~= env and (type(rawget(owner, "getgenv")) == "function"
			or type(rawget(owner, "gethui")) == "function" or type(rawget(owner, cacheKey)) == "table") then
			addHost(owner)
		end
		local meta = getmetatable(env)
		local parent = type(meta) == "table" and rawget(meta, "__index")
		if type(parent) == "table" and (type(rawget(parent, "getgenv")) == "function"
			or type(rawget(parent, "gethui")) == "function" or type(rawget(parent, cacheKey)) == "table") then
			addHost(parent)
		end
	end)
	hostIndex += 1
end

local cacheHost = hostEnv or cacheHosts[1] or globalEnv

local function cachedAt(env)
	if type(env) ~= "table" then return nil end
	local ret = rawget(env, cacheKey)
	if type(ret) == "table" and rawget(ret, "ready") == true
		and (type(ret.isAlive) ~= "function" or ret.isAlive()) then return ret end
	return nil
end

local function getCachedProtector()
	local common = cachedAt(hostEnv)
	if common then return common end
	for i = 1, #cacheHosts do
		local ret = cachedAt(cacheHosts[i])
		if ret then return ret end
	end

	return nil
end

local cached = getCachedProtector()

if type(cached) == "table" and rawget(cached, "build") == build and rawget(cached, "patch") == patch then
	for i = 1, #cacheHosts do
		if type(cached.bindEnvironment) == "function" then pcall(cached.bindEnvironment, cacheHosts[i]) end
		pcall(rawset, cacheHosts[i], cacheKey, cached)
	end
	if type(cached.installGetHuiOverride) == "function" then
		pcall(cached.installGetHuiOverride)
	end
	return cached
end

local legacyRoot
local legacyRaw
if type(cached) == "table" then
	pcall(function()
		if type(cached.restore) == "function" then cached.restore() end
	end)
	if type(cached.peekRoot) == "function" then
		pcall(function() legacyRoot = cached.peekRoot() end)
		pcall(function() legacyRaw = cached.rawHuiGrabber() end)
	elseif rawget(cached, "build") ~= "shared_hui_singleton_v5" then
		pcall(function() legacyRoot = cached.huiGrabber() end)
		pcall(function() legacyRaw = cached.rawHuiGrabber() end)
	end
	pcall(function()
		if type(cached.cleanup) == "function" then cached.cleanup() end
	end)
end

local protector: AnyTable = {}

local state: AnyTable = {
	customHui = nil,
	rootParent = nil,
	rootOwned = false,
	rootHost = nil,
	rootHostParent = nil,
	rootChain = {},
	rootWatch = nil,
	legacyRoot = legacyRoot,
	closed = false,
	loading = true,
	repairing = false,
	repairPending = false,
	recoveries = 0,
	retired = setmetatable({}, { __mode = "k" }),
	records = setmetatable({}, { __mode = "k" }),
	services = {},
	aliasOriginals = {},
	hookAttempted = {},
	huiTargets = {},
	metadataMode = "opaque",
	metadataModes = {},
	screenGui = nil,
	rawHui = nil,
	rawChecked = false,
	huiBusy = false,
	useHooks = false,
	useCrypt = false,
	dying = setmetatable({}, { __mode = "k" }),
	nextRoot = nil,
	heartbeat = nil,
	installed = false,
	last = 0,
	lastFull = 0,
	rate = 0.8,
	fullRate = 3,
	connections = setmetatable({}, { __mode = "k" }),
	tracked = setmetatable({}, { __mode = "k" }),
	locked = setmetatable({}, { __mode = "k" }),
	descWatching = setmetatable({}, { __mode = "k" }),
	applying = setmetatable({}, { __mode = "k" }),
	pending = setmetatable({}, { __mode = "k" }),
	funcCache = {},
	localFuncs = {},
	nativeHuiFns = {},
	sessionNameProvider = nil,
	sessionNameMap = {},
	sessionNameCounter = 0,
	descQueue = {},
	descHead = 1,
	descTail = 0,
	descQueued = setmetatable({}, { __mode = "k" }),
	descPump = false,
}

local NIL_PARENT = {}
local startWatchdog
local repairRoot
local watchRoot
local queueRootRepair
local finishRootRepair
local names = { "gethui", "gethiddenui", "gethiddengui", "get_hidden_ui", "get_hidden_gui" }

pcall(function()
	state.localFuncs.gethui = gethui
	state.localFuncs.gethiddenui = gethiddenui
	state.localFuncs.gethiddengui = gethiddengui
	state.localFuncs.get_hidden_ui = get_hidden_ui
	state.localFuncs.get_hidden_gui = get_hidden_gui
	state.localFuncs.cloneref = cloneref
	state.localFuncs.compareinstances = compareinstances
	state.localFuncs.setreadonly = setreadonly
	state.localFuncs.isreadonly = isreadonly
	state.localFuncs.protect_gui = protect_gui
	state.localFuncs.protectgui = protectgui
	state.localFuncs.protect_ui = protect_ui
	state.localFuncs.protectui = protectui
	state.localFuncs.getrenv = getrenv
	state.localFuncs.hookfunction = hookfunction
	state.localFuncs.newcclosure = newcclosure
end)

local function isInstance(v)
	return typeof(v) == "Instance"
end

local function tryCall(fn, ...)
	if type(fn) ~= "function" then
		return nil
	end

	local ok, ret = pcall(fn, ...)
	if ok then
		return ret
	end

	return nil
end

local function captureFunc(name)
	local v = state.localFuncs[name]

	if type(v) == "function" then
		return v
	end

	if type(globalEnv) == "table" then
		v = rawget(globalEnv, name)
		if type(v) == "function" then
			return v
		end
	end

	pcall(function()
		if type(_G) == "table" then
			v = rawget(_G, name)
		end
	end)

	if type(v) == "function" then
		return v
	end

	return nil
end

state.nativeHuiFns.gethui = captureFunc("gethui")
state.nativeHuiFns.gethiddenui = captureFunc("gethiddenui")
state.nativeHuiFns.gethiddengui = captureFunc("gethiddengui")
state.nativeHuiFns.get_hidden_ui = captureFunc("get_hidden_ui")
state.nativeHuiFns.get_hidden_gui = captureFunc("get_hidden_gui")
for i = 1, #names do
	local fn = state.nativeHuiFns[names[i]]
	if type(fn) == "function" then state.huiTargets[fn] = true end
end
for i = 1, #cacheHosts do
	for j = 1, #names do
		local fn = rawget(cacheHosts[i], names[j])
		if type(fn) == "function" then state.huiTargets[fn] = true end
	end
end

local function getFunc(name)
	local v = state.localFuncs[name]

	if type(v) == "function" then
		return v
	end

	if type(state.funcCache[name]) == "function" then
		return state.funcCache[name]
	end

	if type(globalEnv) == "table" then
		v = rawget(globalEnv, name)
		if type(v) == "function" then
			state.funcCache[name] = v
			return v
		end
	end

	pcall(function()
		if type(_G) == "table" then
			v = rawget(_G, name)
		end
	end)

	if type(v) == "function" then
		state.funcCache[name] = v
		return v
	end

	local gr = state.localFuncs.getrenv

	if type(gr) ~= "function" and type(globalEnv) == "table" then
		gr = rawget(globalEnv, "getrenv")
	end

	if type(gr) == "function" then
		local renv = tryCall(gr)
		if type(renv) == "table" then
			v = rawget(renv, name)
			if type(v) == "function" then
				state.funcCache[name] = v
				return v
			end
		end
	end

	return nil
end

function protector.has(name: string): boolean
	return type(getFunc(name)) == "function"
end

function protector.getFunction(name: string): any
	return getFunc(name)
end

local function cloneRef(v)
	local fn = getFunc("cloneref")

	if type(fn) == "function" and isInstance(v) then
		local ok, ret = pcall(fn, v)
		if ok and ret ~= nil then
			return ret
		end
	end

	return v
end

local function getService(name)
	local cachedService = state.services[name]
	if isInstance(cachedService) then
		return cachedService
	end
	for i = 1, #cacheHosts do
		local resolver = rawget(cacheHosts[i], "__lt_service_resolver")
		if type(resolver) == "table" and resolver.ready == true and resolver.build ~= "service_resolver_v3" and type(resolver.cs) == "function" then
			local value = tryCall(resolver.cs, name)
			if isInstance(value) then
				state.services[name] = value
				return value
			end
		end
	end
	local ref = getFunc("cloneref") or function(value) return value end
	for stage = 1, 3 do
		local ok, value = pcall(function()
			if stage == 1 then
				return ref(game:FindFirstChild(name) or error("Service lookup returned nil", 0))
			elseif stage == 2 then
				return ref(Instance.new(name) or error("Service lookup returned nil", 0))
			end
			return ref(game:GetService(name) or error("Service lookup returned nil", 0))
		end)
		if ok and isInstance(value) then
			local valid, matches = pcall(function() return value.ClassName == name or value:IsA(name) end)
			if valid and matches then
				state.services[name] = value
				return value
			end
		end
	end
	return nil
end

local function isA(v, class)
	if not isInstance(v) then
		return false
	end

	local ok, ret = pcall(function()
		return v:IsA(class)
	end)

	return ok and ret == true
end

local function sameInstance(a, b)
	if a == b then
		return true
	end

	local fn = getFunc("compareinstances")

	if type(fn) == "function" and isInstance(a) and isInstance(b) then
		local ok, ret = pcall(fn, a, b)
		if ok then
			return ret == true
		end
	end

	return false
end

local function getProperty(obj, prop)
	local ok, ret = pcall(function()
		return obj[prop]
	end)

	if ok then
		return ret
	end

	return nil
end

local function setProperty(obj, prop, val)
	local cur = getProperty(obj, prop)
	if cur == val or (prop == "Parent" and isInstance(cur) and sameInstance(cur, val)) then
		return true
	end
	return pcall(function() obj[prop] = val end)
end

local function samePropertyValue(prop, cur, val)
	if prop == "Parent" then
		if val == NIL_PARENT or val == nil then
			return cur == nil
		end

		return isInstance(val) and sameInstance(cur, val)
	end

	return cur == val
end

local function isApplying(obj, prop)
	local props = state.applying[obj]
	return type(props) == "table" and props[prop] == true
end

local function setApplying(obj, prop, active)
	local props = state.applying[obj]

	if active then
		if not props then
			props = {}
			state.applying[obj] = props
		end

		props[prop] = true
	elseif props then
		props[prop] = nil

		if next(props) == nil then
			state.applying[obj] = nil
		end
	end
end

local function enforceTrackedProperty(obj, prop, val)
	if isApplying(obj, prop) then
		return
	end

	if prop == "Parent" and val ~= NIL_PARENT and val ~= nil and not isInstance(val) then
		return
	end

	local cur = getProperty(obj, prop)
	if samePropertyValue(prop, cur, val) then
		return
	end

	setApplying(obj, prop, true)
	local wanted = val
	if wanted == NIL_PARENT then wanted = nil end
	setProperty(obj, prop, wanted)
	setApplying(obj, prop, false)
end

local function clearPending(obj, prop)
	local props = state.pending[obj]

	if props then
		props[prop] = nil

		if next(props) == nil then
			state.pending[obj] = nil
		end
	end
end

local function scheduleTrackedProperty(obj, prop)
	if isApplying(obj, prop) then
		return
	end
	local cfg = state.tracked[obj]
	if not cfg or cfg.properties[prop] == nil then
		return
	end

	local props = state.pending[obj]
	if not props then
		props = {}
		state.pending[obj] = props
	end

	if props[prop] then
		return
	end

	props[prop] = true
end

local function addConnection(obj, con)
	if not con then
		return
	end

	local list = state.connections[obj]
	if not list then
		list = {}
		state.connections[obj] = list
	end

	list[#list + 1] = con
end

local function naEnvList()
	local list = {globalEnv, cacheHost}

	pcall(function()
		if type(shared) == "table" then
			list[#list + 1] = shared
		end
	end)

	pcall(function()
		if type(_G) == "table" then
			list[#list + 1] = _G
			if type(rawget(_G, "shared")) == "table" then
				list[#list + 1] = rawget(_G, "shared")
			end
		end
	end)

	return list
end

local function naManage()
	local list = naEnvList()
	for i = 1, #list do
		local env = list[i]
		if type(env) == "table" then
			local direct = rawget(env, "NAmanage") or rawget(env, "__NAmanage")
			if type(direct) == "table" then
				return direct
			end

			local rootEnv = rawget(env, "__nameless_admin_private")
			local testEnv = type(rootEnv) == "table" and rawget(rootEnv, "testing") or nil
			local sharedState = type(testEnv) == "table" and rawget(testEnv, "shared") or nil
			local nested = type(sharedState) == "table" and (rawget(sharedState, "NAmanage") or rawget(sharedState, "__NAmanage")) or nil
			if type(nested) == "table" then
				return nested
			end
		end
	end

	return nil
end

local function qDesc(obj)
	if not isInstance(obj) then
		return {}
	end

	local mgr = naManage()
	if type(mgr) == "table" and type(mgr.qDesc) == "function" then
		local ok, res = pcall(mgr.qDesc, obj)
		if ok and type(res) == "table" then
			return res
		end
	end

	local desc = tryCall(function()
		return obj:QueryDescendants("Instance")
	end)

	if type(desc) == "table" then
		return desc
	end

	local legacyDesc = tryCall(function()
		return obj:GetDescendants()
	end)

	if type(legacyDesc) == "table" then
		return legacyDesc
	end

	return {}
end

local function bindDescAdd(obj, fn)
	if not isInstance(obj) or type(fn) ~= "function" then
		return false
	end

	local mgr = naManage()
	if type(mgr) == "table" and type(mgr.descAdd) == "function" then
		local ok, con = pcall(mgr.descAdd, obj, fn)
		if ok and con then
			addConnection(obj, con)
			return true
		end
	end

	local ok, con = pcall(function()
		return obj.DescendantAdded:Connect(fn)
	end)

	if ok and con then
		addConnection(obj, con)
		return true
	end

	return false
end

local function applyHardenDescendant(d, rename)
	if not isInstance(d) then
		return
	end
	setProperty(d, "Archivable", false)

	if rename then
		pcall(function()
			d.Name = protector.randomString()
		end)
	end
end

local function packDescQueue()
	local out = {}
	local n = 0

	for i = state.descHead, state.descTail do
		local item = state.descQueue[i]
		if item ~= nil then
			n += 1
			out[n] = item
		end
	end

	state.descQueue = out
	state.descHead = 1
	state.descTail = n
end

local function processDescQueue()
	local t0 = os.clock()
	local n = 0

	while state.descHead <= state.descTail and n < 32 and os.clock() - t0 < 0.0015 do
		local item = state.descQueue[state.descHead]
		state.descQueue[state.descHead] = nil
		state.descHead += 1
		n += 1

		if type(item) == "table" then
			local inst = item.inst
			if isInstance(inst) then
				state.descQueued[inst] = nil
				applyHardenDescendant(inst, item.rename == true)
			end
		end
	end

	if state.descHead > 128 and state.descHead > state.descTail / 2 then
		packDescQueue()
	end

	if state.descHead > state.descTail then
		state.descQueue = {}
		state.descHead = 1
		state.descTail = 0
		state.descPump = false
	else
		state.descPump = true
	end
end

local function queueHardenDescendant(d, rename)
	if not isInstance(d) then
		return
	end

	if state.descQueued[d] then
		return
	end

	state.descQueued[d] = true
	state.descTail += 1
	state.descQueue[state.descTail] = {
		inst = d,
		rename = rename == true,
	}

	if not state.descPump then
		state.descPump = true
		processDescQueue()
	end

	if state.descPump and type(startWatchdog) == "function" then
		startWatchdog()
	end
end

local function getEnum(a, b)
	local ok, ret = pcall(function()
		return Enum[a][b]
	end)

	if ok then
		return ret
	end

	return nil
end

local function getPath(obj)
	if not isInstance(obj) then
		return nil
	end

	local ok, ret = pcall(function()
		return obj:GetFullName()
	end)

	if ok then
		return ret
	end

	return obj.ClassName
end

local function trackedCount()
	local n = 0

	for obj in state.tracked do
		if isInstance(obj) then
			n += 1
		end
	end

	return n
end

local function nextSessionKey(prefix)
	state.sessionNameCounter = (tonumber(state.sessionNameCounter) or 0) + 1
	return tostring(prefix or "session") .. ":" .. tostring(state.sessionNameCounter) .. ":" .. tostring(os.clock())
end

local glyphs = {"\u{0482}", "\u{046E}", "\u{04FE}", "\u{A66E}", "\u{A66C}", "\u{22C7}", "\u{22C8}", "\u{2317}", "\u{2301}", "\u{235F}", "\u{2573}", "\u{27C1}", "\u{29C6}", "\u{29C9}", "\u{FFFD}"}
local upper = {"\u{0300}", "\u{0301}", "\u{0302}", "\u{0303}", "\u{0304}", "\u{0307}", "\u{0308}", "\u{030A}", "\u{030B}", "\u{030C}", "\u{0310}", "\u{0311}", "\u{0350}", "\u{035B}", "\u{0363}"}
local lower = {"\u{0316}", "\u{0317}", "\u{0318}", "\u{0319}", "\u{0320}", "\u{0323}", "\u{0324}", "\u{0325}", "\u{0326}", "\u{0329}", "\u{032A}", "\u{032C}", "\u{0330}", "\u{0331}", "\u{0353}", "\u{0354}"}
local overlay = {"\u{0334}", "\u{0335}", "\u{0336}", "\u{0337}", "\u{0338}", "\u{0488}", "\u{0489}"}
local gaps = {"\u{200B}", "\u{200C}", "\u{200D}", "\u{2060}", "\u{034F}", "\u{FE0E}", "\u{FE0F}"}

local function cursedString(seed)
	local bases = {}
	if type(seed) == "string" then
		if utf8 and type(utf8.codes) == "function" and type(utf8.char) == "function" then
			pcall(function()
				for pos, cp in utf8.codes(seed) do
					if pos > 128 then break end
					if cp >= 0x20 and cp ~= 0x7F and not (cp >= 0x202A and cp <= 0x202E) and not (cp >= 0x2066 and cp <= 0x2069) then
						bases[#bases + 1] = utf8.char(cp)
						if #bases == 8 then break end
					end
				end
			end)
		else
			for i = 1, math.min(#seed, 64) do
				local b = seed:byte(i)
				if b >= 32 and b <= 126 then
					bases[#bases + 1] = string.char(b)
					if #bases == 8 then break end
				end
			end
		end
	end
	local out = {}
	local size, count = 0, 0
	local function add(s)
		if size + #s > 232 or count >= 92 then return false end
		size += #s
		count += 1
		out[#out + 1] = s
		return true
	end
	add("\u{2068}")
	add(math.random(2) == 1 and "\u{202D}" or "\u{202E}")
	for i = 1, math.random(9, 12) do
		local base = i % 2 == 1 and bases[math.floor(i / 2) + 1] or nil
		if not add(base or glyphs[math.random(#glyphs)]) then break end
		add(overlay[math.random(#overlay)])
		for _ = 1, math.random(2, 4) do add(upper[math.random(#upper)]) end
		for _ = 1, math.random(2, 4) do add(lower[math.random(#lower)]) end
		add(gaps[math.random(#gaps)])
	end
	out[#out + 1] = "\u{202C}"
	out[#out + 1] = "\u{2069}"
	return table.concat(out)
end

local function localSessionName(key, keep)
	key = tostring(key or nextSessionKey("local"))
	local map = state.sessionNameMap
	if type(map) ~= "table" then
		map = {}
		state.sessionNameMap = map
	end

	local old = keep ~= false and map[key] or nil
	if type(old) == "string" and old ~= "" then
		return old
	end

	local chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-/__--"
	local len = math.random(18, 32)
	local out = {}

	for i = 1, len do
		local n = math.random(1, #chars)
		out[i] = chars:sub(n, n)
	end

	local ret = table.concat(out)
	if keep ~= false then map[key] = ret end
	return ret
end

function protector.setSessionNameProvider(fn: any): boolean
	state.sessionNameProvider = type(fn) == "function" and fn or nil
	return state.sessionNameProvider ~= nil
end

local function sessName(key, keep)
	local fn = state.sessionNameProvider
	if type(fn) == "function" then
		local ok, ret = pcall(fn, key)
		if ok and type(ret) == "string" and ret ~= "" then
			return ret
		end
	end

	return localSessionName(key, keep)
end

function protector.getSessionInstanceName(key: any): string
	return sessName(key, key and true or false)
end

function protector.randomString(key: any): string
	local sess = sessName(key or nextSessionKey("random"), key and true or false)
	return cursedString(sess).."\0"
end

function protector.nativeProtect(obj: any): any
	if not isInstance(obj) then
		return obj
	end

	local names = {
		"protect_gui",
		"protectgui",
		"protect_ui",
		"protectui",
	}

	for i = 1, #names do
		local fn = getFunc(names[i])
		if type(fn) == "function" then
			pcall(fn, obj)
		end
	end

	return obj
end

function protector.setTableReadonly(tbl: any, value: any): any
	if type(tbl) ~= "table" then
		return tbl
	end

	local fn = getFunc("setreadonly")

	if type(fn) == "function" then
		pcall(fn, tbl, value ~= false)
	end

	return tbl
end

local hookKey = "__lt_ui_hooks"
local hooks
for i = 1, #cacheHosts do
	local value = rawget(cacheHosts[i], hookKey)
	if type(value) == "table" and value.version == 1 and type(value.slots) == "table" then
		hooks = value
		break
	end
end
if not hooks then hooks = { version = 1, slots = {} } end
for i = 1, #cacheHosts do
	pcall(rawset, cacheHosts[i], hookKey, hooks)
end

local function nativeFunction(fn)
	local slot = hooks.slots[fn]
	return slot and slot.original or fn
end

local function rawHui()
	if state.rawChecked then
		if isInstance(state.rawHui) and not state.retired[state.rawHui] then return state.rawHui end
		return nil
	end
	state.rawChecked = true
	if isInstance(legacyRaw) and not state.retired[legacyRaw] then
		state.rawHui = legacyRaw
		return legacyRaw
	end
	for i = 1, #names do
		local fn = nativeFunction(state.nativeHuiFns[names[i]])
		local ret = tryCall(fn)
		if isInstance(ret) and not state.retired[ret]
			and (not sameInstance(ret, legacyRoot) or sameInstance(ret, legacyRaw))
			and not sameInstance(ret, state.screenGui) then
			state.rawHui = ret
			return ret
		end
	end
	if isInstance(state.rawHui) and not state.retired[state.rawHui] then
		return state.rawHui
	end
	return nil
end

function protector.rawHuiGrabber(): Instance?
	return rawHui()
end

local function getPlayerGuiContainer()
	local players = getService("Players")
	local lp = isInstance(players) and cloneRef(players.LocalPlayer) or nil

	if isInstance(lp) then
		local pg = tryCall(function()
			return lp:FindFirstChildWhichIsA("PlayerGui")
		end)

		if isInstance(pg) then
			return pg
		end
	end

	return nil
end

local function isRobloxGuiName(obj)
	return isInstance(obj) and tostring(obj.Name or "") == "RobloxGui"
end

local function isAliasRoot(obj, coreGui)
	if not isInstance(obj) then
		return false
	end

	if isRobloxGuiName(obj) and obj.ClassName ~= "BasePlayerGui" and obj.ClassName ~= "Folder" then
		return true
	end

	coreGui = isInstance(coreGui) and coreGui or getService("CoreGui")

	if isInstance(coreGui) and sameInstance(obj, coreGui) then
		return true
	end

	local class = obj.ClassName

	if class == "CoreGui" or class == "PlayerGui" or class == "StarterGui" then
		return true
	end

	return false
end

local function huiKind(obj)
	if not isInstance(obj) then
		return nil
	end

	local coreGui = getService("CoreGui")

	if isAliasRoot(obj, coreGui) then
		return "alias"
	end

	if isA(obj, "ScreenGui") then
		return "screen"
	end

	if isA(obj, "Folder") then
		return "folder"
	end

	if isA(obj, "BasePlayerGui") then
		return "root"
	end

	return "other"
end

function protector.getRawHuiKind(): string?
	return huiKind(rawHui())
end

function protector.getBaseParent(): Instance?
	local coreGui = getService("CoreGui")

	if isInstance(coreGui) then
		return coreGui
	end

	return getPlayerGuiContainer()
end

local function getFolderParent(parent)
	if isInstance(parent) then
		if isRobloxGuiName(parent) then
			local coreGui = getService("CoreGui")
			if isInstance(coreGui) then
				return coreGui
			end
			return parent
		end

		if parent.ClassName == "CoreGui" then
			return parent
		end

		if parent.ClassName == "PlayerGui" or parent.ClassName == "StarterGui" then
			return parent
		end

		if isA(parent, "Folder") or isA(parent, "BasePlayerGui") then
			return parent
		end
	end

	return protector.getBaseParent()
end

local roleHui = "hui"
local roleScreen = "screen"
local cryptLib
pcall(function() cryptLib = crypt end)
if type(cryptLib) ~= "table" then
	for i = 1, #cacheHosts do
		local value = rawget(cacheHosts[i], "crypt")
		if type(value) == "table" then cryptLib = value break end
	end
end

local function nonce()
	if state.useCrypt and type(cryptLib) == "table" and type(cryptLib.generatebytes) == "function" then
		local value = tryCall(cryptLib.generatebytes, 24)
		if type(value) == "string" and #value >= 24 then return value end
	end
	local http = getService("HttpService")
	if http then
		local value = tryCall(function() return http:GenerateGUID(false) end)
		if type(value) == "string" then return value end
	end
	local out = {}
	for i = 1, 40 do out[i] = string.char(math.random(65, 90)) end
	return table.concat(out) .. tostring(os.clock())
end

local session = nonce()
local roleAttr = "s" .. session:gsub("[^%w]", ""):sub(1, 60)
local secret

local function encodeMarker(role)
	local payload = role .. ":" .. session .. ":" .. nonce()
	if state.useCrypt and not secret and type(cryptLib) == "table" and type(cryptLib.generatekey) == "function" then
		secret = tryCall(cryptLib.generatekey) or tryCall(cryptLib.generatekey, 32)
	end
	if state.useCrypt and type(secret) == "string" and type(cryptLib.encrypt) == "function" and type(cryptLib.decrypt) == "function" then
		local ok, data, iv = pcall(cryptLib.encrypt, payload, secret, nil, "CBC")
		if ok and type(data) == "string" and type(iv) == "string" and data ~= payload
			and tryCall(cryptLib.decrypt, data, secret, iv, "CBC") == payload then
			state.metadataModes.encrypted = true
			state.metadataMode = state.metadataModes.opaque and "mixed" or "encrypted"
			return tostring(#iv) .. ":" .. iv .. data
		end
	end
	state.metadataModes.opaque = true
	state.metadataMode = state.metadataModes.encrypted and "mixed" or "opaque"
	return nonce()
end

local function markSharedContainer(obj, role)
	if not isInstance(obj) or state.retired[obj] then return obj end
	local record = state.records[obj]
	if record and record.native then return obj end
	if not record then
		record = { role = role, value = encodeMarker(role), name = getProperty(obj, "Name"), archivable = getProperty(obj, "Archivable") }
		state.records[obj] = record
	end
	if not record.watching then
		pcall(function()
			addConnection(obj, obj:GetAttributeChangedSignal(roleAttr):Connect(function()
				if state.records[obj] == record and not state.closed then
					local value = obj:GetAttribute(roleAttr)
					if value ~= record.value then obj:SetAttribute(roleAttr, record.value) end
				end
			end))
			record.watching = true
		end)
	end
	pcall(function()
		if obj:GetAttribute(roleAttr) ~= record.value then obj:SetAttribute(roleAttr, record.value) end
	end)
	return obj
end

local function isSharedContainer(obj, role)
	if not isInstance(obj) then return false end
	local record = state.records[obj]
	return record ~= nil and record.role == role and not state.retired[obj]
end

local function findSharedContainer(parent, role, className)
	for obj, record in pairs(state.records) do
		if record.role == role and not state.retired[obj] and isA(obj, className)
			and sameInstance(getProperty(obj, "Parent"), parent) then
			markSharedContainer(obj, role)
			return obj
		end
	end
	return nil
end

startWatchdog = function()
	if state.heartbeat then
		return
	end

	local runService = getService("RunService")
	if not (isInstance(runService) and runService.Heartbeat) then
		return
	end

	state.heartbeat = runService.Heartbeat:Connect(function()
		local now = os.clock()
		if now - state.last < state.rate then
			return
		end

		state.last = now

		if state.descHead <= state.descTail then
			processDescQueue()
		end

		if state.repairPending and finishRootRepair then finishRootRepair() end
		if state.installed then
			protector.installGetHuiOverride()
		elseif isInstance(state.customHui) and repairRoot then
			repairRoot()
		end

		local active = state.installed or isInstance(state.customHui) or state.descHead <= state.descTail
		local full = now - state.lastFull >= state.fullRate

		if full then
			state.lastFull = now
		end

		for obj, cfg in state.tracked do
			if not isInstance(obj) or cfg.dead then
				state.tracked[obj] = nil
				state.locked[obj] = nil
				state.descWatching[obj] = nil
				state.applying[obj] = nil
				state.pending[obj] = nil
			else
				active = true

				local pend = state.pending[obj]
				if type(pend) == "table" then
					for prop in pend do
						enforceTrackedProperty(obj, prop, cfg.properties[prop])
						clearPending(obj, prop)
					end
				elseif full then
					for prop, val in cfg.properties do
						enforceTrackedProperty(obj, prop, val)
					end
				end
			end
		end

		if not active and state.heartbeat then
			pcall(function()
				state.heartbeat:Disconnect()
			end)

			state.heartbeat = nil
		end
	end)
end

function protector.lockInstance(obj: any, props: PropertyMap): any
	if state.closed or not isInstance(obj) or type(props) ~= "table" then return obj end
	local cfg = state.tracked[obj]
	if not cfg then
		cfg = { properties = {}, dead = false }
		state.tracked[obj] = cfg
	end
	local locked = state.locked[obj]
	if not locked then
		locked = {}
		state.locked[obj] = locked
		pcall(function()
			addConnection(obj, obj.AncestryChanged:Connect(function()
				if state.tracked[obj] then scheduleTrackedProperty(obj, "Parent") end
			end))
		end)
		pcall(function()
			addConnection(obj, obj.Destroying:Connect(function()
				if sameInstance(state.customHui, obj) and not state.closed then
					state.dying[obj] = true
					queueRootRepair()
				end
				if state.tracked[obj] then state.tracked[obj].dead = true end
				protector.cleanup(obj)
				state.records[obj] = nil
				state.retired[obj] = true
				if sameInstance(state.screenGui, obj) then state.screenGui = nil end
			end))
		end)
	end
	for prop, val in pairs(props) do
		cfg.properties[prop] = val
		if not locked[prop] then
			local ok, signal = pcall(function() return obj:GetPropertyChangedSignal(prop) end)
			if ok and signal then
				locked[prop] = true
				addConnection(obj, signal:Connect(function() scheduleTrackedProperty(obj, prop) end))
			end
		end
		enforceTrackedProperty(obj, prop, val)
	end
	startWatchdog()
	return obj
end

function protector.harden(obj: any, opts: any): any
	if not isInstance(obj) then
		return obj
	end

	opts = type(opts) == "table" and opts or {}
	setProperty(obj, "Archivable", false)

	if opts.rename then
		pcall(function()
			obj.Name = protector.randomString()
		end)
	end

	if opts.deep then
		local desc = qDesc(obj)
		for i = 1, #desc do
			queueHardenDescendant(desc[i], opts.rename == true)
		end
	end

	if opts.watch and not state.descWatching[obj] then
		state.descWatching[obj] = true

		bindDescAdd(obj, function(d)
			queueHardenDescendant(d, opts.rename == true)
		end)
	end

	return obj
end

function protector.protectInstance(obj: any, opts: any): any
	if not isInstance(obj) then
		return nil
	end

	opts = type(opts) == "table" and opts or {}
	local props = {}

	local protectedName = nil
	if opts.renameRoot == true then
		protectedName = type(opts.name) == "string" and opts.name ~= "" and opts.name or protector.randomString(opts.nameKey)
		pcall(function()
			obj.Name = protectedName
		end)
		if opts.enforceName == true then
			props.Name = protectedName
		end
	end

	if opts.renameDescendants == true then
		local desc = qDesc(obj)
		for i = 1, #desc do
			queueHardenDescendant(desc[i], true)
		end
	end

	if opts.enforceParent == true then
		props.Parent = isInstance(opts.parent) and opts.parent or NIL_PARENT
	elseif isInstance(opts.parent) then
		props.Parent = opts.parent
	end

	if opts.watch == true and not state.descWatching[obj] then
		state.descWatching[obj] = true
		bindDescAdd(obj, function(d)
			queueHardenDescendant(d, opts.renameDescendants == true)
		end)
	end

	if opts.register ~= false and next(props) ~= nil then
		protector.lockInstance(obj, props)
	end

	return obj
end

function protector.protectCachedInternal(obj: any, opts: any): any
	opts = type(opts) == "table" and opts or {}
	opts.renameRoot = opts.renameRoot ~= false
	opts.renameDescendants = opts.renameDescendants == true
	opts.enforceParent = opts.enforceParent ~= false
	opts.parent = nil
	opts.enforceName = opts.enforceName == true

	return protector.protectInstance(obj, opts)
end

local function applyScreenDefaults(gui, opts)
	if not isInstance(gui) then
		return nil
	end

	opts = type(opts) == "table" and opts or {}
	local applyIgnoreGuiInset = opts.ignoreGuiInset ~= false
		and opts.IgnoreGuiInset ~= false
		and opts.forceIgnoreGuiInset ~= false
		and opts.enforceIgnoreGuiInset ~= false
		and opts.setIgnoreGuiInset ~= false

	pcall(function()
		gui.ResetOnSpawn = false
	end)

	if applyIgnoreGuiInset then
		pcall(function()
			gui.IgnoreGuiInset = true
		end)
	end

	pcall(function()
		gui.DisplayOrder = 2147483647
	end)

	pcall(function()
		gui.OnTopOfCoreBlur = true
	end)

	local z = getEnum("ZIndexBehavior", "Global")
	if z then
		pcall(function()
			gui.ZIndexBehavior = z
		end)
	end

	local s = getEnum("ScreenInsets", "None")
	if applyIgnoreGuiInset and s then
		pcall(function()
			gui.ScreenInsets = s
		end)
	end

	local a = getEnum("SafeAreaCompatibility", "None")
	if a then
		pcall(function()
			gui.SafeAreaCompatibility = a
		end)
	end

	pcall(function()
		gui.ClipToDeviceSafeArea = false
	end)

	pcall(function()
		gui.OnTopOfCoreBlur = true
	end)

	return gui
end

local function protectFolder(folder, parent, name)
	markSharedContainer(folder, roleHui)
	protector.lockInstance(folder, {
		Name = type(name) == "string" and name ~= "" and name or protector.randomString("hui"),
		Archivable = false,
	})
	setProperty(folder, "Parent", parent)
	state.records[folder].protectedName = getProperty(folder, "Name")
	return folder
end

local function protectScreen(gui, parent, name)
	markSharedContainer(gui, roleScreen)
	local record = state.records[gui]
	if not record.protected then
		applyScreenDefaults(gui)
		protector.nativeProtect(gui)
		record.protected = true
	end

	protector.lockInstance(gui, {
		Name = record.protectedName or (type(name) == "string" and name ~= "" and name or protector.randomString("screen")),
		Parent = parent,
		Archivable = false,
	})
	record.protectedName = getProperty(gui, "Name")
	return gui
end

local function protectNativeScreen(gui)
	applyScreenDefaults(gui)
	protector.nativeProtect(gui)

	local par = getProperty(gui, "Parent")

	if isInstance(par) then
		protector.lockInstance(gui, {
			Parent = par,
		})
	end

	return gui
end

local function retireRoot(root)
	if not isInstance(root) then return end
	state.retired[root] = true
	local record = state.records[root]
	protector.cleanup(root)
	state.records[root] = nil
	if record and not record.native then
		pcall(function() root:SetAttribute(roleAttr, nil) end)
		setProperty(root, "Archivable", record.archivable)
		setProperty(root, "Name", record.name)
	end
end

local function moveRootChildren(old, root)
	if not isInstance(old) or sameInstance(old, root) then return end
	for obj, cfg in pairs(state.tracked) do
		if sameInstance(cfg.properties.Parent, old) then
			cfg.properties.Parent = root
		end
	end
	local children = tryCall(function() return old:GetChildren() end)
	if type(children) == "table" then
		for i = 1, #children do
			local child = children[i]
			if not sameInstance(child, root) then setProperty(child, "Parent", root) end
		end
	end
end

local function finishLegacy(root)
	local old = state.legacyRoot
	if not isInstance(old) then return end
	moveRootChildren(old, root)
	local record = state.records[root]
	if record and record.native and sameInstance(old, root) then
		state.legacyRoot = nil
		return
	end
	pcall(function()
		old:SetAttribute("__lt_ui_protector_role", nil)
		old:SetAttribute("__lt_ui_protector_key", nil)
	end)
	if not sameInstance(old, root) and not sameInstance(old, legacyRaw) and isA(old, "Folder") then
		local parent = getProperty(old, "Parent")
		local children = tryCall(function() return old:GetChildren() end)
		if type(children) == "table" and #children == 0
			and (sameInstance(parent, root) or sameInstance(parent, getProperty(root, "Parent"))) then
			pcall(function() old:Destroy() end)
		end
	end
	state.legacyRoot = nil
end

finishRootRepair = function()
	state.repairPending = false
	if state.closed then return end
	if isInstance(state.customHui) then state.dying[state.customHui] = nil end
	if isInstance(state.rootHost) then state.dying[state.rootHost] = nil end
	repairRoot()
end

queueRootRepair = function()
	if state.closed or state.repairPending or state.repairing then return end
	state.repairPending = true
	if type(task) == "table" and type(task.defer) == "function" then
		task.defer(finishRootRepair)
	end
end

local function rootLineageMatches()
	local parent = state.rootParent
	for i = 1, #state.rootChain do
		if not sameInstance(parent, state.rootChain[i]) then return false end
		parent = getProperty(parent, "Parent")
	end
	return parent == nil
end

watchRoot = function(root, parent, owned, host)
	state.customHui = root
	state.rootParent = parent
	state.rootOwned = owned
	state.rootHost = host
	state.rootHostParent = isInstance(host) and getProperty(host, "Parent") or nil
	state.rootWatch = root
	state.rootChain = {}
	local ancestor = parent
	for _ = 1, 64 do
		if not isInstance(ancestor) then break end
		state.rootChain[#state.rootChain + 1] = ancestor
		ancestor = getProperty(ancestor, "Parent")
	end
	local function changed()
		if sameInstance(state.customHui, root) then queueRootRepair() end
	end
	pcall(function() addConnection(root, root.AncestryChanged:Connect(changed)) end)
	if not owned then
		pcall(function()
			addConnection(root, root.Destroying:Connect(function()
				if sameInstance(state.customHui, root) and not state.closed then
					state.dying[root] = true
					state.retired[root] = true
					queueRootRepair()
				end
			end))
		end)
	end
	if isInstance(host) then
		pcall(function() addConnection(root, host.AncestryChanged:Connect(changed)) end)
		pcall(function()
			addConnection(root, host.Destroying:Connect(function()
				if sameInstance(state.customHui, root) and not state.closed then
					state.retired[host] = true
					state.dying[host] = true
					queueRootRepair()
				end
			end))
		end)
	end
	startWatchdog()
end

repairRoot = function(force)
	local old = state.customHui
	if state.closed then return nil end
	if state.repairing then return state.nextRoot or old end
	if not isInstance(old) then return nil end
	if state.dying[old] or (isInstance(state.rootHost) and state.dying[state.rootHost]) then return nil end
	local hostMoved = not rootLineageMatches()
		or (isInstance(state.rootHost) and (state.retired[state.rootHost]
			or not sameInstance(getProperty(state.rootHost, "Parent"), state.rootHostParent)))
	local moved = not sameInstance(getProperty(old, "Parent"), state.rootParent)
	if not force and not hostMoved and not moved and isSharedContainer(old, roleHui) then
		markSharedContainer(old, roleHui)
		if not sameInstance(state.rootWatch, old) then
			local record = state.records[old]
			if not record.native then
				protector.lockInstance(old, { Name = record.protectedName or getProperty(old, "Name"), Archivable = false })
			end
			watchRoot(old, state.rootParent, state.rootOwned, state.rootHost)
		end
		return old
	end
	state.repairing = true
	state.repairPending = false
	local parent = state.rootParent
	if hostMoved then
		if isInstance(state.rootHost) then state.retired[state.rootHost] = true end
		parent = nil
	end
	if not isInstance(parent) or state.retired[parent] then parent = protector.getBaseParent() end
	if not isInstance(parent) then state.repairing = false return nil end
	local ok, folder = pcall(Instance.new, "Folder")
	if not ok or not isInstance(folder) then state.repairing = false return nil end
	state.nextRoot = folder
	protectFolder(folder, parent)
	if not sameInstance(getProperty(folder, "Parent"), parent) then
		protector.cleanup(folder)
		pcall(function() folder:Destroy() end)
		state.records[folder] = nil
		state.nextRoot = nil
		state.repairing = false
		return nil
	end
	watchRoot(folder, parent, true, not hostMoved and state.rootHost or nil)
	moveRootChildren(old, folder)
	retireRoot(old)
	state.recoveries = state.recoveries + 1
	state.nextRoot = nil
	state.repairing = false
	return folder
end

local function useNative(root)
	state.records[root] = { role = roleHui, native = true }
	watchRoot(root, getProperty(root, "Parent"), false, nil)
	finishLegacy(root)
	return root
end

function protector.getCustomHui(parent: any): Instance?
	if state.closed or state.loading then return nil end
	if isInstance(state.nextRoot) then return state.nextRoot end
	if isInstance(state.customHui) then return repairRoot() end
	local hidden = rawHui()
	local kind = huiKind(hidden)
	if (kind == "root" or kind == "folder") and not state.retired[hidden] then return useNative(hidden) end
	local host = isA(parent, "Folder") and not state.retired[parent] and parent or nil
	parent = getFolderParent(parent)
	if not isInstance(parent) or state.retired[parent] then parent = protector.getBaseParent() end
	if not isInstance(parent) then return nil end
	local folder = state.legacyRoot
	local reuse = isA(folder, "Folder") and not sameInstance(folder, legacyRaw)
		and sameInstance(getProperty(folder, "Parent"), parent)
	if not reuse then
		local ok, value = pcall(Instance.new, "Folder")
		if not ok or not isInstance(value) then return nil end
		folder = value
	end
	state.nextRoot = folder
	protectFolder(folder, parent, reuse and getProperty(folder, "Name") or nil)
	if not sameInstance(getProperty(folder, "Parent"), parent) then
		protector.cleanup(folder)
		if not reuse then pcall(function() folder:Destroy() end) end
		state.records[folder] = nil
		state.nextRoot = nil
		return nil
	end
	watchRoot(folder, parent, true, host)
	state.nextRoot = nil
	finishLegacy(folder)
	return folder
end

local function hasLayerCollectorAncestor(obj)
	local parent = getProperty(obj, "Parent")
	local guard = 0

	while isInstance(parent) and guard < 32 do
		if isA(parent, "LayerCollector") then
			return true
		end

		parent = getProperty(parent, "Parent")
		guard += 1
	end

	return false
end

local function getManagedScreenInHui(folder)
	if not isInstance(folder) then
		return nil
	end

	if isSharedContainer(state.screenGui, roleScreen) then
		return protectScreen(state.screenGui, folder)
	end

	local existing = findSharedContainer(folder, roleScreen, "ScreenGui")
	if isInstance(existing) then
		state.screenGui = existing
		return protectScreen(existing, folder, existing.Name)
	end

	local gui = Instance.new("ScreenGui")
	markSharedContainer(gui, roleScreen)
	state.screenGui = gui

	return protectScreen(gui, folder)
end

local function releaseLegacyScreen(screen)
	if not (isInstance(screen) and isA(screen, "ScreenGui")) then
		return
	end

	if sameInstance(state.screenGui, screen) then
		state.screenGui = nil
	end

	if sameInstance(state.rawHui, screen) then
		state.rawHui = screen
	end

	return screen
end

local function absorbScreenHui(screen)
	if not (isInstance(screen) and isA(screen, "ScreenGui")) then
		return nil
	end

	local folder = protector.getCustomHui(screen)
	if not isInstance(folder) then
		return nil
	end

	local managedScreen = nil

	for _ = 1, 4 do
		local kids = tryCall(function()
			return screen:GetChildren()
		end)

		if type(kids) ~= "table" or #kids <= 0 then
			break
		end

		for i = 1, #kids do
			local child = kids[i]
			if isInstance(child) and not sameInstance(child, folder) then
				local target = folder
				if not isA(child, "LayerCollector") and not hasLayerCollectorAncestor(folder) then
					managedScreen = managedScreen or getManagedScreenInHui(folder)
					target = isInstance(managedScreen) and managedScreen or folder
				end

				setProperty(child, "Parent", target)
			end
		end
	end

	releaseLegacyScreen(screen)
	return folder
end

local function resolveHui()
	if state.closed then return nil end
	if isInstance(state.customHui) then return repairRoot() end
	local hidden = protector.rawHuiGrabber()
	local kind = huiKind(hidden)
	if (kind == "root" or kind == "folder") and not state.retired[hidden] then
		return useNative(hidden)
	elseif kind == "screen" then
		return absorbScreenHui(hidden)
	elseif kind == "alias" then
		return protector.getCustomHui(hidden)
	end
	return protector.getCustomHui()
end

function protector.huiGrabber(): Instance?
	if state.closed or state.loading then return nil end
	if state.huiBusy then return state.nextRoot or state.customHui or rawHui() end
	state.huiBusy = true
	local ok, value = pcall(resolveHui)
	state.huiBusy = false
	if ok then return value end
	return nil
end

function protector.getScreenGui(name: any): Instance?
	local hidden = protector.huiGrabber()

	if isInstance(hidden) and isA(hidden, "ScreenGui") then
		state.screenGui = hidden
		return hidden
	end

	if not isInstance(hidden) then
		return nil
	end

	if isSharedContainer(state.screenGui, roleScreen) then
		return protectScreen(state.screenGui, hidden)
	end

	local existing = findSharedContainer(hidden, roleScreen, "ScreenGui")
	if isInstance(existing) then
		state.screenGui = existing
		return protectScreen(existing, hidden, existing.Name)
	end

	local gui = Instance.new("ScreenGui")
	markSharedContainer(gui, roleScreen)
	state.screenGui = gui

	return protectScreen(gui, hidden, name)
end

function protector.resolveParent(opts: any): Instance?
	opts = type(opts) == "table" and opts or {}

	local fromResolver = tryCall(opts.parentResolver)
	if isInstance(fromResolver) then
		return fromResolver
	end

	if isInstance(opts.parent) then
		return cloneRef(opts.parent)
	end

	local hidden = protector.huiGrabber()
	if isInstance(hidden) then
		return hidden
	end

	return protector.getCustomHui()
end

function protector.parent(): Instance?
	return protector.huiGrabber()
end

function protector.protectUI(gui: any, opts: any): any
	if not isInstance(gui) then
		return nil
	end

	opts = type(opts) == "table" and opts or {}

	protector.nativeProtect(gui)

	if isA(gui, "ScreenGui") then
		applyScreenDefaults(gui, opts)

		local target = protector.resolveParent(opts)
		if not isInstance(target) then
			return nil
		end

		if sameInstance(gui, target) then
			return protectNativeScreen(gui)
		end

		local props = {
			Parent = target,
		}

		if not opts.keepName then
			props.Name = type(opts.name) == "string" and opts.name ~= "" and opts.name or protector.randomString()
		end

		protector.lockInstance(gui, props)

		if opts.harden == true then
			protector.harden(gui, {
				deep = opts.deep == true,
				watch = opts.watch == true,
				rename = opts.rename == true,
			})
		end

		return gui
	end

	local target = protector.getScreenGui()
	if not isInstance(target) then
		return nil
	end

	local props = {
		Parent = target,
	}

	if opts.lockName == true then
		props.Name = type(opts.name) == "string" and opts.name ~= "" and opts.name or protector.randomString()
	end

	protector.lockInstance(gui, props)

	if opts.harden == true then
		protector.harden(gui, {
			deep = opts.deep == true,
			watch = opts.watch == true,
			rename = opts.rename == true,
		})
	end

	return gui
end

function protector.protectName(obj: any, prop: any): any
	if not isInstance(obj) then
		return nil
	end

	pcall(function()
		obj[prop or "Name"] = protector.randomString()
	end)

	return obj
end

local function customGetHui()
	if state.closed then return rawHui() end
	return protector.huiGrabber()
end

function protector.isAlive(): boolean
	return not state.closed
end

function protector.peekRoot(): Instance?
	return not state.closed and state.customHui or nil
end

function protector.bindEnvironment(env: any): ()
	if state.closed then return end
	if type(env) ~= "table" then return end
	if not state.aliasOriginals[env] then
		for i = 1, #names do
			local fn = rawget(env, names[i])
			if type(fn) == "function" and fn ~= customGetHui then state.huiTargets[fn] = true end
		end
	end
	addCacheHost(env)
	pcall(rawset, env, cacheKey, protector)
	pcall(rawset, env, hookKey, hooks)
end

function protector.installGetHuiOverride(opts: any): boolean
	if state.closed or state.loading then return false end
	if type(opts) == "table" then
		if opts.nativeHooks ~= nil then state.useHooks = opts.nativeHooks == true end
		if opts.nativeCrypt ~= nil then state.useCrypt = opts.nativeCrypt == true end
	end
	hooks.owner = protector
	hooks.dispatch = state.useHooks and customGetHui or nil
	local hook = state.useHooks and getFunc("hookfunction") or nil
	if type(hook) == "function" then
		for fn in pairs(state.huiTargets) do
			if not hooks.slots[fn] and not state.hookAttempted[fn] and fn ~= customGetHui then
				state.hookAttempted[fn] = true
				local slot = {}
				local function redirect(...)
					if hooks.dispatch then return hooks.dispatch() end
					if slot.original then return slot.original(...) end
				end
				local wrapped = tryCall(getFunc("newcclosure"), redirect) or redirect
				local ok, original = pcall(hook, fn, wrapped)
				if ok and type(original) == "function" and original ~= fn then
					slot.original = original
					hooks.slots[fn] = slot
				end
			end
		end
	end
	local installed = false
	for i = 1, #cacheHosts do
		local env = cacheHosts[i]
		local originals = state.aliasOriginals[env]
		if not originals then originals = {} state.aliasOriginals[env] = originals end
		for j = 1, #names do
			local name = names[j]
			if not originals[name] then originals[name] = { value = rawget(env, name) } end
			local ok = pcall(function()
				if rawget(env, name) ~= customGetHui then rawset(env, name, customGetHui) end
			end)
			if ok then installed = true end
		end
	end
	state.installed = installed
	if isInstance(state.customHui) then repairRoot() end
	startWatchdog()
	return installed
end

function protector.install(opts: any): boolean
	return protector.installGetHuiOverride(opts)
end

function protector.restore(): ()
	state.installed = false
	if hooks.owner == protector then hooks.owner = nil hooks.dispatch = nil end
	for env, originals in pairs(state.aliasOriginals) do
		for name, original in pairs(originals) do
			pcall(function()
				if rawget(env, name) == customGetHui then rawset(env, name, original.value) end
			end)
		end
	end
end

function protector.cleanup(obj: any?): ()
	if isInstance(obj) then
		local list = state.connections[obj]

		if list then
			for i = 1, #list do
				pcall(function()
					list[i]:Disconnect()
				end)

				list[i] = nil
			end
		end

		state.connections[obj] = nil
		if state.records[obj] then state.records[obj].watching = false end
		state.tracked[obj] = nil
		state.locked[obj] = nil
		state.descWatching[obj] = nil
		state.descQueued[obj] = nil
		state.applying[obj] = nil
		state.pending[obj] = nil
		if sameInstance(state.rootWatch, obj) then state.rootWatch = nil end

		if trackedCount() <= 0 and not state.installed and not isInstance(state.customHui) and state.heartbeat then
			pcall(function()
				state.heartbeat:Disconnect()
			end)

			state.heartbeat = nil
		end

		return
	end

	for object, list in state.connections do
		for i = 1, #list do
			pcall(function()
				list[i]:Disconnect()
			end)

			list[i] = nil
		end

		state.connections[object] = nil
		if state.records[object] then state.records[object].watching = false end
	end

	for object in state.tracked do
		state.tracked[object] = nil
	end

	for object in state.locked do
		state.locked[object] = nil
	end

	for object in state.descWatching do
		state.descWatching[object] = nil
	end

	for object in state.applying do
		state.applying[object] = nil
	end

	for object in state.pending do
		state.pending[object] = nil
	end

	state.descQueue = {}
	state.descHead = 1
	state.descTail = 0
	state.descQueued = setmetatable({}, { __mode = "k" })
	state.descPump = false
	state.rootWatch = nil

	if state.heartbeat then
		pcall(function()
			state.heartbeat:Disconnect()
		end)

		state.heartbeat = nil
	end
end

function protector.destroy(): ()
	if state.closed then return end
	state.closed = true
	protector.restore()
	protector.cleanup()
	for i = 1, #cacheHosts do
		pcall(function()
			if rawget(cacheHosts[i], cacheKey) == protector then rawset(cacheHosts[i], cacheKey, nil) end
		end)
	end
	pcall(function()
		if isInstance(state.screenGui) then state.screenGui:Destroy() end
	end)
	if state.rootOwned then
		pcall(function() state.customHui:Destroy() end)
	else
		retireRoot(state.customHui)
	end
	state.screenGui = nil
	state.customHui = nil
	state.records = setmetatable({}, { __mode = "k" })
	state.legacyRoot = nil
end

function protector.support(): AnyTable
	local names = {
		"gethui",
		"gethiddenui",
		"gethiddengui",
		"get_hidden_ui",
		"get_hidden_gui",
		"cloneref",
		"compareinstances",
		"hookfunction",
		"newcclosure",
		"setreadonly",
		"isreadonly",
		"protect_gui",
		"protectgui",
		"protect_ui",
		"protectui",
	}

	local result = {}

	for i = 1, #names do
		result[names[i]] = protector.has(names[i])
	end

	return result
end

function protector.status(): AnyTable
	local raw = rawHui()
	local parent = protector.huiGrabber()
	local screen = protector.getScreenGui()

	return {
		build = build,
		patch = patch,
		raw = raw,
		rawClass = isInstance(raw) and raw.ClassName or nil,
		rawKind = huiKind(raw),
		rawPath = getPath(raw),
		parent = parent,
		parentClass = isInstance(parent) and parent.ClassName or nil,
		parentKind = huiKind(parent),
		parentPath = getPath(parent),
		screen = screen,
		screenClass = isInstance(screen) and screen.ClassName or nil,
		screenPath = getPath(screen),
		installed = state.installed,
		metadataMode = state.metadataMode,
		nativeHooksEnabled = state.useHooks,
		nativeCryptEnabled = state.useCrypt,
		recoveries = state.recoveries,
		rootOwned = state.rootOwned,
		nativeHooks = (function()
			if not state.useHooks or hooks.owner ~= protector then return 0 end
			local count = 0
			for _ in pairs(hooks.slots) do count = count + 1 end
			return count
		end)(),
		tracked = trackedCount(),
		support = protector.support(),
	}
end

setmetatable(protector, {
	__index = function(_, key)
		if key == "getHuiOverrideInstalled" then return state.installed end
	end,
})
protector.ready = true
protector.build = build
protector.patch = patch

for i = 1, #cacheHosts do
	pcall(rawset, cacheHosts[i], cacheKey, protector)
end

rawHui()
state.loading = false
pcall(function()
	protector.installGetHuiOverride()
end)

protector.setTableReadonly(protector, true)

return protector
