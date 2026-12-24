extends SceneTree
## Plays matches between bots without a picture: godot --headless --path godot -s res://tests/match.gd


func _init() -> void:
	var p := Pack.new("res://baked/valley.bin")
	var guns: Array = Pack.new("res://baked/men.bin").head.weapons
	var v := Valley.new(p)
	var bad := 0
	for seed in [3, 11]:
		var m := Match.new(v, guns, p.head.names, seed)
		var n := {}
		var worst := 0
		var sum := 0
		var stuck := 0
		var spot := {}
		while m.phase != "done" and m.tick < 30 * 620:
			var t := Time.get_ticks_usec()
			m.step()
			t = Time.get_ticks_usec() - t
			sum += t
			worst = maxi(worst, t)
			for e in m.events:
				n[e.e] = n.get(e.e, 0) + 1
			for f in m.fighters:
				var c := v.cell_at(f.x, f.z)
				if is_nan(f.x) or c < 0 or v.heights[c] == Valley.WALL or f.y < v.floors[c] - 0.01:
					bad += 1
				# Nobody who is on the way somewhere may stand still for long
				if m.tick % 300 == 0:
					var at := Vector2(f.x, f.z)
					if spot.has(f.id) and f.alive and f.brain._moving and v.point_at(f.x, f.z) < 0 and at.distance_to(spot[f.id]) < 0.8:
						stuck += 1
						print("stuck ", f.id, " ", at, " ", f.brain._way)
					spot[f.id] = at
		print("score ", m.score, " after ", roundi(m.time), " s, step ", sum / m.tick, " us on average, ", worst, " at most, stuck ", stuck, " ", n)
		if m.phase != "done" or n.get("ko", 0) < 40 or n.get("take", 0) < 8 or stuck > 6:
			bad += 1
	print("FAILED" if bad else "passed", " ", bad)
	quit(1 if bad else 0)
