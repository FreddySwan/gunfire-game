class_name Pack extends RefCounted
## Reads the files that godot/tools/bake.ts writes: a table of contents, then plain numbers.

var head: Dictionary
var _raw: PackedByteArray
var _from := 0


## A map that a browser has just loaded. The next pack is read from here.
static var given := PackedByteArray()


func _init(path: String) -> void:
	var raw := FileAccess.get_file_as_bytes(path) if given.is_empty() else given
	given = PackedByteArray()
	_raw = raw.decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var long := _raw.decode_u32(0)
	head = JSON.parse_string(_raw.slice(4, 4 + long).get_string_from_utf8())
	_from = 4 + long


func bytes(at: Array) -> PackedByteArray:
	return _raw.slice(_from + int(at[0]), _from + int(at[0]) + int(at[1]))


func floats(at: Array) -> PackedFloat32Array:
	return bytes(at).to_float32_array()


func ints(at: Array) -> PackedInt32Array:
	return bytes(at).to_int32_array()


## A shape with everything the shaders need. `null` where nothing was drawn.
func mesh(d: Variant) -> ArrayMesh:
	return _made(_arrays(d)) if d != null else null


## Several shapes in one, so that they are drawn together.
func join(all: Array) -> ArrayMesh:
	var a := _arrays(all[0])
	for d: Dictionary in all.slice(1):
		var from: int = a[Mesh.ARRAY_VERTEX].size()
		var b := _arrays(d)
		for k in a.size():
			if k == Mesh.ARRAY_INDEX:
				var more: PackedInt32Array = b[k]
				for n in more.size():
					more[n] += from
				a[k].append_array(more)
			elif a[k] != null:
				a[k].append_array(b[k])
	return _made(a)


func _arrays(d: Dictionary) -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = bytes(d.pos).to_vector3_array()
	a[Mesh.ARRAY_NORMAL] = bytes(d.nor).to_vector3_array()
	a[Mesh.ARRAY_TEX_UV] = bytes(d.uv).to_vector2_array()
	a[Mesh.ARRAY_CUSTOM0] = floats(d.look)
	a[Mesh.ARRAY_INDEX] = ints(d.ix)
	if d.has("pull"):
		a[Mesh.ARRAY_CUSTOM1] = floats(d.pull)
	return a


static func _made(a: Array) -> ArrayMesh:
	var kind := Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES | (Mesh.ARRAY_CUSTOM_RG_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	if a[Mesh.ARRAY_CUSTOM1] != null:
		kind |= Mesh.ARRAY_CUSTOM_R_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM1_SHIFT
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a, [], {}, kind)
	return m


## A shape that is only corners.
func plain(d: Dictionary) -> ArrayMesh:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = bytes(d.pos).to_vector3_array()
	a[Mesh.ARRAY_INDEX] = ints(d.ix)
	var m := ArrayMesh.new()
	if not a[Mesh.ARRAY_INDEX].is_empty():
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return m


## Gives the memory back once everything has been taken out.
func close() -> void:
	_raw = PackedByteArray()
	head = {}
