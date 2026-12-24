class_name Net extends Node
## The connection to the game server. It comes back on its own after a break and finds the same room and seat again.

signal lobby
signal started
signal failed(why: String)
signal paid(what: Dictionary)

const HOST := "gunfire-game-production.up.railway.app"

## The last thing the server said about the room, or empty.
var room := {}
## How the match was announced: seats, names, map.
var go := {}
## Updates that the match has not read yet, each with the time it came at.
var fresh: Array[Dictionary] = []
var ping := 0
## Whether there is a server at all.
var there := true
## Whether the connection is gone right now.
var broken := false
## Who this is for the server, so that a break in the connection does not cost the seat.
var token := ""
var _ws: WebSocketPeer
## The last connection, until its goodbye is out.
var _gone: WebSocketPeer
var _code := ""
var _on := false
var _open := false
var _tries := 0
var _wait := 0.0
var _beat := 0.0


## Address of the server: the page's own in a browser, otherwise the public one. `--server=` replaces it in tests.
static func address() -> String:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--server="):
			return a.trim_prefix("--server=")
	if OS.has_feature("web"):
		var own: Variant = JavaScriptBridge.eval("(/^https?:/.test(document.baseURI) ? new URL(document.baseURI).origin : '')")
		if own:
			return str(own)
	return "https://" + HOST


## A page may lie somewhere without a server, and then there is nothing to connect to.
func _ready() -> void:
	if not OS.has_feature("web"):
		return
	there = false
	var ask := HTTPRequest.new()
	add_child(ask)
	ask.request_completed.connect(func(_r: int, code: int, _h: PackedStringArray, body: PackedByteArray) -> void:
		var said: Variant = JSON.parse_string(body.get_string_from_utf8()) if code == 200 and body.size() < 200 else null
		if said is Dictionary and said.get("ok"):
			there = true
			lobby.emit()
		ask.queue_free())
	if ask.request(address() + "/health") != OK:
		ask.queue_free()


static func now() -> float:
	return Time.get_ticks_usec() / 1e6


## Opens a new room, or joins one by its code.
func enter(code := "") -> void:
	leave()
	if not token:
		# Two windows of one browser are two players
		if Prefs.token.length() < 8 or OS.has_feature("web"):
			Prefs.token = Crypto.new().generate_random_bytes(12).hex_encode()
			Prefs.save()
		token = Prefs.token
	_code = code.to_upper()
	_on = true
	_tries = 0
	_dial()


func leave() -> void:
	if _ws:
		say({t = "leave"})
		_ws.close()
		_gone = _ws
	_ws = null
	_on = false
	_open = false
	broken = false
	room = {}
	go = {}
	fresh.clear()


func busy() -> bool:
	return _on


func hosting() -> bool:
	return not room.is_empty() and room.host == room.you


func say(m: Dictionary) -> void:
	if _ws and _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		_ws.send_text(JSON.stringify(m))


func _dial() -> void:
	_open = false
	_ws = WebSocketPeer.new()
	_ws.inbound_buffer_size = 1 << 20
	_ws.max_queued_packets = 4096
	if Prefs.key and not OS.has_feature("web"):
		_ws.handshake_headers = PackedStringArray(["Cookie: gunfire=" + Prefs.key])
	if _ws.connect_to_url(address().replace("http", "ws") + "/ws") != OK:
		_ws = null
		_wait = 1.0


func _process(dt: float) -> void:
	if _gone:
		_gone.poll()
		if _gone.get_ready_state() == WebSocketPeer.STATE_CLOSED:
			_gone = null
	if not _on:
		return
	if not _ws:
		_wait -= dt
		if _wait <= 0.0:
			_dial()
		return
	_ws.poll()
	var state := _ws.get_ready_state()
	if state == WebSocketPeer.STATE_OPEN:
		if not _open:
			_open = true
			_tries = 0
			broken = false
			var me := {t = "join" if _code else "create", name = Prefs.name if Prefs.name else tr("Player"), token = token, look = [0, 0, 0, 0], badge = Prefs.badge}
			if _code:
				me.code = _code
			say(me)
		_beat -= dt
		if _beat <= 0.0:
			_beat = 2.0
			say({t = "ping", n = Time.get_ticks_msec()})
		while _on and _ws and _ws.get_available_packet_count():
			var m: Variant = JSON.parse_string(_ws.get_packet().get_string_from_utf8())
			if m is Dictionary:
				_hear(m)
	elif state == WebSocketPeer.STATE_CLOSED:
		_ws = null
		_tries += 1
		broken = true
		if _tries > 8 or (_code == "" and _tries > 2):
			leave()
			failed.emit("Could not reach the server.")
			return
		_wait = minf(4.0, 0.4 * _tries)


func _hear(m: Dictionary) -> void:
	match m.get("t"):
		"lobby":
			room = m
			_code = m.code
			if not m.playing:
				go = {}
				fresh.clear()
			lobby.emit()
		"go":
			go = m
			started.emit()
		"snap":
			fresh.append({at = now(), s = m.s})
			# While a map loads only the latest updates matter
			if fresh.size() > 30:
				fresh.pop_front()
		"pong":
			ping = Time.get_ticks_msec() - int(m.n)
		"reward":
			paid.emit(m)
		"error":
			leave()
			failed.emit(m.m)
