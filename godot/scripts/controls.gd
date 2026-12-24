class_name Controls extends Node
## Touch, mouse and keyboard. All of them end up in the same few numbers.

const STICK := 62.0
const LOOK := 0.0058

var move := Vector2.ZERO
var look := Vector2.ZERO
var down := {fire = false, jump = false, reload = false, frag = false, skill = false, slide = false, crouch = false}
var zoom := false
## Asked for once, taken by the next step.
var swap := false
var toss := false
var touch := OS.has_feature("mobile") or OS.has_feature("web_ios") or OS.has_feature("web_android") or DisplayServer.is_touchscreen_available()
var active := true
## Where the stick was put down and where the thumb is now.
var stick := Vector2.ZERO
var knob := Vector2.ZERO
var stick_on := false
## Middle and radius of every button, in the units of the screen.
var buttons := {}
signal pressed(name: String)

var _stick_id := -1
var _looks := {}
var _held := {}


func _ready() -> void:
	get_viewport().size_changed.connect(_place)
	_place()


func _place() -> void:
	var s := get_viewport().get_visible_rect().size
	buttons = {
		fire = [Vector2(s.x - 218, s.y - 190), 68.0], jump = [Vector2(s.x - 74, s.y - 88), 46.0], zoom = [Vector2(s.x - 74, s.y - 204), 42.0], slide = [Vector2(s.x - 86, s.y - 314), 42.0],
		reload = [Vector2(s.x - 338, s.y - 88), 42.0], swap = [Vector2(s.x - 356, s.y - 200), 42.0], skill = [Vector2(s.x - 304, s.y - 304), 44.0], frag = [Vector2(s.x - 196, s.y - 330), 42.0],
		menu = [Vector2(s.x - 48, 44), 34.0],
	}


## Slow and precise first, running near the edge.
static func pace(m: float) -> float:
	return 0.0 if m < 0.12 else 0.2 + (m - 0.12) / 0.43 * 0.3 if m < 0.55 else minf(1.0, 0.5 + (m - 0.55) / 0.35 * 0.5)


func clear() -> void:
	for k in down:
		down[k] = false
	move = Vector2.ZERO
	look = Vector2.ZERO
	zoom = false
	toss = false
	swap = false
	stick_on = false
	_stick_id = -1
	_looks.clear()
	_held.clear()


func _button(at: Vector2) -> String:
	for name: String in buttons:
		var b: Array = buttons[name]
		if at.distance_to(b[0]) < b[1] * 1.12:
			return name
	return ""


func _press(name: String, id: int) -> void:
	match name:
		"menu":
			pressed.emit("menu")
			return
		"zoom":
			zoom = not zoom
			return
		"swap":
			swap = true
			return
		"slide":
			# One button for both: a slide while running, otherwise down and up again
			if not down.crouch and move.length() > 0.7:
				down.slide = true
				_held[id] = "slide"
			else:
				down.crouch = not down.crouch
			return
		"jump":
			down.crouch = false
	down[name] = true
	_held[id] = name
	if name == "fire" or name == "frag":
		_looks[id] = true


func _release(id: int) -> void:
	if _held.has(id):
		var name: String = _held[id]
		if name == "frag":
			toss = true
		down[name] = false
		_held.erase(id)
	_looks.erase(id)
	if id == _stick_id:
		_stick_id = -1
		stick_on = false
		move = Vector2.ZERO


func _unhandled_input(e: InputEvent) -> void:
	if not active:
		return
	if e is InputEventScreenTouch:
		touch = true
		if not e.pressed:
			_release(e.index)
			return
		var name := _button(e.position)
		if name:
			_press(name, e.index)
		elif _stick_id < 0 and e.position.x < get_viewport().get_visible_rect().size.x * 0.45:
			_stick_id = e.index
			stick = e.position
			knob = Vector2.ZERO
			stick_on = true
		else:
			_looks[e.index] = true
	elif e is InputEventScreenDrag:
		if e.index == _stick_id:
			var d: Vector2 = (e.position - stick) / STICK
			var m := d.length()
			knob = d.limit_length(1.0)
			move = knob / maxf(knob.length(), 0.001) * pace(m)
			move.y = -move.y
		elif _looks.has(e.index):
			look += e.relative * LOOK
	elif e is InputEventMouseButton:
		touch = false
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
			if e.pressed:
				Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
			return
		if e.button_index == MOUSE_BUTTON_LEFT:
			down.fire = e.pressed
		elif e.button_index == MOUSE_BUTTON_RIGHT:
			zoom = e.pressed
		elif e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			swap = true
	elif e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		look += e.relative * 0.0024
	elif e is InputEventKey and not e.echo:
		if e.pressed and e.keycode == KEY_ESCAPE:
			pressed.emit("menu")
			return
		touch = false
		match e.physical_keycode:
			KEY_SPACE:
				down.jump = e.pressed
			KEY_R:
				down.reload = e.pressed
			KEY_F:
				down.skill = e.pressed
			KEY_C:
				down.slide = e.pressed
				down.crouch = e.pressed
			KEY_G:
				if down.frag and not e.pressed:
					toss = true
				down.frag = e.pressed
			KEY_X:
				swap = swap or e.pressed
		var walk := Input.get_axis("ui_left", "ui_right")
		walk = clampf(walk + int(Input.is_physical_key_pressed(KEY_D)) - int(Input.is_physical_key_pressed(KEY_A)), -1.0, 1.0)
		var go := clampf(int(Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP)) - int(Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN)), -1.0, 1.0)
		move = Vector2(walk, go).limit_length(1.0) * (0.45 if Input.is_physical_key_pressed(KEY_SHIFT) else 1.0)
