class_name Menu extends Control
## The pause and the end of a match: how it went, the settings and the measured frame rate.

var game: Game
var _box := Ui.column(12)


func _init(g: Game) -> void:
	game = g
	visible = false


func _ready() -> void:
	Ui.full(self)
	var back := ColorRect.new()
	back.color = Color(0.05, 0.06, 0.04, 0.82)
	add_child(Ui.full(back))
	var middle := MarginContainer.new()
	add_child(Ui.full(middle))
	var side := roundi(maxf(24.0, (get_viewport_rect().size.x - 900.0) / 2.0))
	for k: String in ["left", "right"]:
		middle.add_theme_constant_override("margin_" + k, side)
	for k: String in ["top", "bottom"]:
		middle.add_theme_constant_override("margin_" + k, 16)
	middle.add_child(Ui.scroll(_box))


func open(title: String, sub: String, over: bool, prize: Control = null) -> void:
	for q in _box.get_children():
		_box.remove_child(q)
		q.queue_free()
	var head := Ui.label(title, 38, Ui.PAPER, true)
	head.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_box.add_child(head)
	var line := Ui.label(sub, 19, Ui.AMBER)
	line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_box.add_child(line)
	var row := Ui.row(12)
	row.add_child(_wide(Ui.button(tr("Leave game" if game.net else "Main menu"), func() -> void: game.left.emit())))
	if not game.net:
		row.add_child(_wide(Ui.button(tr("New match"), game.restart, over)))
	elif over:
		var again := _wide(Ui.button(tr("Play again" if game.net.hosting() else "Waiting for the host"), func() -> void: game.net.say({t = "again"}), true))
		again.disabled = not game.net.hosting()
		row.add_child(again)
	if not over:
		row.add_child(_wide(Ui.button(tr("Resume"), func() -> void: game.pause(false), true)))
	_box.add_child(row)
	if prize:
		_box.add_child(prize)
	if over:
		_box.add_child(_board())
	else:
		_box.add_child(Settings.new(game.meter))
	_box.add_child(_rate())
	visible = true


static func _wide(b: Button) -> Button:
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return b


func _rate() -> Label:
	var q := game.meter.summary()
	if q.is_empty():
		return Ui.note("")
	var size := get_window().size
	var l := Ui.note("%s. %s\n%s, %d×%d, %d%%, CPU %.1f + %.1f ms" % [tr("On average {a} frames a second, {b} in the hardest moments").format({a = roundi(q.average), b = roundi(q.low)}), tr("40 and more: {n}% of the time").format({n = roundi(q.good * 100)}),
		RenderingServer.get_video_adapter_name(), size.x, size.y, roundi(game.meter.scale() * 100), game.meter.mine, game.meter.draw], 14)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l


## Both teams with knockouts and points.
func _board() -> Control:
	var row := Ui.row(16)
	for side in 2:
		var panel := PanelContainer.new()
		panel.add_theme_stylebox_override("panel", Ui.plate(Ui.INK))
		panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var grid := GridContainer.new()
		grid.columns = 5
		grid.add_theme_constant_override("h_separation", 12)
		grid.add_theme_constant_override("v_separation", 5)
		panel.add_child(grid)
		grid.add_child(Control.new())
		var name := Ui.label("%s  %d" % [tr("Raiders" if side == 0 else "Wardens"), game.fight.score[side]], 19, Ui.SIDES[side].lightened(0.3), true)
		name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		grid.add_child(name)
		for k in ["fire", "badge_skull", "badge_gem"]:
			grid.add_child(_sign(k, 20))
		for f: Fighter in Hud.table(game.fight, side):
			var ink := Ui.AMBER if f == game.me else Ui.PAPER
			grid.add_child(_sign("class%d" % f.kind.num, 20))
			var l := Ui.label(f.name, 17, ink)
			l.clip_text = true
			l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			grid.add_child(l)
			for n: int in [f.kills, f.deaths, f.points]:
				var v := Ui.label(str(n), 17, ink)
				v.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
				grid.add_child(v)
		row.add_child(panel)
	return row


static func _sign(id: String, size: int) -> TextureRect:
	var t := TextureRect.new()
	t.texture = Ui.icon(id)
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = Vector2(size, size)
	t.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return t
