class_name Menu extends Control
## The pause and the end of a match, with the measured frame rate.

var game: Game
var _title := Label.new()
var _sub := Label.new()
var _rate := Label.new()
var _go := Button.new()
var _sharp := Button.new()
var _sens := Label.new()


func _init(g: Game) -> void:
	game = g


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var back := ColorRect.new()
	back.color = Color(0.05, 0.06, 0.04, 0.72)
	back.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(back)
	var middle := CenterContainer.new()
	middle.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(middle)
	var list := VBoxContainer.new()
	list.custom_minimum_size.x = 560
	list.add_theme_constant_override("separation", 12)
	middle.add_child(list)
	for q: Array in [[_title, game.hud.russo, 46, Hud.PAPER], [_sub, game.hud.rubik, 20, Hud.AMBER], [_rate, game.hud.rubik, 21, Hud.PAPER]]:
		var l: Label = q[0]
		l.add_theme_font_override("font", q[1])
		l.add_theme_font_size_override("font_size", q[2])
		l.add_theme_color_override("font_color", q[3])
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		list.add_child(l)
	_button(list, _go, "Продовжити", func() -> void: game.pause(false))
	var again := Button.new()
	_button(list, again, "Новий матч", game.restart)
	_button(list, _sharp, "", _next_sharp)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 14)
	list.add_child(row)
	var less := Button.new()
	var more := Button.new()
	_button(row, less, " − ", func() -> void: _turn(-0.1))
	_sens.add_theme_font_override("font", game.hud.rubik)
	_sens.add_theme_font_size_override("font_size", 20)
	_sens.custom_minimum_size.x = 250
	_sens.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	row.add_child(_sens)
	_button(row, more, " + ", func() -> void: _turn(0.1))
	var sound := Button.new()
	_button(list, sound, "Звук: так", func() -> void:
		game.sounds.on = not game.sounds.on
		sound.text = "Звук: так" if game.sounds.on else "Звук: ні")
	_turn(0.0)
	visible = false


func _button(to: Container, b: Button, text: String, run: Callable) -> void:
	b.text = text
	b.custom_minimum_size.y = 58
	b.add_theme_font_override("font", game.hud.rubik)
	b.add_theme_font_size_override("font_size", 22)
	for q: Array in [["normal", Color(0.16, 0.18, 0.13, 0.95)], ["hover", Color(0.2, 0.23, 0.16, 0.95)], ["pressed", Color(0.55, 0.38, 0.08)]]:
		var box := StyleBoxFlat.new()
		box.bg_color = q[1]
		box.set_corner_radius_all(6)
		box.set_content_margin_all(12)
		b.add_theme_stylebox_override(q[0], box)
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(run)
	to.add_child(b)


func _turn(by: float) -> void:
	game.sens = clampf(game.sens + by, 0.3, 3.0)
	_sens.text = "Чутливість: %.1f" % game.sens


func _next_sharp() -> void:
	var m := game.meter
	m.choose(m.fixed + 1 if m.fixed < Meter.STEPS.size() - 1 else -1)
	_show_sharp()


func _show_sharp() -> void:
	var m := game.meter
	_sharp.text = "Чіткість: сама підлаштовується" if m.fixed < 0 else "Чіткість: %d%%" % roundi(m.scale() * 100)


func open(title: String, sub: String, over: bool) -> void:
	_title.text = title
	_sub.text = sub
	_sub.visible = sub != ""
	_go.visible = not over
	_show_sharp()
	var q := game.meter.summary()
	if q.is_empty():
		_rate.text = "Частоту кадрів ще не виміряно"
	else:
		var size := get_window().size
		_rate.text = "У середньому %d кадрів/с, у найважчі миті %d\n40 і більше кадрів: %d%% часу\n%s, екран %d×%d, чіткість %d%%\nпроцесор на кадр: гра %.1f мс (з них матч %.1f), малювання %.1f мс" % [
			roundi(q.average), roundi(q.low), roundi(q.good * 100), RenderingServer.get_video_adapter_name(), size.x, size.y, roundi(game.meter.scale() * 100), game.meter.mine, game.meter.sim, game.meter.draw]
	visible = true
