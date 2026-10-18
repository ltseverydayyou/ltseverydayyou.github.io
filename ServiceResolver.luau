--!nonstrict

export type Resolver = {
	cr: ((Instance) -> Instance)?,
	svc: {
		cache: { [string]: Instance },
		fallback: { [string]: boolean },
		invalid: { [string]: boolean },
	},
	sv: (any) -> boolean,
	fs: (string) -> Instance?,
	gfs: (string) -> Instance?,
	ns: (string) -> Instance?,
	gs: (string) -> Instance?,
	cv: (any) -> any,
	cs: (string, any?) -> Instance?,
	ig: (string) -> boolean,
	cm: (string, string, ...any) -> any,
	ready: boolean,
	build: string,
}

local build = "service_resolver_v4"
local key = "__lt_service_resolver"
local hosts = {}

local function addHost(env)
	if type(env) ~= "table" then
		return
	end
	for i = 1, #hosts do
		if hosts[i] == env then
			return
		end
	end
	hosts[#hosts + 1] = env
end

pcall(function() addHost(shared) end)
pcall(function() addHost(getgenv()) end)
pcall(function() addHost(getfenv()) end)
addHost(_G)
pcall(function() addHost(rawget(_G, "shared")) end)

for i = 1, #hosts do
	local cached = rawget(hosts[i], key)
	if type(cached) == "table" and cached.ready == true and cached.build == build
		and type(cached.cs) == "function" and type(cached.cm) == "function" then
		for j = 1, #hosts do
			pcall(rawset, hosts[j], key, cached)
		end
		return cached
	end
end

local refFn
pcall(function() refFn = cloneref end)
if type(refFn) ~= "function" then
	for i = 1, #hosts do
		local fn = rawget(hosts[i], "cloneref")
		if type(fn) == "function" then
			refFn = fn
			break
		end
	end
end

local resolver = {
	cr = type(refFn) == "function" and refFn or nil,
	svc = { cache = {}, fallback = {}, invalid = {} },
	build = build,
	ready = false,
}
local caches = setmetatable({}, { __mode = "k" })
local direct = function(value) return value end

function resolver.sv(value)
	return typeof(value) == "Instance"
end

local function valid(value, name)
	if not resolver.sv(value) then
		return false
	end
	local ok, result = pcall(function() return value.ClassName == name or value:IsA(name) end)
	return ok and result == true
end

local function acquire(name, stage, ref)
	if type(name) ~= "string" or name == "" then
		return nil
	end
	local ok, value = pcall(function()
		if stage == 1 then
			return ref(game:FindFirstChild(name) or error("Service lookup returned nil", 0))
		elseif stage == 2 then
			return ref(Instance.new(name) or error("Service lookup returned nil", 0))
		end
		return ref(game:GetService(name) or error("Service lookup returned nil", 0))
	end)
	if ok and valid(value, name) then
		return value
	end
	return nil
end

local function defaultRef()
	return type(resolver.cr) == "function" and resolver.cr or direct
end

function resolver.fs(name)
	return acquire(name, 1, defaultRef())
end

function resolver.ns(name)
	return acquire(name, 2, defaultRef())
end

function resolver.gfs(name)
	return acquire(name, 3, defaultRef())
end

function resolver.cs(name, ref)
	if type(name) ~= "string" or name == "" then
		return nil
	end
	ref = type(ref) == "function" and ref or defaultRef()
	local cache = caches[ref]
	if not cache then
		cache = { values = {}, fallback = {} }
		caches[ref] = cache
	end
	local cached = cache.values[name]
	if valid(cached, name) and not cache.fallback[name] then
		return cached
	end

	local value = acquire(name, 1, ref)
	local stage = 1
	if not value and valid(cached, name) and cache.fallback[name] then
		return cached
	end
	if not value then
		stage = 2
		value = acquire(name, 2, ref)
	end
	if not value then
		stage = 3
		value = acquire(name, 3, ref)
	end
	cache.values[name] = value
	cache.fallback[name] = value ~= nil and stage == 2 or nil
	if ref == defaultRef() then
		resolver.svc.cache[name] = value
		resolver.svc.fallback[name] = cache.fallback[name]
		resolver.svc.invalid[name] = value == nil or nil
	end
	return value
end

function resolver.gs(name)
	return resolver.cs(name)
end

function resolver.cv(value)
	if resolver.sv(value) and type(resolver.cr) == "function" then
		local ok, cloned = pcall(resolver.cr, value)
		if ok and resolver.sv(cloned) then
			return cloned
		end
	end
	return value
end

function resolver.ig(method)
	return method == "FindFirstChild"
		or method == "WaitForChild"
		or method == "FindFirstChildOfClass"
		or method == "FindFirstChildWhichIsA"
		or method == "FindFirstAncestor"
		or method == "FindFirstAncestorOfClass"
		or method == "FindFirstAncestorWhichIsA"
		or method == "GetChildren"
		or method == "GetDescendants"
		or method == "QueryDescendants"
end

local function invoke(service, method, args)
	return table.pack(pcall(function()
		local fn = service[method]
		if type(fn) ~= "function" then
			error(string.format("Service method %s is not callable", tostring(method)), 0)
		end
		return fn(service, table.unpack(args, 1, args.n))
	end))
end

local function hasResult(result)
	if not result[1] then
		return false
	end
	if result.n == 1 then
		return true
	end
	for i = 2, result.n do
		if result[i] ~= nil then
			return true
		end
	end
	return false
end

function resolver.cm(name, method, ...)
	if type(method) ~= "string" then
		error("Service method name must be a string", 2)
	end
	local args = table.pack(...)
	local service = resolver.cs(name)
	local result
	local tried = {}
	if resolver.sv(service) then
		tried[service] = true
		result = invoke(service, method, args)
		if hasResult(result) then
			return table.unpack(result, 2, result.n)
		end
	end

	for stage = 1, 3 do
		local raw = acquire(name, stage, direct)
		if raw and not tried[raw] then
			tried[raw] = true
			local attempt = invoke(raw, method, args)
			if hasResult(attempt) then
				return table.unpack(attempt, 2, attempt.n)
			end
			if not result or not result[1] or attempt[1] then
				result = attempt
			end
		end
	end
	if result then
		if result[1] then
			return table.unpack(result, 2, result.n)
		end
		error(result[2], 2)
	end
	error(string.format("Service %s could not be resolved", tostring(name)), 2)
end

resolver.ready = true
for i = 1, #hosts do
	pcall(rawset, hosts[i], key, resolver)
end

return resolver
