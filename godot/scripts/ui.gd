class_name Ui extends RefCounted
## Fonts, colours and the pieces that all screens are made of.

const INK := Color(0.106, 0.125, 0.086, 0.68)
const DEEP := Color(0.06, 0.07, 0.05, 0.93)
## Ordinary buttons.
const PLATE := Color("56613d")
const PAPER := Color("ece6d3")
## Text on paper and on amber.
const BLACK := Color("1b1e1f")
## Panels in front of a picture, whole pages, cards on a page, and hollows in a panel.
const PANEL := Color(0.125, 0.145, 0.106, 0.93)
const PAGE := Color("1b2016")
const CARD := Color("2c3325")
const DARK := Color(0, 0, 0, 0.25)
const AMBER := Color("e9a92c")
const GREEN := Color("8fd45a")
const RED := Color("ff6a4d")
const TITLES: Array[Color] = [Color("9fb6c3"), Color("d08a4c"), Color("e3edf3"), Color("ffc62e"), Color("ff5fa8"), Color("6ff0ff")]
const SIDES: Array[Color] = [Color("d0682f"), Color("4d8fc6")]
const CELL := 96

static var rubik: FontFile
static var russo: FontFile
## Plain shapes and all icons in one picture. Whatever shares a picture is drawn with one call.
static var sheet: ImageTexture
static var _spots := {}
static var logo: ImageTexture


static func start() -> void:
	if rubik:
		return
	rubik = _font("rubik")
	russo = _font("russo")
	_paint()
	var i := Image.new()
	i.load_svg_from_string(JSON.parse_string(FileAccess.get_file_as_string("res://baked/logo.json")).svg, 1.4)
	i.generate_mipmaps()
	logo = ImageTexture.create_from_image(i)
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


## Drawn once like the icons: a rounded square, its frame, a coin and a star.
const SHAPES := ["<rect x='2' y='2' width='124' height='124' rx='38' fill='#fff'/>", "<rect x='6' y='6' width='116' height='116' rx='34' fill='none' stroke='#fff' stroke-width='9'/>",
	"<circle cx='64' cy='64' r='60' fill='#ffc928'/><circle cx='64' cy='64' r='49' fill='#d99a1c'/><circle cx='64' cy='64' r='37' fill='#ffe27a'/>", "<path d='M64 4l15 42 45 1.500-36 27 13 43-37-26-37 26 13-43-36-27 45-1.500z' fill='#fff'/>"]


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
	for k in SHAPES.size():
		var q := Image.new()
		q.load_svg_from_string("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"128\" height=\"128\" viewBox=\"0 0 128 128\">%s</svg>" % SHAPES[k])
		q.convert(Image.FORMAT_RGBA8)
		q.fix_alpha_edges()
		i.blit_rect(q, Rect2i(0, 0, 128, 128), Vector2i(512 + k * 128, 0))
	var n := 0
	for id: String in icons:
		var q := Image.new()
		var body: String = icons[id]
		body = body.replace("class=\"b\"", "fill=\"#10130d\"")
		q.load_svg_from_string("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"88\" height=\"88\" viewBox=\"0 0 24 24\" fill=\"#fff\">%s</svg>" % body)
		q.convert(Image.FORMAT_RGBA8)
		# Edges stay white, or they would look dark once the picture is made smaller
		var at := Vector2i(n % 10 * CELL + 4, 128 + n / 10 * CELL + 4)
		q.fix_alpha_edges()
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


static func plate(color: Color, round := 4, pad := 12, edge := Color.TRANSPARENT) -> StyleBoxFlat:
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
	b.add_theme_font_override("font", russo if main else rubik)
	b.add_theme_font_size_override("font_size", 23 if main else 19)
	if main:
		cut(b)
	else:
		tint(b, PLATE, Color.WHITE)
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.pressed.connect(run)
	return b


## The amber button with two corners cut off: the one thing to do on a screen.
static func cut(b: Button) -> void:
	_ink(b, BLACK)
	for q: Array in [["normal", AMBER, 5], ["hover", AMBER.lightened(0.15), 5], ["pressed", AMBER.darkened(0.08), 2], ["disabled", Color(AMBER, 0.35), 0], ["focus", AMBER, 5]]:
		var s := StyleBoxFlat.new()
		s.bg_color = q[1]
		s.corner_detail = 1
		s.corner_radius_top_left = 12
		s.corner_radius_bottom_right = 12
		s.border_color = Color("a8741a")
		s.border_width_bottom = q[2]
		s.set_content_margin_all(8)
		s.content_margin_left = 18
		s.content_margin_right = 18
		b.add_theme_stylebox_override(q[0], s)


static func _ink(b: Button, ink: Color) -> void:
	for k in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color", "icon_normal_color", "icon_hover_color", "icon_pressed_color"]:
		b.add_theme_color_override(k, ink)
	b.add_theme_color_override("font_disabled_color", Color(ink, 0.5))
	b.add_theme_color_override("icon_disabled_color", Color(ink, 0.5))


static func tint(b: Button, back: Color, ink: Color, edge := Color.TRANSPARENT) -> void:
	for q: Array in [["normal", back], ["hover", back.lightened(0.1)], ["pressed", back.darkened(0.2)], ["disabled", Color(back, back.a * 0.45)], ["focus", back]]:
		b.add_theme_stylebox_override(q[0], plate(q[1], 4, 10, edge))
	_ink(b, ink)


## What is chosen among several things is dark on paper with an amber edge.
static func pick(b: Button, on: bool, back := CARD) -> void:
	tint(b, PAPER if on else back, BLACK if on else Color.WHITE, AMBER if on else Color.TRANSPARENT)


## Text that can be tapped.
static func link(text: String, run: Callable) -> Button:
	var b := button(text, run, false, 44)
	for k in ["normal", "hover", "pressed", "disabled", "focus"]:
		b.add_theme_stylebox_override(k, plate(Color.TRANSPARENT, 0, 8))
	b.add_theme_font_size_override("font_size", 17)
	b.draw.connect(func() -> void:
		var long := rubik.get_string_size(b.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x
		b.draw_rect(Rect2((b.size.x - long) / 2.0, b.size.y / 2.0 + 11, long, 1.5), PAPER))
	return b


## A few words side by side, one of them chosen. `run` hears its number.
static func seg(names: Array, now: int, run: Callable, tall := 46) -> Control:
	var box := PanelContainer.new()
	box.add_theme_stylebox_override("panel", plate(DARK, 4, 3))
	var all := row(3)
	box.add_child(all)
	for n in names.size():
		var b := button(TranslationServer.translate(names[n]), run.bind(n), false, tall - 6)
		b.add_theme_font_size_override("font_size", 16)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.clip_text = true
		tint(b, PAPER if n == now else Color(1, 1, 1, 0.0), BLACK if n == now else Color.WHITE)
		for k in ["normal", "hover", "pressed", "focus"]:
			b.get_theme_stylebox(k).set_content_margin_all(3)
		all.add_child(b)
	return box


static func field(hint: String, text := "", most := 14, tall := 48) -> LineEdit:
	var e := LineEdit.new()
	e.placeholder_text = TranslationServer.translate(hint)
	e.text = text
	e.max_length = most
	e.custom_minimum_size.y = tall
	e.add_theme_font_override("font", rubik)
	e.add_theme_font_size_override("font_size", 19)
	e.add_theme_stylebox_override("normal", plate(PAPER, 4, 12))
	e.add_theme_stylebox_override("focus", plate(Color.TRANSPARENT, 4, 12, AMBER))
	e.add_theme_stylebox_override("read_only", plate(PAPER, 4, 12))
	e.add_theme_color_override("font_color", BLACK)
	e.add_theme_color_override("caret_color", BLACK)
	e.add_theme_color_override("font_placeholder_color", Color(BLACK, 0.5))
	return e


## A dark panel with light marks in its corners.
static func panel(inside: Control, pad := 18, color := PANEL, marks := true) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", plate(color, 5, pad))
	p.add_child(inside)
	if marks:
		p.draw.connect(func() -> void:
			var c := Color(PAPER, 0.5)
			for x: float in [0.0, p.size.x]:
				for y: float in [0.0, p.size.y]:
					p.draw_rect(Rect2(x - (18.0 if x else 0.0), y - (2.0 if y else 0.0), 18, 2), c)
					p.draw_rect(Rect2(x - (2.0 if x else 0.0), y - (18.0 if y else 0.0), 2, 18), c))
	return p


## A heading behind three amber stripes, as on barriers.
static func head(text: String, size := 28) -> Control:
	var h := row(12)
	var mark := Control.new()
	mark.custom_minimum_size = Vector2(size, size * 0.75)
	mark.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	mark.mouse_filter = Control.MOUSE_FILTER_IGNORE
	mark.draw.connect(func() -> void:
		var high := mark.size.y
		for k in 3:
			var x := k * size * 0.32
			mark.draw_colored_polygon(PackedVector2Array([Vector2(x, high), Vector2(x + high * 0.6, 0), Vector2(x + high * 0.6 + size * 0.17, 0), Vector2(x + size * 0.17, high)]), AMBER))
	h.add_child(mark)
	h.add_child(label(text, size, PAPER, true))
	return h


static func badge(on: CanvasItem, at: Rect2, icon_id: String, color: Color, title := 0, level := 0, face: Texture2D = null, dim := false) -> void:
	var frame := TITLES[title] if not dim else Color("5d6060")
	on.draw_texture_rect_region(sheet, at, Rect2(512, 0, 128, 128), color if not dim else Color("3a3d3d"))
	if icon_id == "me" and face and not dim:
		var r := PackedVector2Array()
		var uv := PackedVector2Array()
		var inner := at.grow(-at.size.x * 0.05)
		for k in 24:
			var a := TAU * (k + 0.5) / 24.0
			var c := Vector2(cos(a), sin(a))
			var q := (c / maxf(absf(c.x), absf(c.y)) * 0.5).lerp(c * 0.5, 0.42)
			r.append(inner.get_center() + q * inner.size)
			uv.append(q + Vector2(0.5, 0.5))
		on.draw_colored_polygon(r, Color.WHITE, uv, face)
	else:
		Ui.sign(on, "badge_" + icon_id, at.get_center(), at.size.x * 0.62, (BLACK if color.get_luminance() > 0.6 else PAPER) if not dim else Color("8b8f8c"))
	on.draw_texture_rect_region(sheet, at, Rect2(640, 0, 128, 128), frame)
	if level:
		var small := Rect2(at.end - at.size * 0.36, at.size * 0.44)
		on.draw_texture_rect_region(sheet, small.grow(2), Rect2(512, 0, 128, 128), frame)
		on.draw_texture_rect_region(sheet, small, Rect2(512, 0, 128, 128), BLACK)
		words(on, str(level), Rect2(small.position + Vector2(0, small.size.y * 0.16), small.size), int(small.size.y * 0.62), Color.WHITE)


## The same as a piece of a screen.
static func badge_box(size: float, icon_id: String, color: Color, title := 0, level := 0, face: Texture2D = null, dim := false) -> Control:
	return drawn(Vector2(size, size), func(c: Control) -> void: badge(c, Rect2(Vector2.ZERO, Vector2(size, size)), icon_id, color, title, level, face, dim))


## A piece of a screen that `how` draws.
static func drawn(size: Vector2, how: Callable) -> Control:
	var c := Control.new()
	c.custom_minimum_size = size
	c.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	c.draw.connect(how.bind(c))
	return c


static func coin(on: CanvasItem, at: Vector2, size: float) -> void:
	on.draw_texture_rect_region(sheet, Rect2(at - Vector2(size, size) / 2.0, Vector2(size, size)), Rect2(768, 0, 128, 128))


static func star(on: CanvasItem, at: Vector2, size: float, color: Color) -> void:
	on.draw_texture_rect_region(sheet, Rect2(at - Vector2(size, size) / 2.0, Vector2(size, size)), Rect2(896, 0, 128, 128), color)


## A line of text in the middle of a place, smaller when it would not fit. Returns where the next one starts.
static func words(on: CanvasItem, text: String, at: Rect2, size: int, color := PAPER, bold := false, side := HORIZONTAL_ALIGNMENT_CENTER) -> float:
	var font := russo if bold else rubik
	while size > 9 and font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x > at.size.x:
		size -= 1
	var long := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	var x := at.position.x + (0.0 if side == HORIZONTAL_ALIGNMENT_LEFT else (at.size.x - long) * (0.5 if side == HORIZONTAL_ALIGNMENT_CENTER else 1.0))
	on.draw_string(font, Vector2(x, at.position.y + size * 0.95), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)
	return at.position.y + size * 1.25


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
	var bar := s.get_v_scroll_bar()
	bar.add_theme_stylebox_override("scroll", plate(Color(0, 0, 0, 0.2), 3, 3))
	for k in ["grabber", "grabber_highlight", "grabber_pressed"]:
		bar.add_theme_stylebox_override(k, plate(Color(PAPER, 0.35), 3, 3))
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
