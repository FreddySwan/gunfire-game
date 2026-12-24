class_name Prefs extends RefCounted
## What the player chose, kept on the device.

const FILE := "user://prefs.cfg"

static var name := ""
static var map := "valley"
## 0 easy, 1 normal, 2 hard.
static var level := 1
## 0 Raiders, 1 Wardens.
static var side := 0
static var kind := 0
static var arm := 0
static var lang := "uk"
static var sens := 1.0
static var auto := true
static var first := false
static var music := 0.7
static var effects := 0.8
static var rate := true
## Step of the sharpness, or -1 for a picture that adapts by itself.
static var sharp := -1
## Picture and colour of the badge, for whoever has no account.
static var badge := [0, 0]
static var token := ""
## The login of the account. Browsers keep it themselves.
static var key := ""

const KEYS := ["name", "map", "level", "side", "kind", "arm", "lang", "sens", "auto", "first", "music", "effects", "rate", "sharp", "badge", "token", "key"]


static func read() -> void:
	lang = "uk" if OS.get_locale_language() in ["uk", "ru", "be"] else "en"
	var f := ConfigFile.new()
	if f.load(FILE) != OK:
		return
	var me := new()
	for k: String in KEYS:
		if f.has_section_key("prefs", k) and typeof(f.get_value("prefs", k)) == typeof(me.get(k)):
			me.set(k, f.get_value("prefs", k))


static func save() -> void:
	var f := ConfigFile.new()
	var me := new()
	for k: String in KEYS:
		f.set_value("prefs", k, me.get(k))
	f.save(FILE)
