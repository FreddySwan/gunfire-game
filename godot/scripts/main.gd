extends Node
## Shows that something is happening while the map is read, then starts the game.


func _ready() -> void:
	var back := ColorRect.new()
	back.color = Color(0.078, 0.094, 0.066)
	back.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(back)
	var text := Label.new()
	text.text = "Залізна долина\nЗавантаження…"
	text.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	text.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	text.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	text.add_theme_font_override("font", Hud._font("rubik"))
	text.add_theme_font_size_override("font_size", 30)
	add_child(text)
	for k in 3:
		await get_tree().process_frame
	var began := Time.get_ticks_msec()
	add_child(Game.new())
	print("ready after ", Time.get_ticks_msec() - began, " ms")
	for k in 2:
		await get_tree().process_frame
	back.queue_free()
	text.queue_free()
