# Things that are carried, thrown or set down. Part of guns.py, which provides the helpers. Same space, +y up from the floor.
SCREEN = lambda c, g=.6: ('plain', c, 0, 1, 0)
def lit(q, g=.8): q.glow[:] = g; return q
def tag(z, y, x, w, h, fin=WHITE): return block(w, h, .0008, (x, y, z), fin, 0)
def stand(q, x=0, y=0, z=0): return move(spin(q, (PI / 2, 0, 0)), x, y, z)  # A turned shape on its end, its start at the bottom
def can_(line, fin, seg=22, **k): return stand(turned([(-h, r) for h, r in line], fin, seg=seg, **k))
def feet(w, d, h=.02, r=.03): return [can_([(0, r), (h, r * .9)], RUB, 10).pick(slice(None)) if False else move(can_([(0, r), (h, r * .9)], RUB, 10), x * w, 0, z * d) for x in (-1, 1) for z in (-1, 1)]
def latch(x, y, z, k=1): return join([block(.05 * k, .075 * k, .012 * k, (x, y, z), STEEL, .002), block(.036 * k, .03 * k, .018 * k, (x, y + .012 * k, z), BLUED, .003), wire([(x - .02 * k, y + .02 * k, z - .012 * k), (x - .02 * k, y + .052 * k, z - .010 * k), (x + .02 * k, y + .052 * k, z - .010 * k), (x + .02 * k, y + .02 * k, z - .012 * k)], .003 * k, STEEL, 6)])
def handle(w, y, z, r=.009, out=.05, fin=STEEL): return wire([(-w / 2, y, z), (-w / 2, y - .005, z - out), (-w / 2 + .012, y - .008, z - out - .008), (w / 2 - .012, y - .008, z - out - .008), (w / 2, y - .005, z - out), (w / 2, y, z)], r, fin)

@gun
def ammo():  # Open crate with loaded magazines and cartridges
    a = [load(f'{SRC}/model/wooden_military_crate/m.gltf', 2600, 'arms0', 0, names=lambda n: n == 'wooden_military_crate')]; q = a[0]; f = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1); s = np.array([.80, .95, 1.05], np.float32); q.p, q.n = f(q.p) * s, f(q.n)
    l = load(f'{SRC}/model/wooden_military_crate/m.gltf', 900, 'arms0', 0, names=lambda n: n == 'wooden_military_crate_lid'); l.p, l.n = f(l.p) * s, f(l.n); a.append(move(spin(l, (1.22, 0, 0)), 0, .13, .33))
    for i in range(7): a.append(move(spin(magazine(0, .03, .0225, .0655, .150, .02, POLY, None, 3), (PI, .0, 0)), -.36 + i * .036, .235, -.04))
    for i in range(9):
        for j in range(5): a.append(move(spin(cart(0, 0, 0, L=.12, r=.0125), (PI / 2, 0, 0)), -.05 + i * .031, .33, -.13 + j * .045))
    a += [block(.30, .03, .26, (.075, .27, -.04), ('walnut', (.5, .42, .34), 0, .4, 0), .003), block(.17, .13, .24, (.32, .30, -.04), OLIVE, .006, seg=2), block(.175, .012, .245, (.32, .345, -.04), OLIVE, .002), tag(-.1612, .30, .32, .10, .05, YELLOW)]; return dict(body=a)
@gun
def supply():  # Dropped container
    B = .80; a = [block(B, .74, B, (0, .45, 0), OLIVE, .018, seg=2)]
    for x in (-1, 1):
        for z in (-1, 1): a += [block(.075, .80, .075, (x * .375, .45, z * .375), ANO, .008, seg=2), block(.11, .05, .11, (x * .36, .065, z * .36), RUB, .012, seg=2)]
    for y in (.10, .80): a += [block(.78, .06, .04, (0, y, s * .392), ANO, .005) for s in (-1, 1)] + [block(.04, .06, .78, (s * .392, y, 0), ANO, .005) for s in (-1, 1)]
    for k in range(4):
        q = [block(.50, .44, .014, (0, .45, -.402), OLIVE, .004)] + [block(.022, .46, .018, (s * .17, .45, -.405), OLIVE, .004) for s in (-1, 1)] + [latch(s * .26, .66, -.408) for s in (-1, 1)] + [handle(.16, .47, -.41, .008, .03)] + [tag(-.4102, .30, 0, .20, .045, YELLOW), tag(-.4104, .30, 0, .16, .012, RUB), tag(-.4102, .57, 0, .09, .09, WHITE), tag(-.4104, .57, 0, .03, .07, OLIVE), tag(-.4104, .57, 0, .07, .03, OLIVE)]
        a.append(spin(join(q), (0, k * PI / 2, 0)))
    for s in (-1, 1): a += [block(.05, .008, .83, (s * .22, .838, 0), WEB, .001), block(.83, .008, .05, (0, .841, s * .22), WEB, .001), block(.05, .78, .006, (s * .22, .45, -.418), WEB, .001), block(.05, .78, .006, (s * .22, .45, .418), WEB, .001)]
    a += [move(lit(can_([(0, .03), (.03, .03), (.045, .02)], ('plain', (1, .25, .02), 0, 1, 0), 14)), x * .33, .85, x * .33) for x in (-1, 1)]; return dict(body=a)
@gun
def beacon():  # Strike beacon: rugged case with screen, keys, lamps and aerials
    a = [block(.72, .37, .19, (0, .20, .005), OLIVE, .022, seg=3), block(.735, .02, .20, (0, .335, .005), OLIVE, .004), block(.735, .02, .20, (0, .065, .005), OLIVE, .004)] + [block(.085, .10, .215, (x * .335, y, .005), RUB, .022, seg=2) for x in (-1, 1) for y in (.055, .345)]
    a += [face([(-.30, .085, .01), (.045, .085, .01), (.045, .315, .01), (-.30, .315, .01)], .022, -.098, ANO, .004, [[(-.27, .11, .006), (.015, .11, .006), (.015, .29, .006), (-.27, .29, .006)]]), lit(block(.285, .18, .002, (-.1275, .20, -.098), SCREEN((.008, .05, .022)), 0), .10)]
    g = SCREEN((.10, 1, .30)); c = lambda r, w=.003: lit(face([(-.1275 + r * math.cos(t), .20 + r * math.sin(t)) for t in np.linspace(0, 2 * PI, 25)[:-1]], .001, -.0996, g, 0, [[(-.1275 + (r - w) * math.cos(t), .20 + (r - w) * math.sin(t)) for t in np.linspace(0, 2 * PI, 25)[:-1]]]), .35)
    a += [c(.07), c(.045, .002), c(.02, .002), lit(block(.18, .0018, .001, (-.1275, .20, -.0996), g, 0), .35), lit(block(.0018, .16, .001, (-.1275, .20, -.0996), g, 0), .35)] + [lit(block(.004 + .02 * ((i * 7) % 3), .005, .001, (-.25 + .012 * ((i * 7) % 3) , .275 - i * .012, -.0996), g, 0), .3) for i in range(5)]
    a += [block(.20, .24, .016, (.175, .20, -.096), ANO, .004)] + [block(.036, .028, .014, (.125 + x * .048, .165 - y * .038, -.108), WHITE if (x, y) != (2, 2) else RED, .004, seg=2) for x in range(3) for y in range(3)]
    a += [face([(.105, .235, .004), (.165, .235, .004), (.165, .285, .004), (.105, .285, .004)], .006, -.107, YELLOW, .001), block(.012, .034, .022, (.135, .262, -.118), RED, .004, tilt=.4, seg=2), move(turned([(-.122, .013), (-.121, .015), (-.104, .015)], ANO, seg=16), .225, .262, 0), block(.0018, .012, .002, (.225, .268, -.1225), WHITE, 0)]
    a += [hazard(0, 0, .001, .001, .001, 1)][:0] + [block(.70, .026, .0015, (0, .3065 + .06, -.0925), YELLOW, 0)] + [face([(-.35 + k * .05, .3545), (-.325 + k * .05, .3545), (-.312 + k * .05, .3785), (-.337 + k * .05, .3785)], .0015, -.0932, RUB, 0) for k in range(14)]
    for s in (-1, 1): a += [move(can_([(0, .034), (.012, .034), (.014, .028)], ANO, 18), s * .24, .382, -.03), move(lit(can_([(.012, .026), (.034, .026), (.046, .016), (.048, .004)], ('plain', (1, .06, .03), 0, 1, 0), 16, angle=70), .9), s * .24, .382, -.03)]
    a += [handle(.36, 0, 0, .011, .07, ANO).pick(slice(None))][:0] + [wire([(-.17, .38, .03), (-.17, .45, .03), (-.155, .468, .03), (.155, .468, .03), (.17, .45, .03), (.17, .38, .03)], .009, BLUED), move(spin(turned([(-.11, .016), (-.108, .018), (.108, .018), (.11, .016)], RUB, seg=16), (0, PI / 2, 0)), 0, .468, .03)]
    a += [wire([(.33, .38, .05), (.345, .55, .05), (.37, .80, .05)], .005, BLUED, 8), move(can_([(0, .014), (.05, .012)], RUB, 12), .33, .375, .05), ball(.010, (.37, .80, .05), RUB), move(can_([(0, .013), (.18, .011), (.182, .006)], RUB, 12), -.33, .38, .05)]
    a += [block(.30, .15, .010, (-.05, .14, .103), OLIVE, .004), block(.05, .014, .012, (-.05, .205, .106), BLUED, .003), tag(.1062, .29, .20, .16, .07, WHITE)] + [tag(.1068, .31 - k * .018, .19, .10 - .02 * k, .006, RUB) for k in range(3)] + [block(.22, .006, .006, (-.18, .25 + k * .016, .101), HOLE, 0) for k in range(5)]
    return dict(body=a)
def fuze(y):
    """Head, lever, pin and ring of a hand grenade."""
    return [move(can_([(0, .030), (.012, .034), (.030, .034), (.034, .022), (.052, .022), (.056, .016)], STEEL, 18), 0, y, 0), plate([(-.018, y + .046), (.030, y + .062, .012), (.066, y + .044, .02), (.092, y - .090, .02), (.088, y - .168), (.083, y - .168), (.086, y - .09, .02), (.060, y + .036, .016), (.030, y + .052, .01), (-.018, y + .038)], .030, STEEL, .0012), wire([(.036, y + .042, -.006), (-.040, y + .042, -.006)], .0032, BRIGHT, 6), wire([(-.044 + .026 * math.cos(t) - .026, y + .042 + .030 * math.sin(t), -.006 + .012 * math.sin(t)) for t in np.linspace(0, 2 * PI, 17)], .0028, BRIGHT, 6)]
@gun
def nade0():  # Fragmentation
    n, m = 24, 14; bm = bmesh.new(); rows = []
    for j in range(m + 1):
        t = -PI / 2 + PI * j / m; rows.append([bm.verts.new(((.092 * math.cos(t) ** .8) * (1 - (.055 if k % 3 == 0 else 0) - (.055 if j % 3 == 1 else 0)) * math.cos(2 * PI * k / n) + 0, .112 * math.sin(t), (.092 * math.cos(t) ** .8) * (1 - (.055 if k % 3 == 0 else 0) - (.055 if j % 3 == 1 else 0)) * math.sin(2 * PI * k / n))) if 0 < j < m else None for k in range(n)])
    lo, hi = bm.verts.new((0, -.112, 0)), bm.verts.new((0, .112, 0))
    for j in range(m):
        for k in range(n):
            q = [rows[j][k], rows[j][(k + 1) % n], rows[j + 1][(k + 1) % n], rows[j + 1][k]]
            bm.faces.new([lo, q[2], q[3]] if j == 0 else [hi, q[0], q[1]] if j == m - 1 else q)
    return dict(body=[solid(bm, OLIVE, angle=28), move(can_([(0, .040), (.012, .040)], YELLOW, 20), 0, .094, 0)] + fuze(.105))
@gun
def nade1():  # Smoke
    body = ('steel', (.20, .22, .20), .15, .2, 0); return dict(body=[can_([(-.145, .070), (-.142, .078), (-.136, .080), (.090, .080), (.098, .076), (.102, .050)], body, 26), can_([(-.010, .0805), (.034, .0805)], WHITE, 26), can_([(.050, .0805), (.056, .0805)], WHITE, 26)] + [can_([(h, .0800), (h + .002, .0835), (h + .008, .0835), (h + .010, .0800)], body, 26) for h in (-.125, .078)] + [move(can_([(0, .009), (.0015, .009)], HOLE, 10), math.cos(t) * .056, .1005, math.sin(t) * .056) for t in np.arange(4) * PI / 2 + .4] + fuze(.10))
@gun
def nade2():  # Flash
    a = [can_([(-.120, .046), (.085, .046)], ('plain', (.75, .76, .74), 0, 1, 0), 18)]
    for k in range(6): a += [move(spin(cut([[(-.105, -.030, .004), (.075, -.030, .004), (.075, .030, .004), (-.105, .030, .004)], *[circle(-.075 + i * .040, 0, .0125, 10) for i in range(4)]], lambda p, q, d: (.060 + d, p, q), .006, ANO, .001, 1, 35), (0, k * PI / 3, 0)), 0, 0, 0)]
    a += [can_([(h, .066), (h + .003, .072), (h + .021, .072), (h + .024, .066)], ANO, 6) for h in (-.138, .072)]; return dict(body=a + fuze(.092))
@gun
def nade3():  # Incendiary
    body = ('steel', (.24, .045, .025), .15, .2, 0); return dict(body=[can_([(-.145, .070), (-.142, .078), (-.136, .080), (.090, .080), (.098, .076), (.102, .050)], body, 26), can_([(-.060, .0805), (.010, .0805)], YELLOW, 26)] + [move(spin(block(.016, .070, .0012, (0, -.025, .0806), RUB, 0, roll=.5), (0, k * PI / 5, 0)), 0, 0, 0) for k in range(10)] + [can_([(h, .0800), (h + .002, .0835), (h + .008, .0835), (h + .010, .0800)], body, 26) for h in (-.125, .078)] + fuze(.10))
@gun
def case():  # Case with a skin inside: two colours of the paint
    a = [block(1.06, .44, .68, (0, .27, 0), MAINP, .035, seg=3), block(1.06, .20, .68, (0, .612, 0), MAINP, .045, seg=3), block(1.03, .03, .65, (0, .50, 0), RUB, .004)] + [move(q, 0, 0, 0) for q in feet(.44, .26, .05, .045)]
    for s in (-1, 1):
        for y, h in ((.27, .455), (.612, .215)): a += [block(.085, h, .705, (s * .33, y, 0), TRIMP, .020, seg=2), block(.03, h * .8, .695, (s * .17, y, 0), MAINP, .010, seg=2)]
        a += [latch(s * .33, .50, -.358, 1.5), block(.07, .11, .10, (s * .50, .10, -.31), ANO, .015, seg=2), block(.07, .11, .10, (s * .50, .10, .31), ANO, .015, seg=2), block(.07, .09, .10, (s * .50, .67, -.31), ANO, .015, seg=2)]
    a += [handle(.30, .37, -.34, .014, .04, ANO), block(.20, .10, .010, (0, .62, -.342), ANO, .004), lit(block(.17, .016, .004, (0, .62, -.349), ('plain', (1, .55, .12), 0, 1, 0), 0), .5), tag(-.3415, .19, .0, .16, .05, WHITE)]; return dict(body=a)
@gun
def sentrylegs():
    a = [can_([(.02, .035), (.36, .032), (.37, .045), (.44, .045), (.445, .055), (.47, .055)], ANO, 18), can_([(.10, .040), (.16, .040)], OLIVE, 18)]
    for k in range(3): a.append(spin(join([wire([(0, .33, 0), (0, .20, -.16), (0, .035, -.34)], .013, BLUED, 8), wire([(0, .10, 0), (0, .16, -.20)], .008, STEEL, 6), block(.09, .016, .10, (0, .010, -.355), RUB, .005, seg=2), block(.034, .05, .034, (0, .335, -.02), OLIVE, .006)]), (0, k * 2 * PI / 3 + PI, 0)))
    return dict(body=a)
@gun
def sentryhead():
    a = [block(.20, .16, .30, (0, .055, .035), OLIVE, .018, seg=3), block(.21, .05, .22, (0, -.035, .03), ANO, .008, seg=2), block(.15, .035, .20, (0, .145, .04), ANO, .008, seg=2), screws((-.08, .10), (-.08, .01), (.14, .10), (.14, .01), x=.101, r=.006), box_(-.115, .125, 0, .11, .055, .05, ANO), block(.09, .13, .17, (-.15, .02, .02), OLIVE, .008, seg=2), block(.093, .012, .173, (-.15, .075, .02), OLIVE, .002), tag(-.0655, .02, -.15, .05, .03, YELLOW), wire([(.09, -.03, .15), (.12, -.08, .12), (.09, -.12, .03), (.03, -.14, 0)], .007, RUB)]
    a += [cart(.0 , .055 + math.sin(PI * k / 6) * .035, -.105 + k * -.003 + .0, L=.06, r=.006) for k in range(0)] + [block(.16, .004, .012, (0, .155, .14 - k * .02), HOLE, 0) for k in range(5)]; return dict(body=a)
@gun
def sentryguns():
    a = [block(.13, .075, .09, (0, .05, -.15), ANO, .010, seg=2)]
    for s in (-1, 1): a += [hollow(-.18, -.50, .013, .007, BLUED, .05, s * .042, 16, .03), turned([(-.19, .020), (-.35, .020), (-.352, .013)], ANO, .05, s * .042, 16)] + [turned([(-.21 - k * .02, .0202), (-.211 - k * .02, .0225), (-.217 - k * .02, .0225), (-.218 - k * .02, .0202)], ANO, .05, s * .042, 16) for k in range(6)] + [turned([(-.455, .0135), (-.456, .018), (-.49, .018), (-.491, .0135)], BLUED, .05, s * .042, 16)]
    return dict(body=a)
@gun
def medkit():
    a = [block(.34, .19, .23, (0, .105, 0), WHITE, .022, seg=3), block(.345, .010, .235, (0, .135, 0), RUB, .002), handle(.12, 0, 0, .008, .03, ANO)][:2] + [wire([(-.06, .20, 0), (-.06, .225, 0), (-.05, .235, 0), (.05, .235, 0), (.06, .225, 0), (.06, .20, 0)], .007, RUB), latch(-.09, .135, -.118, .7), latch(.09, .135, -.118, .7)]
    a += [join([block(.095, .030, .0012, (0, .075, s * .1156), GREEN, 0), block(.030, .095, .0012, (0, .075, s * .1156), GREEN, 0)]) for s in (-1, 1)] + [block(.12, .0012, .036, (.09, .2006, .04), GREEN, 0), block(.036, .0012, .12, (.09, .2006, .04), GREEN, 0)]; return dict(body=a)
@gun
def sentrybox():  # The folded sentry in the hand
    return dict(body=[block(.17, .11, .13, (0, .05, 0), OLIVE, .014, seg=3), block(.176, .016, .136, (0, .05, 0), ANO, .003), latch(0, .085, -.068, .6)] + [hollow(-.05, -.16, .010, .006, BLUED, .075, s * .028, 12, .02) for s in (-1, 1)] + [lit(ball(.008, (.05, .108, 0), ('plain', (.1, .8, 1), 0, 1, 0)), .8)])
@gun
def tablet():
    c = SCREEN((.12, .75, 1)); ring = lambda r, w=.0016: lit(face([(r * math.cos(t), .07 + r * math.sin(t)) for t in np.linspace(0, 2 * PI, 25)[:-1]], .0006, .0104, c, 0, [[((r - w) * math.cos(t), .07 + (r - w) * math.sin(t)) for t in np.linspace(0, 2 * PI, 25)[:-1]]]), .4)
    return dict(body=[block(.19, .13, .016, (0, .07, 0), RUB, .006, seg=3)] + [block(.024, .024, .020, (x * .084, .07 + y * .054, 0), POLY, .006, seg=2) for x in (-1, 1) for y in (-1, 1)] + [lit(block(.155, .100, .001, (0, .07, .0088), SCREEN((.006, .03, .045)), 0), .12), ring(.018), ring(.033), ring(.047), lit(block(.092, .0012, .0006, (0, .07, .0104), c, 0), .4), lit(block(.0012, .092, .0006, (0, .07, .0104), c, 0), .4)] + [lit(ball(.0035, (x, y, .0106), ('plain', (1, .12, .05), 0, 1, 0), 6), .9) for x, y in ((.02, .095), (-.03, .06), (.036, .05))])
