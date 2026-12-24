class_name Ui extends RefCounted
## Fonts, colours and the pieces that all screens are made of.

const INK := Color(0.078, 0.094, 0.066, 0.72)
const DEEP := Color(0.06, 0.07, 0.05, 0.93)
const PLATE := Color(0.16, 0.18, 0.13, 0.95)
const PAPER := Color("f2ecd9")
const AMBER := Color("e9a92c")
const GREEN := Color("8fd45a")
const RED := Color("ff6a4d")
const SIDES: Array[Color] = [Color("d0682f"), Color("4d8fc6")]
const CELL := 96

static var rubik: FontFile
static var russo: FontFile
## Plain shapes and all icons in one picture. Whatever shares a picture is drawn with one call.
static var sheet: ImageTexture
static var _spots := {}


static func start() -> void:
	if rubik:
		return
	rubik = _font("rubik")
	russo = _font("russo")
	_paint()
	var t := Translation.new()
	t.locale = "uk"
	var words: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://baked/uk.json"))
	words.merge(Words.UK, true)
	for k: String in words:
		t.add_message(k, words[k])
	TranslationServer.add_translation(t)


static func _font(name: String) -> FontFile:
	var f: FontFile = load("res://baked/%s_latin.woff2" % name)
	f.fallbacks = [load("res://baked/%s_cyrillic.woff2" % name)]
	return f


## White, a disc and two rings on top, icons in rows below.
static func _paint() -> void:
	var icons: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://baked/icons.json"))
	icons.merge(Words.ICONS)
	var i := Image.create_empty(1024, 128 + ceili(icons.size() / 10.0) * CELL, false, Image.FORMAT_RGBA8)
	for y in 128:
		for x in 128:
			var r := Vector2(x - 63.5, y - 63.5).length()
			i.set_pixel(x, y, Color.WHITE)
			i.set_pixel(x + 128, y, Color(1, 1, 1, clampf(62.0 - r, 0.0, 1.0)))
			i.set_pixel(x + 256, y, Color(1, 1, 1, clampf(minf(62.0 - r, r - 56.0), 0.0, 1.0)))
			i.set_pixel(x + 384, y, Color(1, 1, 1, clampf(minf(62.0 - r, r - 50.0), 0.0, 1.0)))
	var n := 0
	for id: String in icons:
		var q := Image.new()
		var body: String = icons[id]
		body = body.replace("class=\"b\"", "fill=\"#10130d\"")
		q.load_svg_from_string("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"88\" height=\"88\" viewBox=\"0 0 24 24\" fill=\"#fff\">%s</svg>" % body)
		q.convert(Image.FORMAT_RGBA8)
		# Edges stay white, or they would look dark once the picture is made smaller
		var at := Vector2i(n % 10 * CELL + 4, 128 + n / 10 * CELL + 4)
		if not id.begins_with("badge"):
			for y in q.get_height():
				for x in q.get_width():
					q.set_pixel(x, y, Color(1, 1, 1, q.get_pixel(x, y).a))
		i.blit_rect(q, Rect2i(0, 0, 88, 88), at)
		_spots[id] = Rect2(at.x, at.y, 88, 88)
		n += 1
	i.generate_mipmaps()
	sheet = ImageTexture.create_from_image(i)


static func icon(id: String) -> AtlasTexture:
	var a := AtlasTexture.new()
	a.atlas = sheet
	a.region = _spots.get(id, Rect2(0, 0, 4, 4))
	return a


static func box(on: CanvasItem, at: Rect2, color: Color) -> void:
	on.draw_texture_rect_region(sheet, at, Rect2(32, 32, 64, 64), color)


static func circle(on: CanvasItem, at: Vector2, r: float, fill: Color, edge: Color, wide := 2.5) -> void:
	var half := Vector2(r, r) * 64.0 / 62.0
	on.draw_texture_rect_region(sheet, Rect2(at - half, half * 2.0), Rect2(128, 0, 128, 128), fill)
	if edge.a > 0.0:
		on.draw_texture_rect_region(sheet, Rect2(at - half, half * 2.0), Rect2(384 if wide / r > 0.13 else 256, 0, 128, 128), edge)


static func sign(on: CanvasItem, id: String, at: Vector2, size: float, color: Color) -> void:
	if _spots.has(id):
		on.draw_texture_rect_region(sheet, Rect2(at - Vector2(size, size) / 2.0, Vector2(size, size)), _spots[id], color)


# --- Pieces of screens ---


static func plate(color: Color, round := 8, pad := 12, edge := Color.TRANSPARENT) -> StyleBoxFlat:
	var b := StyleBoxFlat.new()
	b.bg_color = color
	b.set_corner_radius_all(round)
	b.set_content_margin_all(pad)
	if edge.a > 0.0:
		b.border_color = edge
		b.set_border_width_all(2)
	return b


static func label(text: String, size := 20, color := PAPER, bold := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", russo if bold else rubik)
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func note(text: String, size := 16) -> Label:
	var l := label(text, size, Color(PAPER, 0.75))
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


static func button(text: String, run: Callable, main := false, tall := 58) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size.y = tall
	b.add_theme_font_override("font", rubik)
	b.add_theme_font_size_override("font_size", 22)
	tint(b, AMBER if main else PLATE, Color("1b1e14") if main else PAPER)
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(run)
	return b


static func tint(b: Button, back: Color, ink: Color, edge := Color.TRANSPARENT) -> void:
	for q: Array in [["normal", back], ["hover", back.lightened(0.08)], ["pressed", back.darkened(0.2)], ["disabled", Color(back, back.a * 0.45)], ["focus", back]]:
		b.add_theme_stylebox_override(q[0], plate(q[1], 8, 12, edge))
	for k in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "icon_normal_color", "icon_hover_color", "icon_pressed_color"]:
		b.add_theme_color_override(k, ink)
	b.add_theme_color_override("font_disabled_color", Color(ink, 0.4))
	b.add_theme_color_override("icon_disabled_color", Color(ink, 0.4))


static func column(gap := 12) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", gap)
	return v


static func row(gap := 12) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", gap)
	return h


static func full(c: Control) -> Control:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	return c


static func scroll(inside: Control) -> ScrollContainer:
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.size_flags_vertical = Control.SIZE_EXPAND_FILL
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	inside.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.add_child(inside)
	return s


## Space that cut corners and cameras of a screen take on the left and right, in the units of the picture.
static func inset(on: Viewport) -> float:
	if not OS.has_feature("mobile"):
		return 0.0
	var safe := DisplayServer.get_display_safe_area()
	var all := DisplayServer.screen_get_size()
	if all.x <= 0 or all.x < all.y:
		return 0.0
	return maxf(safe.position.x, all.x - safe.end.x) / all.x * on.get_visible_rect().size.x


## How many units the screen is high. Phones get fewer, so that text and buttons stay large enough for thumbs.
static func fit(win: Window) -> void:
	var px := DisplayServer.window_get_size()
	var high := 800.0
	if OS.has_feature("web"):
		high = clampf(minf(px.x, px.y) / maxf(1.0, DisplayServer.screen_get_scale()) * 0.64 + 320.0, 540.0, 800.0)
	elif OS.has_feature("mobile"):
		high = clampf(minf(px.x, px.y) / maxf(100.0, DisplayServer.screen_get_dpi()) * 160.0 * 0.64 + 320.0, 540.0, 800.0)
	var size := Vector2i(roundi(high * 1.6), roundi(high))
	if win.content_scale_size != size:
		win.content_scale_size = size


## Adds pictures of the weapons to the sheet: a row of equal pictures, side by side.
static func add_guns(all: Image, wide: int, high: int) -> void:
	var i := sheet.get_image()
	i.clear_mipmaps()
	var y := i.get_height()
	var n := all.get_width() / wide * (all.get_height() / high)
	var across := i.get_width() / wide
	i.crop(i.get_width(), y + ceili(float(n) / across) * high)
	for k in n:
		var from := Rect2i(k % (all.get_width() / wide) * wide, k / (all.get_width() / wide) * high, wide, high)
		var at := Vector2i(k % across * wide, y + k / across * high)
		i.blit_rect(all, from, at)
		_spots["gun%d" % k] = Rect2(at, Vector2(wide, high))
	i.generate_mipmaps()
	sheet.set_image(i)


## A weapon, fitted into a rectangle.
static func gun(on: CanvasItem, n: int, at: Rect2, color := Color.WHITE) -> void:
	var from: Rect2 = _spots.get("gun%d" % n, Rect2(0, 0, 4, 4))
	var k := minf(at.size.x / from.size.x, at.size.y / from.size.y)
	on.draw_texture_rect_region(sheet, Rect2(at.get_center() - from.size * k / 2.0, from.size * k), from, color)
