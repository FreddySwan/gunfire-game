class_name Thumbs extends RefCounted
## Pictures of all weapons, drawn once when the game starts.

const WIDE := 256
const HIGH := 128
const ACROSS := 4


## Takes two frames.
static func make(on: Node, kit: Soldier.Kit) -> void:
	var n := kit.guns.size()
	var down := ceili(float(n) / ACROSS)
	var port := SubViewport.new()
	port.size = Vector2i(ACROSS * WIDE, down * HIGH)
	port.own_world_3d = true
	port.transparent_bg = true
	port.render_target_update_mode = SubViewport.UPDATE_ONCE
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = down
	cam.position = Vector3(ACROSS, -down / 2.0, 20.0)
	cam.far = 60.0
	port.add_child(cam)
	for k in n:
		var s := kit.guns[k]
		var mat := kit.material()
		kit.dye_gun(mat, k, 0, false)
		var at: int = s.clips.idle.at
		mat.set_shader_parameter("pose", Vector4(at, at, 0, -1))
		var m := MeshInstance3D.new()
		m.mesh = s.lods[0]
		m.material_override = mat
		m.custom_aabb = AABB(Vector3.ONE * -9.0, Vector3.ONE * 18.0)
		var box: AABB = s.lods[0].get_aabb()
		var size := minf(1.86 / maxf(0.1, box.size.z), 0.92 / maxf(0.1, box.size.y))
		# The barrel points along -Z: turned so that it looks to the left
		var turn := Basis(Vector3.UP, PI / 2.0).scaled(Vector3.ONE * size)
		var middle := turn * (box.get_center() * 1.0)
		m.transform = Transform3D(turn, Vector3(k % ACROSS * 2 + 1, -(k / ACROSS) - 0.5, 0) - middle) * s.hold.affine_inverse()
		port.add_child(m)
	on.add_child(port)
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	var i := port.get_texture().get_image()
	i.convert(Image.FORMAT_RGBA8)
	port.queue_free()
	# Weapons are nearly black, and so are the panels they are shown on
	var raw := i.get_data()
	for k in range(0, raw.size(), 4):
		if raw[k + 3]:
			for c in 3:
				raw[k + c] = int(255.0 * minf(1.0, 0.32 + pow(raw[k + c] / 255.0, 0.7) * 1.3))
	i = Image.create_from_data(i.get_width(), i.get_height(), false, Image.FORMAT_RGBA8, raw)
	Ui.add_guns(i, WIDE, HIGH)
