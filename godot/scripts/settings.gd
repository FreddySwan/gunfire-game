class_name Settings extends VBoxContainer
## Everything the player can turn. The same list is in the main menu and in the pause.

var meter: Meter
## Called when something changed that the rest of the screen has to show.
var changed := func() -> void: pass


func _init(m: Meter) -> void:
	meter = m
	add_theme_constant_override("separation", 10)


func _ready() -> void:
	_slider("Music", "music", 0.0, 1.0, 0.05)
	_slider("Effects", "effects", 0.0, 1.0, 0.05)
	_slider("Look speed", "sens", 0.3, 2.5, 0.1)
	_choice("Sharpness", ["adapts by itself"] + Meter.STEPS.map(func(v: float) -> String: return "%d%%" % roundi(v * 100)), Prefs.sharp + 1, func(n: int) -> void:
		Prefs.sharp = n - 1
		meter.choose(Prefs.sharp))
	_choice("View", ["From the shoulder", "Through the eyes"], int(Prefs.first), func(n: int) -> void: Prefs.first = n == 1)
	_choice("Fire by itself on touch", ["No", "Yes"], int(Prefs.auto), func(n: int) -> void: Prefs.auto = n == 1)
	_choice("Frames a second", ["No", "Yes"], int(Prefs.rate), func(n: int) -> void: Prefs.rate = n == 1)
	_choice("Language", ["English", "Українська"], int(Prefs.lang == "uk"), func(n: int) -> void:
		Prefs.lang = "uk" if n else "en"
		TranslationServer.set_locale(Prefs.lang)
		changed.call())


func _line(name: String) -> HBoxContainer:
	var row := Ui.row(14)
	var l := Ui.label(tr(name), 19)
	l.custom_minimum_size.x = 260
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(l)
	add_child(row)
	return row


func _slider(name: String, key: String, low: float, high: float, step: float) -> void:
	var row := _line(name)
	var prefs := Prefs.new()
	var show := Ui.label("", 18, Ui.AMBER)
	show.custom_minimum_size.x = 60
	show.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	var s := HSlider.new()
	s.min_value = low
	s.max_value = high
	s.step = step
	s.value = prefs.get(key)
	s.custom_minimum_size = Vector2(340, 44)
	s.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var write := func(v: float) -> void: show.text = "%.1f" % v if high > 1.0 else "%d%%" % roundi(v * 100)
	write.call(s.value)
	s.value_changed.connect(func(v: float) -> void:
		prefs.set(key, v)
		write.call(v))
	s.drag_ended.connect(func(_c: bool) -> void: Prefs.save())
	row.add_child(s)
	row.add_child(show)


## One button that goes through the possibilities.
func _choice(name: String, all: Array, now: int, run: Callable) -> void:
	var row := _line(name)
	var at := [clampi(now, 0, all.size() - 1)]
	var b := Ui.button(tr(all[at[0]]), func() -> void: pass, false, 48)
	b.custom_minimum_size.x = 414
	b.add_theme_font_size_override("font_size", 18)
	b.pressed.connect(func() -> void:
		at[0] = (at[0] + 1) % all.size()
		b.text = tr(all[at[0]])
		run.call(at[0])
		Prefs.save())
	row.add_child(b)
