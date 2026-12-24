extends SceneTree
## The account against a real server: PORT=8099 DATA_DIR=/tmp/gunfire npm run dev:server, then
## godot --headless --path godot -s res://tests/bag.gd -- --server=http://localhost:8099

var bad := 0


func _initialize() -> void:
	_run()


func check(what: String, ok: bool) -> void:
	print("ok   " if ok else "FAIL ", what)
	if not ok:
		bad += 1


func _run() -> void:
	await process_frame
	var items: Array = Pack.new("res://baked/men.bin").head.items
	Prefs.key = ""
	var bag := Bag.new(items)
	root.add_child(bag)
	# The choices of the day must be the ones that the server makes
	for q: Dictionary in Bag.rules.days:
		check("shop of day %d" % q.day, bag.shop(int(q.day)).map(func(n: int) -> String: return items[n].id) == q.shop)
		var all := Bag.missions(int(q.day))
		check("missions of day %d" % q.day, range(3).all(func(n: int) -> bool: return Bag.rules.pool[n].find(all[n]) == int(q.missions[n])))
	check("nobody is logged in", (await bag.ask("me")).get("name") == null and bag.p.is_empty())
	var name := "T%d" % (Time.get_ticks_usec() % 1000000000)
	check("a short password is refused", (await bag.ask("signup", {name = name, password = "short"})).has("error"))
	var m := await bag.ask("signup", {name = name, password = "a long password"})
	check("a new account", bag.who == name and not m.has("error"))
	check("stays logged in", Prefs.key != "" and (await bag.ask("me")).name == name)
	check("starts with a case", bag.p.cases[0] == 1 and bag.p.coins == 200)
	m = await bag.act({a = "open", c = 0})
	var n := bag.item(str(m.get("got")))
	check("a case gives a skin", n >= 0 and bag.have(n) == 1)
	await bag.act({a = "wear", id = items[n].id})
	check("which can be worn", bag.wearing(n) and bag.gear()[Bag.slot_of(items[n])] == n + 1)
	await bag.act({a = "case", c = 1})
	check("coins buy a case", bag.p.coins == 0 and bag.p.cases[1] == 1)
	check("no coins, no case", (await bag.act({a = "case", c = 1})).has("error"))
	await bag.begin()
	m = await bag.finish({ko = 1, out = 0, goals = 0, mins = 1, won = true, cls = [[1, 1, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]})
	check("a match that took no time pays nothing", m.get("r") == null and not m.has("error"))
	await bag.ask("logout", {})
	check("logged out", bag.who == "" and Prefs.key == "" and bag.p.is_empty())
	print("all good" if not bad else "%d checks failed" % bad)
	quit(mini(bad, 1))
