extends SceneTree
## Plays matches between bots without a picture: godot --headless --path godot -s res://tests/match.gd


func _init() -> void:
	var only := OS.get_cmdline_user_args()
	var rules := Rules.new(Pack.new("res://baked/men.bin").head)
	var bad := 0
	for id in only if only else ["valley", "harbour", "bazaar", "glacier", "brine", "fair", "peak"]:
		var p := Pack.new("res://baked/%s.bin" % id)
		var v := Valley.new(p)
		for seed in [3, 11]:
			bad += play(id, Match.new(v, rules, p.head.names, seed))
	print("FAILED" if bad else "passed", " ", bad)
	quit(1 if bad else 0)


func play(id: String, m: Match) -> int:
	var v := m.valley
	var bad := 0
	var n := {}
	var kinds := {}
	var worst := 0
	var sum := 0
	var stuck := 0
	var spot := {}
	while m.phase != "done" and m.tick < 30 * 700:
		var t := Time.get_ticks_usec()
		m.step()
		t = Time.get_ticks_usec() - t
		sum += t
		worst = maxi(worst, t)
		for e in m.events:
			n[e.e] = n.get(e.e, 0) + 1
			if e.e == "ko":
				kinds[e.w] = kinds.get(e.w, 0) + 1
		for f in m.fighters:
			var c := v.cell_at(f.x, f.z)
			if is_nan(f.x) or c < 0 or v.heights[c] == Valley.WALL or f.y < v.floors[c] - (0.01 if f.ground else Valley.STEP) or f.hp > f.kind.hp + 0.01:
				bad += 1
				if bad < 4:
					print("wrong place or health: ", f.kind.id, " ", Vector3(f.x, f.y, f.z), " floor ", v.floors[c], " hp ", f.hp, " of ", f.kind.hp, " vault ", f.vault)
			# Nobody who is on the way somewhere may stand still for long
			if m.tick % 300 == 0:
				var at := Vector2(f.x, f.z)
				if spot.has(f.id) and f.alive and f.brain._moving and not f.uses("siege") and v.point_at(f.x, f.z) < 0 and at.distance_to(spot[f.id]) < 0.8:
					stuck += 1
					print("stuck ", f.id, " ", at, " ", f.brain._way)
				spot[f.id] = at
	print(id, " ", m.score, " after ", roundi(m.time), " s, step ", sum / m.tick, " us on average, ", worst, " at most, stuck ", stuck, " ", n, " knocked out with ", kinds)
	if m.phase != "done" or n.get("ko", 0) < 40 or n.get("take", 0) < 5 or stuck > 6 or kinds.size() < 15:
		bad += 1
	return bad
