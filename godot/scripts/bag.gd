class_name Bag extends Node
## The player's account: level, coins, skins, missions. The server decides everything about it, this only asks and keeps
## the last answer. Without an account everybody can play, but nothing is earned.

signal changed

const NO_SERVER := "Could not reach the server."
const KINDS := ["hat", "face", "suit"]

## Prices, ranks, titles and missions, the same as in src/sim/.
static var rules: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://baked/wealth.json"))
## All skins. What somebody wears is the place in this list, counted from 1.
var items: Array
## Name of the account, or empty.
var who := ""
var off := false
## Whether the server has answered at least once.
var known := false
## Level, coins and everything else, or empty without an account.
var p := {}
var day := today()
var _place := {}
var _begun := false


func _init(all: Array) -> void:
	items = all
	for n in items.size():
		_place[items[n].id] = n


func _ready() -> void:
	ask("me")


static func today() -> int:
	return int(Time.get_unix_time_from_system()) / 86400


## One question to the server. The answer always is a dictionary, with `error` when something is wrong.
func ask(path: String, body: Variant = null) -> Dictionary:
	var line := HTTPRequest.new()
	line.timeout = 12.0
	add_child(line)
	var head := PackedStringArray(["Content-Type: application/json"])
	# Browsers keep the login themselves and do not let anybody see it
	if Prefs.key and not OS.has_feature("web"):
		head.append("Cookie: gunfire=" + Prefs.key)
	var url := "%s/api/%s" % [Net.address(), path]
	if line.request(url, head, HTTPClient.METHOD_GET if body == null else HTTPClient.METHOD_POST, "" if body == null else JSON.stringify(body)) != OK:
		line.queue_free()
		return {error = NO_SERVER}
	var got: Array = await line.request_completed
	line.queue_free()
	if got[0] != HTTPRequest.RESULT_SUCCESS:
		return {error = NO_SERVER}
	for h: String in got[2]:
		if h.to_lower().begins_with("set-cookie:") and h.contains("gunfire="):
			Prefs.key = h.get_slice("gunfire=", 1).get_slice(";", 0)
			Prefs.save()
	# Another server answers with a page of its own
	var read := JSON.new()
	var m: Variant = read.data if read.parse((got[3] as PackedByteArray).get_string_from_utf8()) == OK else null
	if not m is Dictionary:
		return {error = NO_SERVER}
	known = true
	off = m.get("off", false)
	if m.has("profile"):
		who = m.name if m.name else ""
		p = m.profile if m.profile else {}
		day = int(m.day)
		changed.emit()
	elif off:
		changed.emit()
	return m


## One tap in the inventory or shop.
func act(m: Dictionary) -> Dictionary:
	return await ask("do", m) if who else {error = "Log in first."}


func gear() -> Array:
	return p.gear.map(func(id: Variant) -> int: return _place.get(id, -1) + 1) if p else []


func item(id: String) -> int:
	return _place.get(id, -1)


func have(n: int) -> int:
	return int(p.items.get(items[n].id, 0)) if p else 0


static func slot_of(q: Dictionary) -> int:
	return KINDS.find(q.kind) if q.kind in KINDS else 3 + int(q.gun)


func wearing(n: int) -> bool:
	return not p.is_empty() and p.gear[slot_of(items[n])] == items[n].id


# --- Levels ---


static func xp_for(level: int) -> int:
	return (level - 1) * 300 + (level - 1) * (level - 2) / 2 * 120


static func level_of(xp: float) -> int:
	var l := 1
	while l < 999 and xp >= xp_for(l + 1):
		l += 1
	return l


static func title_of(level: int) -> String:
	var name := ""
	for t: Dictionary in rules.titles:
		if level >= t.level:
			name = t.name
	return name


## Place in the list of titles, which also gives the frame around a badge.
static func place_of(level: int) -> int:
	return rules.titles.reduce(func(n: int, t: Dictionary) -> int: return n + int(level >= t.level), 0) - 1


## Picture and background of the player's badge, as places in their lists.
func badge() -> Array:
	var b: Array = p.badge if p and p.get("badge") else Prefs.badge
	return [clampi(int(b[0]), 0, rules.icons.size() - 1), clampi(int(b[1]), 0, rules.colors.size() - 1)]


static func mastery_for(level: int) -> int:
	return (level - 1) * 150 + (level - 1) * (level - 2) / 2 * 90


static func mastery_of(xp: float) -> int:
	var l := 1
	while l < rules.mastery and xp >= mastery_for(l + 1):
		l += 1
	return l


# --- Choices of the day, the same for everybody ---


const LOW := 0xffffffff


## Skins in the shop, as places in `items`.
func shop(d: int) -> Array[int]:
	var s := [(d * 2654435761) & LOW]
	var roll := func() -> float:
		s[0] = (s[0] + 0x6d2b79f5) & LOW
		var t: int = ((s[0] ^ (s[0] >> 15)) * (1 | s[0])) & LOW
		t = ((t + (((t ^ (t >> 7)) * (61 | t)) & LOW)) & LOW) ^ t
		return (t ^ (t >> 14)) / 4294967296.0
	var ranks := [0, 0, 1, 2, 3, 4 if roll.call() < 0.25 else 2]
	var out: Array[int] = []
	for rank: int in ranks:
		var free: Array[int] = []
		for n in items.size():
			if items[n].rank == rank and not items[n].get("earn") and not n in out:
				free.append(n)
		out.append(free[mini(free.size() - 1, int(roll.call() * free.size()))])
	return out


static func missions(d: int) -> Array:
	var out := []
	for n in 3:
		var h := (((d * 3 + n) ^ 0x5bd1e995) * 0x9e3779b1) & LOW
		h ^= h >> 15
		h = (h * 0x85ebca6b) & LOW
		h ^= h >> 13
		var list: Array = rules.pool[n]
		out.append(list[h % list.size()])
	return out


func done(n: int) -> int:
	return int(p.daily.have[n]) if p and int(p.daily.day) == day else 0


func missions_left() -> int:
	var all := missions(day)
	return range(3).filter(func(n: int) -> bool: return done(n) < all[n].need).size()


# --- Matches against bots ---


## The server notes the start, and pays once at the end.
func begin() -> void:
	_begun = who != ""
	if _begun:
		_begun = not (await ask("bots", {})).has("error")


func finish(tally: Dictionary) -> Dictionary:
	if not who or not _begun:
		return {}
	_begun = false
	for n in 3:
		var m := await ask("bots", {end = tally})
		if m.get("error") != NO_SERVER:
			return m
		await get_tree().create_timer(1.5 * (n + 1)).timeout
	return {error = NO_SERVER}
