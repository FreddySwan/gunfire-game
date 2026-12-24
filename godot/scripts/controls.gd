class_name Controls extends Node
## Touch, mouse and keyboard. All of them end up in the same few numbers.

const STICK := 62.0
const LOOK := 0.0058

var move := Vector2.ZERO
var look := Vector2.ZERO
var down := {fire = false, jump = false, reload = false, nade = false, skill = false, slide = false, crouch = false, board = false}
var zoom := false
## Asked for once, taken by the next step: a weapon from 1 to 3, or 4 for the next one.
var slot := 0
var toss := false
## The grenade that is thrown next.
var kind := 0
var touch := OS.has_feature("mobile") or OS.has_feature("web_ios") or OS.has_feature("web_android") or DisplayServer.is_touchscreen_available()
var active := true
## Where the stick was put down and where the thumb is now.
var stick := Vector2.ZERO
var knob := Vector2.ZERO
var stick_on := false
## Middle and radius of every button, in the units of the screen.
var buttons := {}
## Buttons that make no sense right now, such as aiming with a knife.
var hidden := {}
## Weapons and grenades in the middle: rectangle and name. The panel that draws them fills this in.
var chips: Array = []
signal pressed(name: String)

var _stick_id := -1
## Fingers that turn the view, and where each one was last. Browsers mix fingers up in `relative`, so it is never used.
var _looks := {}
var _held := {}


func _ready() -> void:
	get_viewport().size_changed.connect(place)
	place()


func place() -> void:
	var s := get_viewport().get_visible_rect().size
	var x := s.x - Ui.inset(get_viewport())
	buttons = {
		fire = [Vector2(x - 208, s.y - 180), 66.0], jump = [Vector2(x - 72, s.y - 86), 46.0], zoom = [Vector2(x - 72, s.y - 198), 42.0], slide = [Vector2(x - 80, s.y - 302), 42.0],
		reload = [Vector2(x - 316, s.y - 74), 38.0], swap = [Vector2(x - 330, s.y - 176), 42.0], skill = [Vector2(x - 294, s.y - 278), 44.0], nade = [Vector2(x - 184, s.y - 316), 42.0],
		menu = [Vector2(x - 46, 44), 32.0], view = [Vector2(x - 118, 44), 32.0], board = [Vector2(x - 190, 44), 32.0],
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
	slot = 0
	stick_on = false
	_stick_id = -1
	_looks.clear()
	_held.clear()


func _button(at: Vector2) -> String:
	for name: String in buttons:
		var b: Array = buttons[name]
		if not hidden.get(name, false) and at.distance_to(b[0]) < b[1] * 1.12:
			return name
	for q: Array in chips:
		if q[0].has_point(at):
			return q[1]
	return ""


func _press(name: String, id: int, at: Vector2) -> void:
	if name.begins_with("slot"):
		slot = int(name.right(1)) + 1
		return
	if name.begins_with("kind"):
		kind = int(name.right(1))
		return
	match name:
		"menu", "view":
			pressed.emit(name)
			return
		"zoom":
			zoom = not zoom
			return
		"swap":
			slot = 4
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
	if name == "fire" or name == "nade":
		_looks[id] = at


func _release(id: int) -> void:
	if _held.has(id):
		var name: String = _held[id]
		if name == "nade":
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
			_press(name, e.index, e.position)
		elif _stick_id < 0 and e.position.x < get_viewport().get_visible_rect().size.x * 0.45:
			_stick_id = e.index
			stick = e.position
			knob = Vector2.ZERO
			stick_on = true
		else:
			_looks[e.index] = e.position
	elif e is InputEventScreenDrag:
		if e.index == _stick_id:
			var d: Vector2 = (e.position - stick) / STICK
			var m := d.length()
			knob = d.limit_length(1.0)
			move = knob / maxf(knob.length(), 0.001) * pace(m)
			move.y = -move.y
		elif _looks.has(e.index):
			look += (e.position - _looks[e.index]) * LOOK
			_looks[e.index] = e.position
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
			slot = 4
	elif e is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		look += e.relative * 0.0024
	elif e is InputEventKey and not e.echo:
		_key(e)


func _key(e: InputEventKey) -> void:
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
		KEY_C, KEY_CTRL:
			down.slide = e.pressed
			down.crouch = e.pressed
		KEY_G:
			if down.nade and not e.pressed:
				toss = true
			down.nade = e.pressed
		KEY_TAB:
			down.board = e.pressed
		KEY_V:
			if e.pressed:
				pressed.emit("view")
		KEY_X:
			if e.pressed:
				slot = 4
		KEY_1, KEY_2, KEY_3:
			if e.pressed:
				slot = e.physical_keycode - KEY_1 + 1
		KEY_4, KEY_5, KEY_6, KEY_7:
			if e.pressed:
				kind = e.physical_keycode - KEY_4
	var held := func(a: Key, b: Key) -> int: return int(Input.is_physical_key_pressed(a) or Input.is_physical_key_pressed(b))
	move = Vector2(held.call(KEY_D, KEY_RIGHT) - held.call(KEY_A, KEY_LEFT), held.call(KEY_W, KEY_UP) - held.call(KEY_S, KEY_DOWN)).limit_length(1.0)
	if Input.is_physical_key_pressed(KEY_SHIFT):
		move *= 0.45
