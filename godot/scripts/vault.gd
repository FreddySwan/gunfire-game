class_name Vault extends RefCounted
## The pages of the main menu that belong to an account: login, inventory, shop, cases and missions.
## Also what a match has brought.

const KIND := {hat = "Headgear", face = "Face", suit = "Suit"}
const TEXT := {"ko": "Knock out {n} players", "goals": "Take {n} points", "win": "Win matches: {n}", "match": "Finish {n} matches", "mins": "Play for {n} minutes", "streak": "Knock out {n} in one match", "class": "Play for {n} minutes as {c}"}
const SIGN := {ko = "badge_bullet", goals = "badge_beacon", win = "badge_trophy", match = "badge_shield", mins = "badge_moon", streak = "badge_flame"}
const TILE := Vector2(158, 152)
const MEDALS := [["First win", "Win a match", "star", 1, "won"], ["Marksman", "Knock out 100 players", "flame", 100, "ko"], ["Storm", "Knock out 1000 players", "rocket", 1000, "ko"], ["On target", "Take 25 points", "beacon", 25, "goals"],
	["One-person army", "Knock out 15 players in one match", "bolt", 15, "best"], ["On a roll", "Win 5 matches in a row", "crown", 5, "bestRow"], ["Long service", "Finish 50 matches", "moon", 50, "played"], ["Collector", "Own 20 different skins", "gem", 20, "items"]]

var home: Home
var bag: Bag
var sounds := Sounds.new()
var _tab := "gun"
var _fresh := true
## Side that clothes are shown on.
var _side := 0
## Counts pages, so that an answer that comes too late does not open an old one.
var _turn := 0


func _init(h: Home, b: Bag) -> void:
	home = h
	bag = b
	home.add_child(sounds)


static func _t(text: String, with := {}) -> String:
	return TranslationServer.translate(text).format(with)


func _what(q: Dictionary) -> String:
	return _t(home.rules.guns[int(q.gun)].name if q.kind == "gun" else KIND[q.kind])


func _page(title: String, inside: Control, back_to := Callable(), wide := 0.0) -> void:
	_turn += 1
	home._sheet(_t(title), inside, back_to if back_to.is_valid() else home.front, coins(int(bag.p.coins)) if bag.p and not wide else null, wide)


static func coins(n: int, plus := "", size := 19) -> Control:
	var row := Ui.row(6)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_child(Ui.drawn(Vector2(size, size), func(c: Control) -> void: Ui.coin(c, c.size / 2.0, size)))
	row.add_child(Ui.label(plus + str(n), size, Ui.AMBER))
	return row


static func _bar(k: float, tall := 8.0) -> Control:
	var c := Ui.drawn(Vector2(60, tall), func(q: Control) -> void:
		q.draw_rect(Rect2(Vector2.ZERO, q.size), Color(0, 0, 0, 0.38))
		q.draw_rect(Rect2(0, 0, q.size.x * clampf(k, 0.0, 1.0), q.size.y), Ui.AMBER))
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return c


## Tiles side by side over the whole width of the page.
func _grid(all: Array, wide := TILE.x) -> Container:
	var g := GridContainer.new()
	g.columns = maxi(2, int((minf(1120.0, home.get_viewport().get_visible_rect().size.x - 32.0) + 10.0) / (wide + 10.0)))
	g.add_theme_constant_override("h_separation", 10)
	g.add_theme_constant_override("v_separation", 10)
	for q: Control in all:
		q.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		g.add_child(q)
	for k in g.columns - all.size():
		var gap := Control.new()
		gap.custom_minimum_size.x = wide
		gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		g.add_child(gap)
	return g


static func _split(left: Control, right: Control) -> Control:
	var row := Ui.row()
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(left)
	right.size_flags_vertical = Control.SIZE_SHRINK_END
	row.add_child(right)
	return row


static func _h3(text: String) -> Label:
	return Ui.label(_t(text), 21, Ui.PAPER, true)


## The card behind a picture, glowing at its foot in the colour of the rank.
static func _glow(on: Control, ink: Color) -> void:
	var s := on.size
	var low := Ui.CARD.lerp(ink, 0.55)
	on.draw_rect(Rect2(Vector2.ZERO, s), Ui.CARD)
	on.draw_polygon(PackedVector2Array([Vector2(0, s.y * 0.42), Vector2(s.x, s.y * 0.42), Vector2(s.x, s.y - 5), Vector2(0, s.y - 5)]), PackedColorArray([Ui.CARD, Ui.CARD, low, low]))
	on.draw_rect(Rect2(0, s.y - 5, s.x, 5), ink)


## A skin with its picture and the colour of its rank. `note` stands in the corner, `price` under the name.
func _tile(n: int, run := Callable(), note := "", price := 0, secret := false) -> Button:
	var q: Dictionary = bag.items[n]
	var ink := Color(Bag.rules.ranks[int(q.rank)].color)
	var b := Ui.button("", run if run.is_valid() else func() -> void: pass, false, int(TILE.y))
	Ui.tint(b, Ui.CARD, Color.WHITE)
	b.custom_minimum_size.x = TILE.x
	if not run.is_valid():
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var photo := Thumbs.skin(n)
	var what := _what(q)
	b.draw.connect(func() -> void:
		_glow(b, ink)
		if secret:
			Ui.star(b, Vector2(b.size.x / 2.0, 52), 62, Color("fff2b0"))
			Ui.words(b, _t("Legendary"), Rect2(6, 98, b.size.x - 12, 18), 15, Color.WHITE)
			return
		b.draw_texture_rect(photo, Rect2(b.size.x / 2.0 - 72, 2, 144, 90), false)
		var y := Ui.words(b, _t(q.name), Rect2(6, 92, b.size.x - 12, 18), 15, Color.WHITE)
		y = Ui.words(b, what, Rect2(6, y, b.size.x - 12, 16), 13, Color(Ui.PAPER, 0.85))
		if price:
			_price(b, Vector2(b.size.x / 2.0, y + 8), price)
		if note:
			Ui.words(b, note, Rect2(8, 6, b.size.x - 16, 20), 17, Ui.AMBER, true, HORIZONTAL_ALIGNMENT_RIGHT))
	return b


static func _price(on: CanvasItem, mid: Vector2, n: int) -> void:
	var long := Ui.rubik.get_string_size(str(n), HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x
	Ui.coin(on, mid - Vector2(long / 2.0 + 3, 0), 15)
	on.draw_string(Ui.rubik, mid + Vector2(-long / 2.0 + 9, 6), str(n), HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Ui.AMBER)


## The box of one kind of skins, with a price or how many there are.
func _box(c: int, below: String, price: int, run: Callable) -> Button:
	var q: Dictionary = Bag.rules.cases[c]
	var b := Ui.button("", run, false, 146)
	Ui.tint(b, Ui.CARD, Color.WHITE)
	b.custom_minimum_size.x = TILE.x
	b.draw.connect(func() -> void:
		_glow(b, Color("6f7a5c"))
		Thumbs.crate(b, c, Rect2(b.size.x / 2.0 - 75, 4, 150, 94))
		var y := Ui.words(b, _t(q.name), Rect2(6, 97, b.size.x - 12, 18), 15, Color.WHITE)
		if price:
			_price(b, Vector2(b.size.x / 2.0, y + 9), price)
		else:
			Ui.words(b, below, Rect2(6, y, b.size.x - 12, 16), 14, Color(Ui.PAPER, 0.85)))
	return b


## Without an account there is nothing to show but the way to one.
func _gate(into: Container, why := "Your level, coins and skins are kept in an account.") -> bool:
	if bag.p:
		return false
	var row := Ui.row(14)
	var l := Ui.note(_t(Bag.NO_SERVER) if not bag.known else _t("Accounts are not set up on this server yet.") if bag.off else _t(why), 17)
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(l)
	if bag.known and not bag.off:
		row.add_child(Ui.button(_t("Log in"), account, true, 52))
	into.add_child(Ui.panel(row, 12, Ui.DARK, false))
	return true


func _tap(m: Dictionary, sound := "") -> Dictionary:
	var r := await bag.act(m)
	if r.get("error"):
		home.toast(_t(r.error))
		sounds.own("empty")
	elif sound:
		sounds.own(sound)
	return r


# --- Account ---


func account() -> void:
	if bag.who:
		profile()
		return
	var all := Ui.column(11)
	all.add_child(Ui.seg(["New account", "I have one"], int(not _fresh), func(n: int) -> void:
		_fresh = n == 0
		account()))
	var name := Ui.field("Name", Prefs.name)
	var word := Ui.field("Password", "", 200)
	word.secret = true
	for q: Array in [["Name", name], ["Password", word]]:
		all.add_child(Ui.label(_t(q[0]), 15))
		all.add_child(q[1])
	if _fresh:
		all.add_child(Ui.note(_t("At least 8 characters. There is no way to recover it yet, so write it down."), 15))
	var go := Ui.button(_t("Create account" if _fresh else "Log in"), func() -> void: pass, true, 58)
	go.pressed.connect(func() -> void:
		go.disabled = true
		var turn := _turn
		var m := await bag.ask("signup" if _fresh else "login", {name = name.text.strip_edges(), password = word.text, look = [0, 0, 0, 0]})
		if turn != _turn:
			return
		go.disabled = false
		if bag.who:
			Prefs.name = bag.who
			Prefs.save()
			home.front()
			home.toast(_t("Hi, {n}! This device will remember you.", {n = bag.who}))
		else:
			home.toast(_t(m.get("error", Bag.NO_SERVER))))
	all.add_child(go)
	_page("Account", all, Callable(), 560.0)


## The own page: badge, name, level, how the matches went, medals.
func profile() -> void:
	var p := bag.p
	var all := Ui.column(13)
	_gate(all, "Log in to earn levels, coins and skins for your matches.")
	var level := Bag.level_of(p.xp) if p else 1
	var place := Bag.place_of(level)
	var mine := bag.badge()
	var top := Ui.row(24)
	var who := Ui.row(18)
	who.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	who.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	who.add_child(Ui.badge_box(112, Bag.rules.icons[mine[0]].id, Color(Bag.rules.colors[mine[1]]), place, level if p else 0, home._face))
	var text := Ui.column(5)
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if bag.who:
		text.add_child(Ui.label(bag.who, 24, Ui.PAPER, true))
	else:
		var name := Ui.field("Your name", Prefs.name, 14, 44)
		name.text_changed.connect(func(v: String) -> void:
			Prefs.name = v.strip_edges()
			Prefs.save())
		text.add_child(name)
	text.add_child(Ui.label(_t(Bag.title_of(level)), 17, Ui.TITLES[place]))
	if p:
		var a := Bag.xp_for(level)
		var b := Bag.xp_for(level + 1)
		text.add_child(_bar((p.xp - a) / float(b - a), 10.0))
		text.add_child(Ui.label("%d / %d · %s" % [p.xp - a, b - a, _t("Next title at level {n}", {n = int(Bag.rules.titles[place + 1].level)}) if place + 1 < Bag.rules.titles.size() else _t("Highest title")], 14, Color(Ui.PAPER, 0.85)))
		var out := Ui.link(_t("Log out"), func() -> void:
			await bag.ask("logout", {})
			home.front())
		out.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		text.add_child(out)
	who.add_child(text)
	top.add_child(who)
	var badges := Ui.column(8)
	badges.add_child(_h3("Badge"))
	var icons := GridContainer.new()
	icons.columns = 8
	for k in ["h_separation", "v_separation"]:
		icons.add_theme_constant_override(k, 6)
	for n in Bag.rules.icons.size():
		var q: Dictionary = Bag.rules.icons[n]
		var shut: bool = q.level > level
		var b := _plain(56, func() -> void:
			if shut:
				home.toast(_t("Opens at level {n}", {n = int(q.level)}))
			else:
				_badge([n, mine[1]]))
		b.draw.connect(func() -> void:
			if n == mine[0]:
				b.draw_texture_rect_region(Ui.sheet, Rect2(0, 0, 56, 56), Rect2(512, 0, 128, 128), Color.WHITE)
			Ui.badge(b, Rect2(4, 4, 48, 48), q.id, Color(Bag.rules.colors[mine[1]]), 0, 0, home._face, shut)
			if shut:
				Ui.words(b, str(int(q.level)), Rect2(0, 37, 56, 14), 13, Color.WHITE))
		icons.add_child(b)
	badges.add_child(icons)
	var colors := Ui.row(8)
	for n in Bag.rules.colors.size():
		var b := _plain(38, func() -> void: _badge([mine[0], n]))
		b.draw.connect(func() -> void: Ui.circle(b, Vector2(19, 19), 17, Color(Bag.rules.colors[n]), Color(1, 1, 1, 1.0 if n == mine[1] else 0.3), 2.4))
		colors.add_child(b)
	badges.add_child(colors)
	top.add_child(badges)
	all.add_child(top)
	if p:
		var row := Ui.row(8)
		for q: Array in [["Matches", str(int(p.played))], ["Wins", "%d%%" % roundi(100.0 * p.won / maxf(1.0, p.played))], ["Knockouts", str(int(p.ko))], ["KO per loss", "%.1f" % (p.ko / maxf(1.0, p.out))], ["Best match", str(int(p.best))], ["Points taken", str(int(p.goals))], ["Wins in a row", str(int(p.row))]]:
			var c := Ui.drawn(Vector2(60, 66), func(on: Control) -> void:
				on.draw_rect(Rect2(Vector2.ZERO, on.size), Ui.DARK)
				Ui.words(on, q[1], Rect2(4, 8, on.size.x - 8, 30), 25, Ui.AMBER, true)
				Ui.words(on, _t(q[0]), Rect2(5, 41, on.size.x - 10, 18), 14, Ui.PAPER))
			c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			row.add_child(c)
		all.add_child(row)
		if p.recent:
			all.add_child(_h3("Last matches"))
			var last := HFlowContainer.new()
			last.add_theme_constant_override("h_separation", 7)
			for q: Array in p.recent:
				last.add_child(Ui.drawn(Vector2(86, 48), func(on: Control) -> void:
					Ui.box(on, Rect2(Vector2.ZERO, on.size), Color("4d6a35") if q[0] else Color("6f3420"))
					Ui.words(on, _t("Win" if q[0] else "Loss"), Rect2(4, 6, 78, 18), 15, Color.WHITE)
					Ui.words(on, "%d / %d" % [q[1], q[2]], Rect2(4, 26, 78, 16), 14, Ui.PAPER)))
			all.add_child(last)
	all.add_child(_h3("Medals"))
	var medals := []
	for m: Array in MEDALS:
		var have := 0 if not p else mini(m[3], p.items.size() if m[4] == "items" else int(p[m[4]]))
		var row := Ui.row(12)
		row.add_child(Ui.badge_box(44, m[2], Color(Bag.rules.colors[2 if have >= m[3] else 7])))
		var c := Ui.column(2)
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		c.add_child(_short(_t(m[0]), 16))
		c.add_child(_short(_t(m[1]), 13, Color(Ui.PAPER, 0.85)))
		c.add_child(_bar(have / float(m[3]), 5.0))
		row.add_child(c)
		row.add_child(Ui.label("%d/%d" % [have, m[3]], 14))
		medals.append(Ui.panel(row, 10, Color("4a3f17") if have >= m[3] else Ui.DARK, false))
	all.add_child(_grid(medals, 330.0))
	_page("Profile", all)


## Text that is cut off instead of pushing others away.
static func _short(text: String, size: int, color := Ui.PAPER) -> Label:
	var l := Ui.label(text, size, color)
	l.clip_text = true
	return l


## A button that shows nothing but what is drawn on it.
static func _plain(size: float, run: Callable) -> Button:
	var b := Ui.button("", run, false, int(size))
	Ui.tint(b, Color(1, 1, 1, 0), Color.WHITE)
	b.custom_minimum_size.x = size
	return b


func _badge(b: Array) -> void:
	if bag.p:
		var turn := _turn
		await _tap({a = "badge", badge = b})
		if turn != _turn:
			return
	Prefs.badge = b
	Prefs.save()
	profile()


# --- Inventory and shop ---


func _wait_for_pictures(title: String) -> bool:
	if Thumbs._skins:
		return true
	var all := Ui.column()
	all.add_child(Ui.label(_t("Loading") + "…", 24, Ui.AMBER))
	_page(title, all)
	var turn := _turn
	await home.get_tree().process_frame
	await home.get_tree().process_frame
	await Thumbs.skins(home, home.kit, home.rules)
	return turn == _turn


func inventory() -> void:
	if not await _wait_for_pictures("Inventory"):
		return
	var all := Ui.column(12)
	if not _gate(all):
		var tabs := Ui.seg(["Weapons", "Character", "Cases"], ["gun", "wear", "case"].find(_tab), func(n: int) -> void:
			_tab = ["gun", "wear", "case"][n]
			inventory())
		tabs.custom_minimum_size.x = 460
		tabs.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
		all.add_child(tabs)
		if _tab == "case":
			all.add_child(_grid(range(3).map(func(c: int) -> Control: return _box(c, _t("You have {n}", {n = int(bag.p.cases[c])}), 0, func() -> void: open_case(c, inventory)))))
		else:
			var mine := range(bag.items.size()).filter(func(n: int) -> bool: return bag.have(n) > 0 and (bag.items[n].kind == "gun") == (_tab == "gun"))
			mine.sort_custom(func(a: int, b: int) -> bool:
				if bag.wearing(a) != bag.wearing(b):
					return bag.wearing(a)
				return bag.items[a].rank > bag.items[b].rank if bag.items[a].rank != bag.items[b].rank else a < b)
			if mine.is_empty():
				all.add_child(Ui.note(_t("Nothing here yet. Finish matches, open cases or visit the shop."), 17))
			else:
				all.add_child(_grid(mine.map(func(n: int) -> Control: return _tile(n, func() -> void: _detail(n, "own"), ("×%d " % bag.have(n) if bag.have(n) > 1 else "") + ("✓" if bag.wearing(n) else "")))))
	_page("Inventory", all)


func shop() -> void:
	if not await _wait_for_pictures("Shop"):
		return
	var all := Ui.column(11)
	_gate(all)
	all.add_child(_h3("Cases"))
	all.add_child(_grid(range(3).map(func(c: int) -> Control: return _box(c, "", int(Bag.rules.price), func() -> void: open_case(c, shop)))))
	var left := maxi(1, ceili((bag.day + 1) * 24.0 - Time.get_unix_time_from_system() / 3600.0))
	all.add_child(_split(_h3("Skins of the day"), Ui.label(_t("New skins in {h} h", {h = left}), 16)))
	all.add_child(_grid(bag.shop(bag.day).map(func(n: int) -> Control: return _tile(n, func() -> void: _detail(n, "buy"), "✓" if bag.have(n) else "", int(Bag.rules.ranks[int(bag.items[n].rank)].price)))))
	all.add_child(Ui.note(_t("Coins only come from playing. Nothing here costs real money."), 15))
	_page("Shop", all)


## One skin up close, to turn around, with everything that can be done to it: `how` is own, buy, or look when it is only shown.
func _detail(n: int, how: String, sure := false) -> void:
	var q: Dictionary = bag.items[n]
	var rank: Dictionary = Bag.rules.ranks[int(q.rank)]
	var ink := Color(rank.color)
	var facts := Ui.column(9)
	var chip := Ui.label(_t(rank.name), 15, Ui.BLACK)
	chip.add_theme_stylebox_override("normal", Ui.plate(ink, 3, 5))
	chip.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	facts.add_child(chip)
	var name := _middle(Ui.label(_t(q.name), 27, Ui.PAPER, true))
	name.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	facts.add_child(name)
	facts.add_child(_middle(Ui.label(_what(q) + (" · " + _t("Earned with mastery") if q.get("earn") else " · " + _t("You have {n}", {n = bag.have(n)}) if bag.have(n) else ""), 16)))
	if q.kind != "gun":
		facts.add_child(Ui.seg(["Raider", "Warden"], _side, func(k: int) -> void:
			_side = k
			_detail(n, how, sure)))
	var close := func() -> void:
		home.drop()
		if how == "own":
			inventory()
	if how == "buy":
		var b := Ui.button(_t("Buy for {n}", {n = int(rank.price)}), func() -> void: pass, true, 58)
		b.disabled = not bag.p or bag.p.coins < rank.price
		b.pressed.connect(func() -> void:
			b.disabled = true
			var turn := _turn
			var r := await _tap({a = "buy", id = q.id}, "crate")
			if turn != _turn:
				return
			if r.get("error"):
				b.disabled = false
				return
			home.toast(_t("{n} is yours", {n = _t(q.name)}))
			_tab = "gun" if q.kind == "gun" else "wear"
			await inventory()
			_detail(n, "own"))
		facts.add_child(b)
	elif how == "own" and bag.have(n):
		facts.add_child(Ui.button(_t("Take off" if bag.wearing(n) else "Equip"), func() -> void:
			var turn := _turn
			await _tap({a = "off" if bag.wearing(n) else "wear", id = q.id}, "in1")
			home._dress()
			if turn == _turn:
				close.call(), true, 58))
		if not q.get("earn"):
			# Selling cannot be undone, so it takes a second tap
			facts.add_child(Ui.button(_t("Really sell?") if sure else _t("Sell for {n}", {n = int(rank.price) / 4}), func() -> void:
				if not sure:
					_detail(n, how, true)
					return
				var turn := _turn
				await _tap({a = "sell", id = q.id}, "coin")
				home._dress()
				if turn == _turn:
					close.call(), false, 48))
	facts.add_child(Ui.button(_t("Close"), close, true, 54) if how == "look" else Ui.link(_t("Close"), close))
	_look(q.kind, int(q.gun), n + 1, ink, facts)


## Something in 3D over the whole screen, with a card at its side.
func _look(kind: String, n: int, skin: int, ink: Color, facts: Control) -> void:
	# The same thing with another card stays turned as it is
	var again: bool = home._over != null and home._over.get_meta("skin", -1) == skin and kind != "crate"
	var root := Control.new()
	Ui.full(root)
	var size := home.get_viewport().get_visible_rect().size
	var edge := home._edge()
	var wide := minf(330.0, size.x * 0.36)
	var room := Control.new()
	root.add_child(Ui.full(room))
	room.offset_left = edge
	room.offset_right = -edge - wide - 12
	room.offset_top = 8
	room.offset_bottom = -8
	room.mouse_default_cursor_shape = Control.CURSOR_DRAG
	var hint := _middle(Ui.label(_t("Drag to turn, pinch to come closer" if OS.has_feature("mobile") or DisplayServer.is_touchscreen_available() else "Drag to turn, scroll to come closer"), 14, Color(Ui.PAPER, 0.7)))
	room.add_child(hint)
	hint.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	var side := Ui.column()
	side.alignment = BoxContainer.ALIGNMENT_CENTER
	root.add_child(side)
	side.set_anchors_preset(Control.PRESET_RIGHT_WIDE)
	side.offset_left = -edge - wide
	side.offset_right = -edge
	side.offset_top = 10
	side.offset_bottom = -10
	var card := MarginContainer.new()
	for k: String in ["left", "right", "top"]:
		card.add_theme_constant_override("margin_" + k, 16)
	card.add_theme_constant_override("margin_bottom", 20)
	card.add_child(facts)
	card.draw.connect(func() -> void: _glow(card, ink))
	side.add_child(card)
	var from := [home.preview.yaw, home.preview.pitch, home.preview.zoom, home.preview.pan, home.preview._touched]
	home.over(root)
	root.set_meta("skin", skin)
	home._back.texture = Preview.glow(ink)
	await home.get_tree().process_frame
	if not is_instance_valid(root) or root.is_queued_for_deletion():
		return
	home.preview.open(kind, n, skin, room, _side, bag.gear())
	if again:
		var v := home.preview
		v.yaw = from[0]
		v.pitch = from[1]
		v.zoom = from[2]
		v.pan = from[3]
		v._touched = from[4]


static func _middle(l: Label) -> Label:
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l


# --- Cases ---


func open_case(c: int, back_to: Callable) -> void:
	var have := int(bag.p.cases[c]) if bag.p else 0
	var all := Ui.column(10)
	var top := Ui.row(24)
	var pic := _plain(150, func() -> void:
		var facts := Ui.column(9)
		facts.add_child(_middle(Ui.label(_t(Bag.rules.cases[c].name), 25, Ui.PAPER, true)))
		facts.add_child(_middle(Ui.label(_t("You have {n}", {n = have}), 16)))
		facts.add_child(Ui.button(_t("Close"), home.drop, true, 54))
		_look("crate", c, 0, Color("6f7a5c"), facts))
	pic.custom_minimum_size = Vector2(216, 130)
	pic.draw.connect(func() -> void: Thumbs.crate(pic, c, Rect2(4, 0, 208, 130)))
	top.add_child(pic)
	var side := Ui.column(7)
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	side.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	side.add_child(Ui.label(_t("You have {n}", {n = have}), 18))
	var odds := HFlowContainer.new()
	odds.add_theme_constant_override("h_separation", 14)
	for r: Dictionary in Bag.rules.ranks:
		var one := Ui.row(6)
		one.add_child(Ui.drawn(Vector2(13, 13), func(q: Control) -> void: Ui.box(q, Rect2(0, 0, 13, 13), Color(r.color))))
		one.add_child(Ui.label("%s %d%%" % [_t(r.name), r.odds], 15))
		odds.add_child(one)
	side.add_child(odds)
	var go := Ui.button(_t("Open case") if have else _t("Buy for {n}", {n = int(Bag.rules.price)}), func() -> void: pass, true, 58)
	go.custom_minimum_size.x = 260
	go.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	go.disabled = not bag.p or (not have and bag.p.coins < Bag.rules.price)
	go.pressed.connect(func() -> void:
		go.disabled = true
		var turn := _turn
		var r := await _tap({a = "open" if have else "case", c = c}, "crate" if have else "ammo")
		if turn != _turn:
			return
		if r.get("got"):
			_spin(c, bag.item(r.got), back_to)
		else:
			open_case(c, back_to))
	side.add_child(go)
	top.add_child(side)
	all.add_child(top)
	var inside := range(bag.items.size()).filter(func(n: int) -> bool: return bag.items[n].case == c)
	inside.sort_custom(func(a: int, b: int) -> bool: return bag.items[a].rank < bag.items[b].rank if bag.items[a].rank != bag.items[b].rank else a < b)
	all.add_child(_grid(inside.map(func(n: int) -> Control: return _tile(n, func() -> void: _detail(n, "look")))))
	_page(Bag.rules.cases[c].name, all, back_to)


## The strip races past and slows down on the skin that was already drawn. A tap skips the wait.
func _spin(c: int, won: int, back_to: Callable) -> void:
	const STOP := 40
	var all := Ui.column(16)
	var gap := Control.new()
	gap.custom_minimum_size.y = maxf(0.0, home.get_viewport().get_visible_rect().size.y * 0.5 - 200.0)
	all.add_child(gap)
	var window := Control.new()
	window.clip_contents = true
	window.custom_minimum_size = Vector2(0, TILE.y + 24)
	window.draw.connect(func() -> void: window.draw_rect(Rect2(Vector2.ZERO, window.size), Color(0, 0, 0, 0.28)))
	var strip := Control.new()
	strip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	window.add_child(strip)
	var pool := range(bag.items.size()).filter(func(n: int) -> bool: return bag.items[n].case == c)
	var step := TILE.x + 10.0
	for k in STOP + 5:
		var n: int = won if k == STOP else pool.pick_random()
		# Rare things pass by as rarely as they are drawn
		while k != STOP and randf() * 50.0 > Bag.rules.ranks[int(bag.items[n].rank)].odds:
			n = pool.pick_random()
		# Legendary ones stay a surprise until the strip has stopped
		var t := _tile(n, Callable(), "", 0, bag.items[n].rank >= 4)
		t.position = Vector2(k * step, 12)
		t.size = TILE
		strip.add_child(t)
	var mark := Control.new()
	Ui.full(mark)
	mark.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mark.draw.connect(func() -> void:
		var far := mark.size.x * 0.12
		var solid := Ui.PAGE
		var clear := Color(Ui.PAGE, 0.0)
		for x: float in [0.0, mark.size.x]:
			var to := far if x == 0.0 else x - far
			mark.draw_polygon(PackedVector2Array([Vector2(x, 0), Vector2(to, 0), Vector2(to, mark.size.y), Vector2(x, mark.size.y)]), PackedColorArray([solid, clear, clear, solid]))
		mark.draw_rect(Rect2(mark.size.x / 2.0 - 1.5, 0, 3, mark.size.y), Ui.AMBER))
	window.add_child(mark)
	all.add_child(window)
	all.add_child(_middle(Ui.label(_t("Tap to skip"), 15, Color(Ui.PAPER, 0.75))))
	_page(Bag.rules.cases[c].name, all, back_to)
	var turn := _turn
	await home.get_tree().process_frame
	if turn != _turn:
		return
	var end := STOP * step + TILE.x / 2.0 - window.size.x / 2.0
	var last := [-1, 0]
	var move := home.create_tween()
	window.gui_input.connect(func(e: InputEvent) -> void:
		if e is InputEventMouseButton and e.pressed and move.is_valid():
			move.custom_step(9.0))
	move.tween_method(func(x: float) -> void:
		if not is_instance_valid(strip):
			return
		strip.position.x = -x
		var at := int((x + window.size.x / 2.0) / step)
		if at != last[0]:
			last[0] = at
			if Time.get_ticks_msec() - last[1] > 38:
				last[1] = Time.get_ticks_msec()
				sounds.own("reel", 0.6), step, end + randf_range(-0.36, 0.36) * TILE.x, 5.4).set_trans(Tween.TRANS_QUART).set_ease(Tween.EASE_OUT)
	await move.finished
	await home.get_tree().create_timer(0.5).timeout
	if turn != _turn:
		return
	_won(c, won, back_to)


## What was in the box, turning in front of rays of its colour.
func _won(c: int, won: int, back_to: Callable) -> void:
	var q: Dictionary = bag.items[won]
	var rank: Dictionary = Bag.rules.ranks[int(q.rank)]
	sounds.own("win" if q.rank >= 4 else "lucky" if q.rank >= 3 else "crate")
	open_case(c, back_to)
	_side = Prefs.side
	var facts := Ui.column(9)
	var chip := Ui.label(_t(rank.name), 15, Ui.BLACK)
	chip.add_theme_stylebox_override("normal", Ui.plate(Color(rank.color), 3, 5))
	chip.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	facts.add_child(chip)
	var name := _middle(Ui.label(_t(q.name), 28, Ui.PAPER, true))
	name.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	facts.add_child(name)
	facts.add_child(_middle(Ui.label(_what(q) + (" · " + _t("New!") if bag.have(won) < 2 else ""), 16, Ui.AMBER if bag.have(won) < 2 else Ui.PAPER)))
	facts.add_child(Ui.button(_t("Equip"), func() -> void:
		await _tap({a = "wear", id = q.id}, "in1")
		home._dress()
		_tab = "gun" if q.kind == "gun" else "wear"
		inventory(), true, 58))
	var more := int(bag.p.cases[c]) if bag.p else 0
	if more:
		facts.add_child(Ui.button(_t("Open another ({n})", {n = more}), home.drop, false, 50))
	facts.add_child(Ui.button(_t("Done"), back_to, false, 50))
	await _look(q.kind, int(q.gun), won + 1, Color(rank.color), facts)
	if home._over:
		_burst(home._over, Color(rank.color), 14 + int(q.rank) * 12)


## Pieces of paper that fly apart.
func _burst(on: Control, ink: Color, count: int) -> void:
	var c := Control.new()
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	on.add_child(Ui.full(c))
	var bits := range(count).map(func(k: int) -> Array: return [Vector2.from_angle(randf() * TAU) * randf_range(110, 380), randf_range(-9, 9), ink if k % 3 else Color.WHITE])
	var now := [0.0]
	var mid := (home.preview.room.get_global_rect().get_center()) if home.preview.room else on.size / 2.0
	c.draw.connect(func() -> void:
		var k: float = now[0]
		for b: Array in bits:
			c.draw_set_transform(mid + b[0] * (1.0 - pow(1.0 - k, 3.0)) + Vector2(0, 150.0 * k * k), b[1] * k)
			Ui.box(c, Rect2(-5, -7, 10, 14), Color(b[2], minf(1.0, (1.0 - k) * 2.5))))
	var go := c.create_tween()
	go.tween_method(func(k: float) -> void:
		now[0] = k
		c.queue_redraw(), 0.0, 1.0, 1.6)
	go.tween_callback(c.queue_free)


# --- Missions ---


static func mission_text(q: Dictionary, rules: Rules) -> String:
	return _t(TEXT[q.goal], {n = int(q.need), c = _t(rules.classes[int(q.get("cls", 0))].name)})


## One mission with what it pays. `small` leaves the pay out.
static func mission(q: Dictionary, now: int, rules: Rules, small := false) -> Control:
	var done := now >= int(q.need)
	var size := 28 if small else 40
	var row := Ui.row(12)
	if q.has("cls"):
		var icon := Menu._sign("class%d" % q.cls, size)
		icon.modulate = Ui.AMBER
		row.add_child(icon)
	else:
		row.add_child(Ui.badge_box(size, SIGN[q.goal].trim_prefix("badge_"), Color(Bag.rules.colors[4 if done else 5])))
	var text := Ui.column(6)
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	text.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var say := Ui.label(mission_text(q, rules), 15 if small else 16)
	say.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	text.add_child(say)
	text.add_child(_bar(now / float(q.need), 7.0))
	if not small:
		var pay := Ui.row(16)
		pay.add_child(Ui.label(_t("+{n} XP", {n = int(q.xp)}), 15, Ui.AMBER))
		pay.add_child(coins(int(q.coins), "", 16))
		text.add_child(pay)
	row.add_child(text)
	row.add_child(Ui.label("✓" if done else "%d/%d" % [now, q.need], 18, Ui.AMBER, true))
	var box := Ui.panel(row, 11, Color("4a3f17") if done else Ui.CARD, false)
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.draw.connect(func() -> void: box.draw_rect(Rect2(0, 0, 4, box.size.y), Ui.AMBER if done else Ui.PLATE))
	return box


func progress() -> void:
	if not await _wait_for_pictures("Progress"):
		return
	var all := Ui.column(11)
	_gate(all, "Log in to earn levels, coins and skins for your matches.")
	all.add_child(_split(_h3("Missions of the day"), Ui.label(_t("New ones in {n} h", {n = 24 - int(Time.get_datetime_dict_from_system(true).hour)}), 15)))
	var list := Bag.missions(bag.day)
	var three := Ui.row(8)
	for n in 3:
		three.add_child(mission(list[n], mini(int(list[n].need), bag.done(n)), home.rules))
	all.add_child(three)
	all.add_child(_h3("Next levels"))
	all.add_child(_road())
	all.add_child(_h3("Class mastery"))
	all.add_child(Ui.note(_t("Play a class to raise it. Every level brings coins, and some bring a skin for its weapon."), 15))
	all.add_child(_grid(range(5).map(_master), 400.0))
	_page("Progress", all)


## The next ten levels with everything they bring.
func _road() -> Control:
	var now := Bag.level_of(bag.p.xp) if bag.p else 1
	var row := Ui.row(7)
	for k in 10:
		var l := now + k
		var icon := ""
		for q: Dictionary in Bag.rules.icons:
			if q.level == l and l > 1:
				icon = q.id
		var title: String = Bag.title_of(l) if l > 1 and Bag.place_of(l) != Bag.place_of(l - 1) else ""
		row.add_child(Ui.drawn(Vector2(114, 176), func(c: Control) -> void:
			c.draw_rect(Rect2(Vector2.ZERO, c.size), Ui.CARD if k else Color("4a3f17"))
			c.draw_rect(Rect2(0, 0, c.size.x, 4), Ui.PLATE if k else Ui.AMBER)
			Ui.words(c, str(l), Rect2(0, 11, c.size.x, 28), 24, Ui.PAPER, true)
			if k == 0:
				Ui.words(c, _t("You are here"), Rect2(4, 82, c.size.x - 8, 18), 14)
				return
			var y := 42.0
			if l % 5 == 0:
				Ui.box(c, Rect2(6, y, c.size.x - 12, 20), Color("9a62f2"))
				Ui.words(c, _t("Rare skin"), Rect2(8, y + 3, c.size.x - 16, 16), 13, Color.WHITE)
				y += 24
			if title:
				Ui.words(c, _t(title), Rect2(4, y, c.size.x - 8, 16), 13)
				y += 18
			if icon:
				Ui.badge(c, Rect2(c.size.x / 2.0 - 17, y, 34, 34), icon, Color(Bag.rules.colors[0]))
				y += 37
			if l % 5:
				Thumbs.crate(c, l % 3, Rect2(c.size.x / 2.0 - 38, y, 76, 47))
			_price(c, Vector2(c.size.x / 2.0, 141), 100)
			Ui.words(c, _t("{n} XP", {n = int(Bag.xp_for(l) - (bag.p.xp if bag.p else 0))}), Rect2(4, 154, c.size.x - 8, 16), 13, Color(Ui.PAPER, 0.8))))
	var s := ScrollContainer.new()
	s.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.custom_minimum_size.y = 186
	s.add_child(row)
	return s


## How well a class is known, and the skin that comes next for its weapon.
func _master(c: int) -> Control:
	var xp: float = bag.p.mastery[c] if bag.p else 0.0
	var l := Bag.mastery_of(xp)
	var top: bool = l >= Bag.rules.mastery
	var next := -1
	for n in bag.items.size():
		var e: Variant = bag.items[n].get("earn")
		if e and int(e.cls) == c and (e.level > l or (top and e.level == l)) and (next < 0 or e.level < bag.items[next].earn.level):
			next = n
	var row := Ui.row(13)
	var icon := Menu._sign("class%d" % c, 34)
	icon.modulate = Ui.AMBER
	row.add_child(icon)
	var text := Ui.column(5)
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	text.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var name := Ui.row(9)
	name.add_child(Ui.label(_t(home.rules.classes[c].name), 18, Ui.PAPER, true))
	var chip := Ui.label(str(l), 15, Ui.BLACK, true)
	chip.add_theme_stylebox_override("normal", Ui.plate(Ui.AMBER, 3, 3))
	name.add_child(chip)
	text.add_child(name)
	var a := Bag.mastery_for(l)
	var b := Bag.mastery_for(l + 1)
	text.add_child(_bar(1.0 if top else (xp - a) / (b - a)))
	text.add_child(Ui.label(_t("Mastered") if top else "%d / %d" % [xp - a, b - a], 14, Color(Ui.PAPER, 0.85)))
	row.add_child(text)
	row.add_child(Ui.drawn(Vector2(128, 78), func(q: Control) -> void:
		if next >= 0:
			q.draw_texture_rect(Thumbs.skin(next), Rect2(16, -6, 96, 60), false)
			Ui.words(q, _t("All skins earned") if top else _t("Level {n}: {s}", {n = int(bag.items[next].earn.level), s = _t(bag.items[next].name)}), Rect2(0, 56, 128, 16), 13)))
	return Ui.panel(row, 10, Color("4a3f17") if top else Ui.DARK, false)


# --- After a match ---


## What a match has brought, for the screen at its end.
static func reward(m: Dictionary, bag: Bag, rules: Rules) -> Control:
	var all := Ui.column(8)
	var panel := Ui.panel(all, 12, Ui.DARK, false)
	var r: Variant = m.get("r")
	if not r is Dictionary:
		all.add_child(_middle(Ui.label(_t(m.get("error", "No reward this time: you have to play to earn it.") if bag.who else "Log in to earn levels, coins and skins for your matches."), 16)))
		return panel
	var level := int(r.level)
	var row := Ui.row(18)
	var left := Ui.column(7)
	left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	left.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var top := Ui.row(16)
	top.add_child(Ui.label(_t("Level {n}", {n = level}), 21, Ui.PAPER, true))
	top.add_child(Ui.label(_t("+{n} XP", {n = int(r.xp)}), 18, Ui.PAPER))
	top.add_child(coins(int(r.coins), "+"))
	left.add_child(top)
	var xp: float = bag.p.xp if bag.p else r.from + r.xp
	left.add_child(_bar((xp - Bag.xp_for(level)) / float(Bag.xp_for(level + 1) - Bag.xp_for(level)), 9.0))
	if level > Bag.level_of(r.from):
		left.add_child(Ui.label(_t("New level! You also get a case and 100 coins."), 16, Ui.AMBER))
	row.add_child(left)
	if r.get("item") and bag.item(r.item) >= 0:
		row.add_child(_drop(bag.item(r.item), -1, bag))
	elif r.get("case") != null:
		row.add_child(_drop(-1, int(r.case), bag))
	else:
		row.add_child(Ui.label(_t("No drop this time"), 15, Color(Ui.PAPER, 0.75)))
	all.add_child(row)
	var steps := []
	var list := Bag.missions(int(bag.p.daily.day) if bag.p else bag.day)
	for n in r.missions.size():
		if r.missions[n].to > r.missions[n].from:
			steps.append(mission(list[n], int(r.missions[n].to), rules, true))
	for q: Array in r.mastery:
		steps.append(_step(_t("{c}: mastery level {n}", {c = _t(rules.classes[int(q[0])].name), n = int(q[1])}), "class%d" % int(q[0]), -1))
	for id: String in r.earned:
		if bag.item(id) >= 0:
			steps.append(_step(_t("New skin: {n}", {n = _t(bag.items[bag.item(id)].name)}), "", bag.item(id)))
	if steps:
		var g := GridContainer.new()
		g.columns = 2
		g.add_theme_constant_override("h_separation", 6)
		g.add_theme_constant_override("v_separation", 6)
		for q: Control in steps:
			q.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			g.add_child(q)
		all.add_child(g)
	return panel


## The skin or the box that lay at the end of the match.
static func _drop(n: int, c: int, bag: Bag) -> Control:
	return Ui.drawn(Vector2(150, 104), func(on: Control) -> void:
		_glow(on, Color(Bag.rules.ranks[int(bag.items[n].rank)].color) if n >= 0 else Color("6f7a5c"))
		if Thumbs._skins and n >= 0:
			on.draw_texture_rect(Thumbs.skin(n), Rect2(27, 0, 96, 60), false)
		elif Thumbs._skins:
			Thumbs.crate(on, c, Rect2(27, 0, 96, 60))
		Ui.words(on, _t(bag.items[n].name if n >= 0 else Bag.rules.cases[c].name), Rect2(5, 61, 140, 16), 14, Color.WHITE)
		Ui.words(on, _t("Dropped"), Rect2(5, 79, 140, 14), 12, Color(Ui.PAPER, 0.85)))


static func _step(text: String, icon: String, n: int) -> Control:
	var row := Ui.row(10)
	if icon:
		var s := Menu._sign(icon, 28)
		s.modulate = Ui.AMBER
		row.add_child(s)
	elif Thumbs._skins:
		row.add_child(Ui.drawn(Vector2(64, 40), func(c: Control) -> void: c.draw_texture_rect(Thumbs.skin(n), Rect2(0, 0, 64, 40), false)))
	row.add_child(_short(text, 15))
	row.get_child(-1).size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return Ui.panel(row, 9, Color("4a3f17"), false)
