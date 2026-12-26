// What only the page can do: a field for typing, and the clipboard.
mergeInto(LibraryManager.library, {
	GunfireAsk: function (text, empty, max, secret) { window.gunfireTyping.ask(UTF8ToString(text), UTF8ToString(empty), max, !!secret); },
	GunfireState: function () { return window.gunfireTyping.state; },
	GunfireText: function () { return stringToNewUTF8(window.gunfireTyping.text); },
	GunfireStop: function () { window.gunfireTyping.stop(); },
	GunfireCopy: function (text) { var t = UTF8ToString(text); navigator.clipboard && navigator.clipboard.writeText(t).catch(function () {}); },
});

// Connections to the game server.
mergeInto(LibraryManager.library, {
	$gunfireWires: [],
	GunfireDial__deps: ['$gunfireWires'],
	GunfireDial: function (url) {
		var w = { ws: null, heard: [], state: 0 }, ws;
		try { ws = w.ws = new WebSocket(UTF8ToString(url)); } catch (e) { w.state = 2; return gunfireWires.push(w) - 1; }
		ws.onopen = function () { w.state = 1; };
		ws.onclose = ws.onerror = function () { w.state = 2; };
		ws.onmessage = function (e) { if (typeof e.data === 'string') w.heard.push(e.data); };
		return gunfireWires.push(w) - 1;
	},
	GunfireWire__deps: ['$gunfireWires'],
	GunfireWire: function (id) { return gunfireWires[id].state; },
	GunfireWaiting__deps: ['$gunfireWires'],
	GunfireWaiting: function (id) { return gunfireWires[id].heard.length; },
	GunfireHear__deps: ['$gunfireWires'],
	GunfireHear: function (id) { return stringToNewUTF8(gunfireWires[id].heard.shift() || ''); },
	GunfireSay__deps: ['$gunfireWires'],
	GunfireSay: function (id, text) { var w = gunfireWires[id]; if (w.state === 1) w.ws.send(UTF8ToString(text)); },
	GunfireHang__deps: ['$gunfireWires'],
	GunfireHang: function (id) { var w = gunfireWires[id]; if (w.ws) w.ws.close(); w.heard = []; },
});
