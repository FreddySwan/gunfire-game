class_name Rules extends RefCounted
## Weapons, classes, skills and grenades with their numbers. They come from src/sim/config.ts of the browser game, and keep their
## positions in the lists, because the server and saved skins count by them.

const FIRE_RAY := 0
const LOB := 1
const HONK := 2
const MELEE := 3


class Gun:
	var num := 0
	var id := ""
	var name := ""
	var blurb := ""
	var about := ""
	var kind := 0
	var dmg := 0.0
	var rate := 0.0
	var mag := 0
	var reload := 0.0
	var spread := 0.0
	var run := 0.0
	var bloom := 0.0
	var kick := 0.0
	var sway := 0.0
	var pellets := 1
	var reach := 0.0
	var speed := 0.0
	var zoom := 0.0
	var spare := 0
	var shell := 0.0
	var blast := 0.0
	var ramp := false
	var pierce := false
	var slow := 0.0
	var mark := 0.0
	var rush := 0.0
	var heal := 0.0
	var wreck := 1.0
	var punch := false
	var burn := false

	func _init(n: int, w: Dictionary) -> void:
		num = n
		id = w.id
		name = w.name
		blurb = w.blurb
		about = w.get("about", "")
		kind = ["ray", "lob", "honk", "melee"].find(w.kind)
		reach = w.range
		mag = int(w.mag)
		spare = int(w.spare)
		pellets = int(w.pellets)
		for k: String in ["dmg", "rate", "reload", "spread", "run", "bloom", "kick", "sway", "speed", "zoom"]:
			set(k, float(w[k]))
		for k: String in ["shell", "blast", "slow", "mark", "rush", "heal", "wreck"]:
			if w.has(k):
				set(k, float(w[k]))
		for k: String in ["ramp", "pierce", "punch", "burn"]:
			set(k, w.get(k, false))


class Kind:
	## One class of fighters.
	var num := 0
	var id := ""
	var name := ""
	var blurb := ""
	var flaw := ""
	var arms: PackedInt32Array
	var second := -1
	var kin := 0
	var hp := 100.0
	var soak := 0.7
	var heavy := false
	var price := 0
	var armor := 0.0
	var speed := 1.0
	var jumps := 1
	var load := 1.0
	var take := 1.0
	var skill: Skill

	func _init(n: int, c: Dictionary, s: Skill) -> void:
		num = n
		id = c.id
		name = c.name
		blurb = c.blurb
		flaw = c.flaw
		arms = PackedInt32Array(c.arms)
		second = int(c.p)
		kin = int(c.kin)
		heavy = c.heavy
		price = int(c.price)
		jumps = int(c.jumps)
		skill = s
		for k: String in ["hp", "soak", "armor", "speed", "load", "take"]:
			set(k, float(c[k]))


class Skill:
	var num := 0
	var id := ""
	var name := ""
	var blurb := ""
	var cool := 0.0
	var time := 0.0
	## Seconds between two dashes, when the skill is one.
	var dash := false
	var jet := false


class Nade:
	var id := ""
	var name := ""
	var blurb := ""
	var speed := 0.0
	var fuse := 0.0
	var splat := false


var guns: Array[Gun] = []
var classes: Array[Kind] = []
var skills: Array[Skill] = []
var nades: Array[Nade] = []
var melee := 0
var basic := 5


func _init(d: Dictionary) -> void:
	for w: Dictionary in d.weapons:
		if w.id == "wrench":
			melee = guns.size()
		guns.append(Gun.new(guns.size(), w))
	for s: Dictionary in d.skills:
		var q := Skill.new()
		q.num = skills.size()
		q.id = s.id
		q.name = s.name
		q.blurb = s.blurb
		q.cool = s.cool
		q.time = s.time
		q.dash = s.id in ["dash", "blitz"]
		q.jet = s.id == "jet"
		skills.append(q)
	for c: Dictionary in d.classes:
		classes.append(Kind.new(classes.size(), c, skills[int(c.skill)]))
	for n: Dictionary in d.nades:
		var q := Nade.new()
		q.id = n.id
		q.name = n.name
		q.blurb = n.blurb
		q.speed = n.speed
		q.fuse = n.fuse
		q.splat = n.get("splat", false)
		nades.append(q)
	basic = int(d.basic)
