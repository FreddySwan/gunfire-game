// Interface text. English strings are the keys, so a missing entry still reads.
export type Lang = 'en' | 'uk';
let lang: Lang = 'en';

export const UK: Record<string, string> = {
  // Menu and lobby
  'Four against four, one loud Boombox, and a lot of luck.': 'Четверо на четверо, один гучний Бумбокс і багато везіння.',
  'Your name': "Твоє ім'я", 'Player': 'Гравець', 'Play with friends': 'Грати з друзями', 'Room code': 'Код кімнати', 'Join': 'Увійти',
  'This copy is for playing against bots. Games with friends need the Gunfire server.': 'Ця версія лише для гри з ботами. Для гри з друзями потрібен сервер Gunfire.',
  'Bots, as Raider': 'Боти, за Рейдерів', 'Bots, as Warden': 'Боти, за Вартових', 'Easy': 'Легко', 'Normal': 'Нормально', 'Hard': 'Важко', 'Bot difficulty': 'Складність ботів', 'How to play': 'Як грати',
  'Copy invite link': 'Скопіювати запрошення', 'Bots fill the empty spots. Squads swap sides after round 4.': 'Порожні місця займуть боти. Після 4-го раунду команди міняються сторонами.',
  'Leave': 'Вийти', 'Start game': 'Почати гру', 'Waiting for the host': 'Чекаємо на господаря', 'Start as Raiders': 'Починають Рейдерами', 'Start as Wardens': 'Починають Вартовими', 'Bot': 'Бот', '(you)': '(ти)', 'host': 'господар',
  'Invite link copied': 'Запрошення скопійовано', 'Join my Gunfire game': 'Приєднуйся до моєї гри в Gunfire', 'You were invited. Enter a name and tap Join.': "Тебе запросили. Введи ім'я й натисни «Увійти».",
  'Connecting': "З'єднуємося", 'Connection lost. Reconnecting': "Зв'язок втрачено. Підключаємося знову", 'Could not reach the server.': "Не вдалося з'єднатися із сервером.", 'Room codes have 5 letters.': 'Код кімнати має 5 літер.',
  'This game is full.': 'У цій грі вже немає місць.', 'Please reload the page.': 'Перезавантаж сторінку.', 'The server is full. Try again in a few minutes.': 'Сервер переповнений. Спробуй за кілька хвилин.', 'No game with that code. It may have ended.': 'Гри з таким кодом немає. Можливо, вона вже закінчилася.',
  'Map': 'Мапа', 'Random map': 'Випадкова мапа', 'Brine Works': 'Розсільний завод', 'Wobbly Fair': 'Хиткий ярмарок', 'Snowcone Peak': 'Вершина Морозива',
  // Settings and help
  'Settings': 'Налаштування', 'Look speed': 'Швидкість огляду', 'Auto-fire on touch when aiming at someone': 'Автовогонь на сенсорі, коли приціл на супернику', 'Mute sound': 'Вимкнути звук', 'Leave game': 'Вийти з гри', 'Resume': 'Продовжити', 'Got it': 'Зрозуміло',
  'Raiders': 'Рейдери', 'Wardens': 'Вартові', 'Cards:': 'Картки:', 'Purple crates': 'Фіолетові ящики', 'Lucky hits': 'Щасливі влучання', 'Touch:': 'Сенсор:', 'Keyboard:': 'Клавіатура:',
  'carry the Boombox to site A or B, hold Plant for 3 seconds, then guard it for 28.': 'несуть Бумбокс на точку A або B, тримають «Поставити» 3 секунди, а потім захищають його 28 секунд.',
  'stop them, or hold Unplug next to the planted Boombox for 5 seconds.': 'зупиняють їх або тримають «Вимкнути» біля встановленого Бумбокса 5 секунд.',
  'before every round, keep one of three random weapon and perk pairs.': 'перед кожним раундом обери одну з трьох випадкових пар «зброя та бонус».',
  'hold something good. Usually.': 'ховають щось корисне. Зазвичай.', 'do double damage. A squad that is behind gets more of them.': 'завдають подвійної шкоди. Команді, що програє, щастить частіше.',
  'left thumb moves, right thumb looks. Drag the fire button to aim while shooting.': 'лівий палець рухає, правий обертає камеру. Тягни кнопку вогню, щоб цілитися під час стрільби.',
  'WASD, mouse, Space jump, R reload, E plant or unplug, G jar, V camera, Tab scores.': 'WASD, миша, пробіл: стрибок, R: перезаряджання, E: поставити або вимкнути, G: банка, V: камера, Tab: рахунок.',
  'Maps:': 'Мапи:', 'red pads throw you into the air, and the frozen pond is slippery.': 'червоні батути підкидають угору, а замерзлий ставок слизький.',
  // Buttons
  'Fire': 'Вогонь', 'Jump': 'Стрибок', 'Aim': 'Приціл', 'Reload': 'Перезарядити', 'Throw pickle jar': 'Кинути банку огірків', 'Menu': 'Меню', 'Plant': 'Поставити', 'Unplug': 'Вимкнути', '1st': '1-ша', '3rd': '3-тя',
  'Switch to first person': 'Вид від першої особи', 'Switch to third person': 'Вид від третьої особи', 'Main menu': 'Головне меню', 'Play again': 'Грати ще',
  // Draw
  'Round {n}: you are a Raider': 'Раунд {n}: ти Рейдер', 'Round {n}: you are a Warden': 'Раунд {n}: ти Вартовий',
  'Plant the Boombox at A or B.': 'Постав Бумбокс на A або B.', 'Protect A and B, or unplug the Boombox.': 'Захищай A і B або вимкни Бумбокс.',
  'Tap a card. No choice means a random one.': 'Обери картку. Без вибору дістанеться випадкова.', 'Your pick: {w} + {k}. Tap another to change.': 'Твій вибір: {w} + {k}. Торкнися іншої, щоб змінити.', 'Everyone is ready!': 'Усі готові!', 'Selected': 'Обрано', 'sec': 'с', 'Golden {w}': '{w} (золото)', 'Hits harder, holds more': 'Б’є сильніше, вміщує більше',
  // Match
  'Go!': 'Уперед!', 'Knocked out': 'Тебе вибито', 'by {n}': 'Вибив гравець {n}', 'Knockout!': 'Нокаут!', 'Pure luck': 'Чисте везіння', 'Lucky! {d}': 'Фарт! {d}', 'lucky': 'фарт', 'went boom': 'бабахнув',
  'Boombox planted': 'Бумбокс встановлено', 'Site {s}': 'Точка {s}', 'The Boombox was dropped': 'Бумбокс упав', 'Weapons shuffled!': 'Зброю перемішано!', 'Wobble Toy saved you!': 'Іван-покиван тебе врятував!', '{n} wobbled back up': '{n} знову на ногах',
  'Round won': 'Раунд виграно', 'Round lost': 'Раунд програно', 'All Wardens knocked out': 'Усіх Вартових вибито', 'All Raiders knocked out': 'Усіх Рейдерів вибито', 'Time ran out': 'Час вийшов', 'Boombox unplugged': 'Бумбокс вимкнено', 'The Boombox dropped the beat': 'Бумбокс видав фінальний біт',
  'Your squad wins!': 'Твоя команда перемогла!', 'The other squad wins': 'Перемогла інша команда', 'Scores': 'Рахунок', 'KO': 'Нокаути', 'Out': 'Вибито', 'Watching {n}': 'Дивимося за: {n}',
  'Guard the Boombox at {s}': 'Захищай Бумбокс на {s}', 'Hold Plant for {n} seconds': 'Тримай «Поставити» {n} с', 'You have the Boombox. Take it to A or B': 'Бумбокс у тебе. Неси його на A або B', 'Pick up the Boombox': 'Підбери Бумбокс', '{n} has the Boombox. Help them reach A or B': 'Бумбокс несе {n}. Прикривай до A або B', 'You carry the Boombox!': 'Ти несеш Бумбокс!', 'Take it to A or B, then hold Plant': 'Донеси на A або B і тримай «Поставити»', '{n} carries the Boombox': 'Бумбокс несе {n}', 'm': 'м', 'Hold Unplug': 'Тримай «Вимкнути»', 'Unplug the Boombox at {s}': 'Вимкни Бумбокс на {s}', 'Defend sites A and B': 'Захищай точки A і B',
  'Planting': 'Ставимо', 'Unplugging': 'Вимикаємо', 'Reloading': 'Перезаряджання', '{p}% luck': 'везіння {p}%',
  // Weapons
  'Popper': 'Хлопавка', 'Quick, light sidearm': 'Швидкий легкий пістолет', 'Rattler': 'Тріскачка', 'Sprays a lot, fast': 'Сипле багато і швидко', 'Chugger': 'Молотилка', 'Steady all-round rifle': 'Надійна на будь-який випадок', 'Door Knocker': 'Дверебій', 'Huge up close': 'Нищівний зблизька',
  'Postcard': 'Листівка', 'One long-range delivery': 'Доставка на далеку відстань', 'Jar Lobber': 'Банкомет', 'Fires exploding pickle jars': 'Стріляє вибуховими банками огірків', 'Honker': 'Гуделка', 'Blasts people off their feet': 'Збиває з ніг гудком',
  // Perks
  'Springy Socks': 'Пружні шкарпетки', 'Jump again in mid-air': 'Другий стрибок у повітрі', 'Pocket Clover': 'Конюшина в кишені', '+15% lucky hits': '+15% до щасливих влучань', 'Extra Padding': "М'яка підкладка", 'Start with 45 armor': 'Починаєш із 45 броні', 'Fast Fingers': 'Спритні пальці', 'Plant and unplug twice as fast': 'Ставиш і вимикаєш удвічі швидше',
  'Wobble Toy': 'Іван-покиван', '50% chance to survive a knockout': '50% шанс пережити нокаут', 'Victory Snack': 'Переможний перекус', 'Knockouts heal 40': 'Нокаут лікує на 40', 'Fast Slippers': 'Швидкі капці', 'Move 15% faster': 'Рух на 15% швидший', 'Party Popper': 'Гучне прощання', 'You explode when knocked out': 'Вибухаєш, коли тебе вибивають',
  // Twists
  'Plain Day': 'Звичайний день', 'Nothing weird. Suspicious.': 'Нічого дивного. Підозріло.', 'Moon Shoes': 'Місячні черевики', 'Gravity is on a break': 'Гравітація на перерві', 'Big Noggins': 'Великі голови', 'Heads are twice the size': 'Голови вдвічі більші', 'Bouncy Bullets': 'Стрибучі кулі', 'Shots ricochet off walls': 'Постріли відскакують від стін',
  'Lucky Hour': 'Щаслива година', 'Lucky hits happen three times as often': 'Щасливі влучання втричі частіші', 'Sugar Rush': 'Цукровий вибух', 'Everybody runs faster': 'Усі бігають швидше', 'Crate Rain': 'Дощ із ящиків', 'Mystery crates keep falling': 'Таємничі ящики падають і падають', 'Brine Fog': 'Розсільний туман', 'You can barely see': 'Майже нічого не видно', 'Shuffle': 'Перетасовка', 'Your weapon changes every 15 seconds': 'Твоя зброя змінюється кожні 15 секунд',
  // Crates
  'Snack! +50 health': "Перекус! +50 здоров'я", 'Bubble wrap! +50 armor': 'Бульбашкова плівка! +50 броні', 'Golden weapon!': 'Золота зброя!', 'Your team can see everyone': 'Твоя команда бачить усіх', 'Turbo shoes!': 'Турбокросівки!', '+2 pickle jars': '+2 банки огірків', 'It was a spring!': 'Це була пружина!', 'Empty. Just confetti.': 'Порожньо. Лише конфеті.',
  // Bots
  'Biscuit': 'Бісквіт', 'Mop': 'Швабра', 'Gherkin': 'Корнішон', 'Waffles': 'Вафля', 'Dumpling': 'Вареник', 'Socks': 'Шкарпетка', 'Turnip': 'Ріпа', 'Noodle': 'Локшина', 'Crumpet': 'Пампушка', 'Pogo': 'Пого', 'Radish': 'Редиска', 'Button': 'Ґудзик',
};

export function t(s: string, v: Record<string, string | number> = {}) {
  const out = lang === 'uk' ? UK[s] ?? s : s;
  return out.replace(/\{(\w+)\}/g, (m, k: string) => (k in v ? String(v[k]) : m));
}
export const getLang = () => lang;
export const detect = (): Lang => (navigator.languages?.some((l) => l.toLowerCase().startsWith('uk')) ? 'uk' : 'en');

const texts: [Text, string, string, string][] = [], attrs: [Element, string, string][] = [];
/** Remembers the English text of the page once, so the language can switch both ways. */
export function collect(root: Element) {
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode as Text, raw = n.data, key = raw.trim().replace(/\s+/g, ' '); if (UK[key]) texts.push([n, key, /^\s/.test(raw) ? ' ' : '', /\s$/.test(raw) ? ' ' : '']); }
  for (const a of ['placeholder', 'aria-label']) for (const e of root.querySelectorAll(`[${a}]`)) if (UK[e.getAttribute(a)!]) attrs.push([e, a, e.getAttribute(a)!]);
}
export function setLang(l: Lang) {
  lang = l; document.documentElement.lang = l;
  for (const [n, k, a, b] of texts) if (n.isConnected) n.data = a + t(k) + b;
  for (const [e, a, k] of attrs) e.setAttribute(a, t(k));
}
