class_name Vault extends RefCounted
## The pages of the main menu that belong to an account: login, inventory, shop, cases and missions.
## Also what a match has brought.

const KIND := {hat = "Headgear", face = "Face", suit = "Suit"}
const TEXT := {"ko": "Knock out {n} players", "goals": "Take {n} points", "win": "Win matches: {n}", "match": "Finish {n} matches", "mins": "Play for {n} minutes", "streak": "Knock out {n} in one match", "class": "Play for {n} minutes as {c}"}
const SIGN := {ko = "badge_bullet", goals = "badge_beacon", win = "badge_trophy", match = "badge_shield", mins = "badge_moon", streak = "badge_flame"}
const TILE := Vector2(206, 176)

var home: Home
var bag: Bag
var sounds := Sounds.new()
## A short answer to the last tap, shown on top of the page.
var _said := ""
var _tab := "gun"
var _fresh := true
## Counts pages, so that an answer that comes too late does not open an old one.
var _turn := 0


func _init(h: Home, b: Bag) -> void:
	home = h
	bag = b
	home.add_child(sounds)


func _t(text: String, with := {}) -> String:
	return TranslationServer.translate(text).format(with)


func _what(q: Dictionary) -> String:
	return _t(home.rules.guns[int(q.gun)].name if q.kind == "gun" else KIND[q.kind])


func _page(title: String, inside: Control, back_to := Callable()) -> void:
	_turn += 1
	if _said:
		inside.add_child(Ui.label(_said, 19, Ui.AMBER))
		inside.move_child(inside.get_child(-1), 0)
		_said = ""
	var beside: Control = _coins(int(bag.p.coins)) if bag.p else null
	home._sheet(_t(title), inside, back_to if back_to.is_valid() else home.front, beside)


static func _coins(n: int, plus := "") -> Control:
	var row := Ui.row(6)
	row.add_child(Menu._sign("badge_gem", 26))
	row.add_child(Ui.label(plus + str(n), 24, Ui.AMBER, true))
	return row


static func _bar(k: float) -> Control:
	var c := Control.new()
	c.custom_minimum_size = Vector2(120, 10)
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.draw.connect(func() -> void:
		c.draw_rect(Rect2(Vector2.ZERO, c.size), Color(1, 1, 1, 0.14))
		c.draw_rect(Rect2(0, 0, c.size.x * clampf(k, 0.0, 1.0), c.size.y), Ui.AMBER))
	return c


func _grid(all: Array) -> Container:
	var g := HFlowContainer.new()
	g.add_theme_constant_override("h_separation", 10)
	g.add_theme_constant_override("v_separation", 10)
	for q: Control in all:
		g.add_child(q)
	return g


## A skin with its picture and the colour of its rank. `note` stands in the corner, `below` under the name.
func _tile(n: int, run := Callable(), note := "", below := "") -> Button:
	var q: Dictionary = bag.items[n]
	var ink := Color(Bag.rules.ranks[int(q.rank)].color)
	var b := Ui.button("", run if run.is_valid() else func() -> void: pass, false, int(TILE.y))
	b.custom_minimum_size.x = TILE.x
	if not run.is_valid():
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var photo := Thumbs.skin(n)
	b.draw.connect(func() -> void:
		b.draw_rect(Rect2(3, 3, b.size.x - 6, 112), Color(ink, 0.3))
		b.draw_texture_rect(photo, Rect2(b.size.x / 2.0 - 90, 3, 180, 112), false)
		b.draw_rect(Rect2(3, 115, b.size.x - 6, 4), ink)
		b.draw_string(Ui.rubik, Vector2(10, 140), _t(q.name), HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 20, 17, Ui.PAPER)
		b.draw_string(Ui.rubik, Vector2(10, 162), below if below else _what(q), HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 20, 15, Ui.AMBER if below else Color(Ui.PAPER, 0.65))
		if note:
			b.draw_string(Ui.russo, Vector2(10, 27), note, HORIZONTAL_ALIGNMENT_RIGHT, b.size.x - 20, 19, Ui.AMBER))
	return b


## A box in the colours of its kind.
func _box(c: int, below: String, run: Callable) -> Button:
	var q: Dictionary = Bag.rules.cases[c]
	var b := Ui.button("", run, false, int(TILE.y))
	b.custom_minimum_size.x = TILE.x
	b.draw.connect(func() -> void:
		_crate(b, Vector2(b.size.x / 2.0, 62), 1.0, c)
		b.draw_string(Ui.rubik, Vector2(10, 140), _t(q.name), HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 20, 17, Ui.PAPER)
		b.draw_string(Ui.rubik, Vector2(10, 162), below, HORIZONTAL_ALIGNMENT_LEFT, b.size.x - 20, 15, Ui.AMBER))
	return b


static func _crate(on: CanvasItem, at: Vector2, k: float, c: int) -> void:
	var q: Dictionary = Bag.rules.cases[c]
	var main := Color(q.colors[0])
	var trim := Color(q.colors[1])
	on.draw_rect(Rect2(at + Vector2(-62, -20) * k, Vector2(124, 58) * k), main)
	on.draw_rect(Rect2(at + Vector2(-66, -40) * k, Vector2(132, 22) * k), main.lightened(0.18))
	for x in [-46, 32]:
		on.draw_rect(Rect2(at + Vector2(x, -40) * k, Vector2(14, 78) * k), trim)
	on.draw_rect(Rect2(at + Vector2(-13, -24) * k, Vector2(26, 20) * k), trim.lightened(0.15))
	on.draw_rect(Rect2(at + Vector2(-5, -18) * k, Vector2(10, 8) * k), Color(0.08, 0.09, 0.07))


## Without an account there is nothing to show but the way to one.
func _gate(into: Container) -> bool:
	if bag.p:
		return false
	into.add_child(Ui.note(_t(Bag.NO_SERVER) if not bag.known else _t("Accounts are not set up on this server yet.") if bag.off else _t("Your level, coins and skins are kept in an account."), 19))
	if not bag.off:
		into.add_child(Ui.button(_t("Log in"), account, true, 60))
	return true


func _tap(m: Dictionary, sound := "") -> Dictionary:
	var r := await bag.act(m)
	if r.get("error"):
		_said = _t(r.error)
		sounds.own("empty")
	elif sound:
		sounds.own(sound)
	return r


# --- Account ---


func account() -> void:
	if bag.who:
		profile()
		return
	var all := Ui.column(12)
	all.add_child(Ui.note(_t("Your level, coins and skins are kept in an account."), 18))
	var modes := Ui.row(10)
	for q: Array in [["New account", true], ["Log in", false]]:
		var b := Menu._wide(Ui.button(_t(q[0]), func() -> void:
			_fresh = q[1]
			account(), false, 48))
		Ui.tint(b, Ui.PLATE, Ui.AMBER if _fresh == q[1] else Ui.PAPER, Ui.AMBER if _fresh == q[1] else Color.TRANSPARENT)
		modes.add_child(b)
	all.add_child(modes)
	var name := _field("Your name", Prefs.name, 14)
	var word := _field("Password", "", 200)
	word.secret = true
	all.add_child(name)
	all.add_child(word)
	if _fresh:
		all.add_child(Ui.note(_t("At least 8 characters. There is no way to recover it yet, so write it down.")))
	var go := Ui.button(_t("Create account" if _fresh else "Log in"), func() -> void: pass, true, 62)
	go.pressed.connect(func() -> void:
		go.disabled = true
		var turn := _turn
		var m := await bag.ask("signup" if _fresh else "login", {name = name.text.strip_edges(), password = word.text, look = [0, 0, 0, 0]})
		if turn != _turn:
			return
		if bag.who:
			Prefs.name = bag.who
			Prefs.save()
			home.front()
		else:
			_said = _t(m.get("error", Bag.NO_SERVER))
			Prefs.name = name.text.strip_edges()
			account())
	all.add_child(go)
	_page("Account", all)


func _field(hint: String, text: String, most: int) -> LineEdit:
	var e := LineEdit.new()
	e.placeholder_text = _t(hint)
	e.text = text
	e.max_length = most
	e.custom_minimum_size.y = 54
	e.add_theme_font_override("font", Ui.rubik)
	e.add_theme_font_size_override("font_size", 21)
	e.add_theme_stylebox_override("normal", Ui.plate(Ui.PLATE))
	return e


func profile() -> void:
	if not bag.p:
		account()
		return
	var p := bag.p
	var all := Ui.column(14)
	var level := Bag.level_of(p.xp)
	all.add_child(Ui.label("%s · %s · %s" % [bag.who, _t(Bag.title_of(level)), _t("Level {n}", {n = level})], 25, Ui.AMBER, true))
	var row := Ui.row(12)
	row.add_child(_bar((p.xp - Bag.xp_for(level)) / (Bag.xp_for(level + 1) - Bag.xp_for(level))))
	row.add_child(Ui.label("%d / %d" % [p.xp - Bag.xp_for(level), Bag.xp_for(level + 1) - Bag.xp_for(level)], 17))
	all.add_child(row)
	var facts := []
	for q: Array in [["Matches", p.played], ["Wins", p.won], ["Knockouts", p.ko], ["Best match", p.best], ["Wins in a row", p.bestRow], ["Coins", p.coins]]:
		var box := PanelContainer.new()
		box.custom_minimum_size.x = 180
		box.add_theme_stylebox_override("panel", Ui.plate(Ui.INK))
		var c := Ui.column(2)
		c.add_child(Ui.label(str(int(q[1])), 28, Ui.PAPER, true))
		c.add_child(Ui.label(_t(q[0]), 16, Color(Ui.PAPER, 0.65)))
		box.add_child(c)
		facts.append(box)
	all.add_child(_grid(facts))
	all.add_child(Ui.button(_t("Log out"), func() -> void:
		await bag.ask("logout", {})
		home.front(), false, 52))
	_page("Your profile", all)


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
		var tabs := Ui.row(10)
		for q: Array in [["gun", "Weapons"], ["wear", "Clothes"], ["case", "Cases"]]:
			var b := Menu._wide(Ui.button(_t(q[1]), func() -> void:
				_tab = q[0]
				inventory(), false, 48))
			Ui.tint(b, Ui.PLATE, Ui.AMBER if _tab == q[0] else Ui.PAPER, Ui.AMBER if _tab == q[0] else Color.TRANSPARENT)
			tabs.add_child(b)
		all.add_child(tabs)
		if _tab == "case":
			all.add_child(_grid(range(3).map(func(c: int) -> Control: return _box(c, _t("You have {n}", {n = int(bag.p.cases[c])}), func() -> void: open_case(c, inventory)))))
		else:
			var mine := range(bag.items.size()).filter(func(n: int) -> bool: return bag.have(n) > 0 and (bag.items[n].kind == "gun") == (_tab == "gun"))
			mine.sort_custom(func(a: int, b: int) -> bool:
				if bag.wearing(a) != bag.wearing(b):
					return bag.wearing(a)
				return bag.items[a].rank > bag.items[b].rank if bag.items[a].rank != bag.items[b].rank else a < b)
			all.add_child(_grid(mine.map(func(n: int) -> Control: return _tile(n, func() -> void: _detail(n, false), ("×%d " % bag.have(n) if bag.have(n) > 1 else "") + ("✓" if bag.wearing(n) else "")))))
			if mine.is_empty():
				all.add_child(Ui.note(_t("Nothing here yet. Finish matches, open cases or visit the shop."), 19))
	_page("Inventory", all)


func shop() -> void:
	if not await _wait_for_pictures("Shop"):
		return
	var all := Ui.column(12)
	_gate(all)
	var left := maxi(1, ceili((bag.day + 1) * 24.0 - Time.get_unix_time_from_system() / 3600.0))
	all.add_child(Ui.label("%s. %s" % [_t("Skins of the day"), _t("New skins in {h} h", {h = left})], 20, Ui.AMBER))
	all.add_child(_grid(bag.shop(bag.day).map(func(n: int) -> Control: return _tile(n, func() -> void: _detail(n, true), "✓" if bag.have(n) else "", _t("{n} coins", {n = int(Bag.rules.ranks[int(bag.items[n].rank)].price)})))))
	all.add_child(Ui.label(_t("Cases"), 20, Ui.AMBER))
	all.add_child(_grid(range(3).map(func(c: int) -> Control: return _box(c, _t("{n} coins", {n = int(Bag.rules.price)}), func() -> void: open_case(c, shop)))))
	all.add_child(Ui.note(_t("Coins only come from playing. Nothing here costs real money.")))
	_page("Shop", all)


## One skin on the soldier or in large, and what can be done with it.
func _detail(n: int, buy: bool, sure := false) -> void:
	var q: Dictionary = bag.items[n]
	var rank: Dictionary = Bag.rules.ranks[int(q.rank)]
	var back_to := shop if buy else inventory
	var all := Ui.column(12)
	var photo := TextureRect.new()
	photo.texture = Thumbs.skin(n)
	photo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	photo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	photo.custom_minimum_size = Vector2(0, 210)
	all.add_child(photo)
	all.add_child(_middle(Ui.label(_t(rank.name), 19, Color(rank.color).lightened(0.2), true)))
	all.add_child(_middle(Ui.label("%s%s" % [_what(q), " · " + _t("You have {n}", {n = bag.have(n)}) if bag.have(n) else ""], 19)))
	var row := Ui.row(12)
	if buy:
		var b := Menu._wide(Ui.button(_t("Buy for {n}", {n = int(rank.price)}), func() -> void:
			var turn := _turn
			var r := await _tap({a = "buy", id = q.id}, "crate")
			if turn != _turn:
				return
			if r.get("error"):
				shop()
			else:
				_said = _t("{n} is yours", {n = _t(q.name)})
				_detail(n, false), true, 62))
		b.disabled = not bag.p or bag.p.coins < rank.price
		row.add_child(b)
	elif bag.have(n):
		row.add_child(Menu._wide(Ui.button(_t("Take off" if bag.wearing(n) else "Equip"), func() -> void:
			var turn := _turn
			await _tap({a = "off" if bag.wearing(n) else "wear", id = q.id}, "in1")
			home._dress()
			if turn == _turn:
				inventory(), true, 62)))
		if not q.get("earn"):
			# Selling cannot be undone, so it takes a second tap
			row.add_child(Menu._wide(Ui.button(_t("Really sell?") if sure else _t("Sell for {n}", {n = int(rank.price) / 4}), func() -> void:
				if not sure:
					_detail(n, false, true)
					return
				var turn := _turn
				await _tap({a = "sell", id = q.id}, "coin")
				home._dress()
				if turn == _turn:
					inventory(), false, 62)))
	all.add_child(row)
	_page(q.name, all, back_to)


static func _middle(l: Label) -> Label:
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l


# --- Cases ---


func open_case(c: int, back_to: Callable) -> void:
	var all := Ui.column(12)
	var have := int(bag.p.cases[c]) if bag.p else 0
	var top := Ui.row(16)
	var pic := Control.new()
	pic.custom_minimum_size = Vector2(170, 100)
	pic.draw.connect(func() -> void: _crate(pic, Vector2(85, 52), 1.0, c))
	top.add_child(pic)
	var side := Ui.column(8)
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	side.add_child(Ui.label(_t("You have {n}", {n = have}), 20))
	var go := Ui.button(_t("Open case") if have else _t("Buy for {n}", {n = int(Bag.rules.price)}), func() -> void: pass, true, 58)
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
	var odds := Ui.row(18)
	for r: Dictionary in Bag.rules.ranks:
		odds.add_child(Ui.label("%s %d%%" % [_t(r.name), r.odds], 16, Color(r.color).lightened(0.2)))
	all.add_child(odds)
	var inside := range(bag.items.size()).filter(func(n: int) -> bool: return bag.items[n].case == c)
	inside.sort_custom(func(a: int, b: int) -> bool: return bag.items[a].rank < bag.items[b].rank if bag.items[a].rank != bag.items[b].rank else a < b)
	all.add_child(_grid(inside.map(func(n: int) -> Control: return _tile(n))))
	_page(Bag.rules.cases[c].name, all, back_to)


## The strip races past and slows down on the skin that was already drawn.
func _spin(c: int, won: int, back_to: Callable) -> void:
	const STOP := 34
	var all := Ui.column(16)
	var window := Control.new()
	window.clip_contents = true
	window.custom_minimum_size = Vector2(0, TILE.y + 20)
	var strip := Control.new()
	window.add_child(strip)
	var pool := range(bag.items.size()).filter(func(n: int) -> bool: return bag.items[n].case == c)
	var step := TILE.x + 10.0
	for k in STOP + 5:
		var n: int = won if k == STOP else pool.pick_random()
		# Rare things pass by as rarely as they are drawn
		while k != STOP and randf() * 50.0 > Bag.rules.ranks[int(bag.items[n].rank)].odds:
			n = pool.pick_random()
		var t := _tile(n)
		t.position = Vector2(k * step, 10)
		t.size = TILE
		strip.add_child(t)
	var mark := Control.new()
	Ui.full(mark)
	mark.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mark.draw.connect(func() -> void: mark.draw_rect(Rect2(mark.size.x / 2.0 - 2.0, 0, 4, mark.size.y), Ui.AMBER))
	window.add_child(mark)
	all.add_child(window)
	_page(Bag.rules.cases[c].name, all, back_to)
	var turn := _turn
	await home.get_tree().process_frame
	if turn != _turn:
		return
	var end := STOP * step + TILE.x / 2.0 - window.size.x / 2.0
	var last := [-1]
	var move := home.create_tween()
	move.tween_method(func(x: float) -> void:
		if not is_instance_valid(strip):
			return
		strip.position.x = -x
		var at := int((x + window.size.x / 2.0) / step)
		if at != last[0]:
			last[0] = at
			sounds.own("reel", 0.6), step, end + randf_range(-0.36, 0.36) * TILE.x, 4.6).set_trans(Tween.TRANS_QUART).set_ease(Tween.EASE_OUT)
	await move.finished
	await home.get_tree().create_timer(0.5).timeout
	if turn != _turn:
		return
	var rank: Dictionary = Bag.rules.ranks[int(bag.items[won].rank)]
	sounds.own("win" if bag.items[won].rank >= 4 else "lucky" if bag.items[won].rank >= 3 else "crate")
	all = Ui.column(14)
	var middle := CenterContainer.new()
	middle.add_child(_tile(won))
	all.add_child(middle)
	all.add_child(_middle(Ui.label(_t(bag.items[won].name), 32, Ui.PAPER, true)))
	all.add_child(_middle(Ui.label("%s%s" % [_t(rank.name), " · " + _t("New!") if bag.have(won) < 2 else ""], 21, Color(rank.color).lightened(0.2))))
	var row := Ui.row(12)
	row.add_child(Menu._wide(Ui.button(_t("Equip"), func() -> void:
		await _tap({a = "wear", id = bag.items[won].id}, "in1")
		home._dress()
		_tab = "gun" if bag.items[won].kind == "gun" else "wear"
		inventory(), true, 60)))
	var more := int(bag.p.cases[c]) if bag.p else 0
	if more:
		row.add_child(Menu._wide(Ui.button(_t("Open another ({n})", {n = more}), func() -> void: open_case(c, back_to), false, 60)))
	row.add_child(Menu._wide(Ui.button(_t("Done"), back_to, false, 60)))
	all.add_child(row)
	_page(Bag.rules.cases[c].name, all, back_to)


# --- Missions ---


static func mission(q: Dictionary, now: int, rules: Rules) -> Control:
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", Ui.plate(Ui.INK))
	var row := Ui.row(14)
	row.add_child(Menu._sign("class%d" % q.cls if q.has("cls") else SIGN[q.goal], 36))
	var text := Ui.column(6)
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	text.add_child(Ui.label(TranslationServer.translate(TEXT[q.goal]).format({n = int(q.need), c = TranslationServer.translate(rules.classes[int(q.get("cls", 0))].name)}), 19))
	text.add_child(_bar(now / float(q.need)))
	row.add_child(text)
	row.add_child(Ui.label("✓" if now >= q.need else "%d/%d" % [now, q.need], 20, Ui.AMBER, true))
	row.add_child(Ui.label("+%d XP" % q.xp, 16, Color(Ui.PAPER, 0.7)))
	row.add_child(_coins(int(q.coins), "+"))
	panel.add_child(row)
	return panel


func progress() -> void:
	var all := Ui.column(10)
	_gate(all)
	var left := 24 - int(Time.get_datetime_dict_from_system(true).hour)
	all.add_child(Ui.label("%s. %s" % [_t("Missions of the day"), _t("New ones in {n} h", {n = left})], 20, Ui.AMBER))
	var list := Bag.missions(bag.day)
	for n in 3:
		all.add_child(mission(list[n], mini(int(list[n].need), bag.done(n)), home.rules))
	all.add_child(Ui.label(_t("Class mastery"), 20, Ui.AMBER))
	all.add_child(Ui.note(_t("Play a class to raise it. Every level brings coins, and some bring a skin for its weapon.")))
	for c in 5:
		var xp: float = bag.p.mastery[c] if bag.p else 0.0
		var l := Bag.mastery_of(xp)
		var row := Ui.row(14)
		row.add_child(Menu._sign("class%d" % c, 32))
		var name := Ui.label(_t(home.rules.classes[c].name), 19)
		name.custom_minimum_size.x = 170
		row.add_child(name)
		row.add_child(_bar(1.0 if l >= Bag.rules.mastery else (xp - Bag.mastery_for(l)) / (Bag.mastery_for(l + 1) - Bag.mastery_for(l))))
		row.add_child(Ui.label(_t("Level {n}", {n = l}), 18, Ui.AMBER))
		all.add_child(row)
	_page("Progress", all)


# --- After a match ---


## What a match has brought, for the screen at its end.
static func reward(m: Dictionary, bag: Bag, rules: Rules) -> Control:
	var say := func(text: String, with := {}) -> String: return TranslationServer.translate(text).format(with)
	var panel := PanelContainer.new()
	panel.add_theme_stylebox_override("panel", Ui.plate(Ui.INK))
	var all := Ui.column(8)
	panel.add_child(all)
	var r: Variant = m.get("r")
	if not r is Dictionary:
		all.add_child(_middle(Ui.label(say.call(m.get("error", "No reward this time: you have to play to earn it.") if bag.who else "Log in to earn levels, coins and skins for your matches."), 17)))
		return panel
	var level := int(r.level)
	var row := Ui.row(18)
	row.add_child(Ui.label(say.call("Level {n}", {n = level}), 24, Ui.PAPER, true))
	var xp: float = bag.p.xp if bag.p else r.from + r.xp
	row.add_child(_bar((xp - Bag.xp_for(level)) / float(Bag.xp_for(level + 1) - Bag.xp_for(level))))
	row.add_child(Ui.label(say.call("+{n} XP", {n = int(r.xp)}), 21, Ui.AMBER))
	row.add_child(_coins(int(r.coins), "+"))
	all.add_child(row)
	if level > Bag.level_of(r.from):
		all.add_child(Ui.label(say.call("New level! You also get a case and 100 coins."), 18, Ui.AMBER))
	var list := Bag.missions(int(bag.p.daily.day) if bag.p else bag.day)
	for n in r.missions.size():
		if r.missions[n].to > r.missions[n].from:
			all.add_child(mission(list[n], int(r.missions[n].to), rules))
	for q: Array in r.mastery:
		all.add_child(Ui.label(say.call("{c}: mastery level {n}", {c = say.call(rules.classes[int(q[0])].name), n = int(q[1])}), 18))
	var got: Array = r.earned.duplicate()
	if r.get("item"):
		got.append(r.item)
	for id: String in got:
		if bag.item(id) >= 0:
			var q: Dictionary = bag.items[bag.item(id)]
			all.add_child(Ui.label(say.call("New skin: {n}", {n = say.call(q.name)}), 18, Color(Bag.rules.ranks[int(q.rank)].color).lightened(0.2)))
	if r.get("case") != null:
		all.add_child(Ui.label("%s: %s" % [say.call("Dropped"), say.call(Bag.rules.cases[int(r.case)].name)], 18))
	return panel
