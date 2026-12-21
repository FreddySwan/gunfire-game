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
  'Tap a card. No choice means a random one.': 'Обери картку. Без вибору дістанеться випадкова.', 'Your pick: {w} + {k}. Tap another to change.': 'Твій вибір: {w} + {k}. Торкнися іншої, щоб змінити.', 'Selected': 'Обрано', 'sec': 'с', 'Golden {w}': '{w} (золото)', 'Hits harder, holds more': 'Б’є сильніше, вміщує більше',
  // Match
  'Go!': 'Уперед!', 'Knocked out': 'Тебе вибито', 'by {n}': 'Вибив гравець {n}', 'Knockout!': 'Нокаут!', 'Pure luck': 'Чисте везіння', 'Lucky! {d}': 'Фарт! {d}', 'lucky': 'фарт', 'went boom': 'бабахнув',
  'Boombox planted': 'Бумбокс встановлено', 'Site {s}': 'Точка {s}', 'The Boombox was dropped': 'Бумбокс упав', 'Weapons shuffled!': 'Зброю перемішано!', 'Wobble Toy saved you!': 'Іван-покиван тебе врятував!', '{n} wobbled back up': '{n} знову на ногах',
  'Round won': 'Раунд виграно', 'Round lost': 'Раунд програно', 'All Wardens knocked out': 'Усіх Вартових вибито', 'All Raiders knocked out': 'Усіх Рейдерів вибито', 'Time ran out': 'Час вийшов', 'Boombox unplugged': 'Бумбокс вимкнено', 'The Boombox dropped the beat': 'Бумбокс видав фінальний біт',
  'Your squad wins!': 'Твоя команда перемогла!', 'The other squad wins': 'Перемогла інша команда', 'Scores': 'Рахунок', 'KO': 'Нокаути', 'Out': 'Вибито', 'Watching {n}': 'Дивимося за: {n}',
  'Guard the Boombox at {s}': 'Захищай Бумбокс на {s}', 'Hold Plant for {n} seconds': 'Тримай «Поставити» {n} с', 'You have the Boombox. Take it to A or B': 'Бумбокс у тебе. Неси його на A або B', 'Pick up the Boombox': 'Підбери Бумбокс', '{n} has the Boombox. Help them reach A or B': 'Бумбокс несе {n}. Прикривай до A або B', 'You carry the Boombox!': 'Ти несеш Бумбокс!', 'Take it to A or B, then hold Plant': 'Донеси на A або B і тримай «Поставити»', '{n} carries the Boombox': 'Бумбокс несе {n}', 'm': 'м', 'Hold Unplug': 'Тримай «Вимкнути»', 'Unplug the Boombox at {s}': 'Вимкни Бумбокс на {s}', 'Defend sites A and B': 'Захищай точки A і B',
  'Planting': 'Ставимо', 'Unplugging': 'Вимикаємо', '{p}% luck': 'везіння {p}%',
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
  // Accounts
  "Log out": "Вийти",
  "Account": "Акаунт",
  "New account": "Новий акаунт",
  "I have one": "Вже маю",
  "Name": "Ім'я",
  "Password": "Пароль",
  "At least 8 characters. There is no way to recover it yet, so save it in your browser. Your name and outfit are kept.": "Щонайменше 8 символів. Відновити пароль поки не можна, тому збережи його в браузері. Ім'я та вигляд зберігаються.",
  "Create account": "Створити акаунт",
  "Log in": "Увійти",
  "You are logged out": "Вихід з акаунта виконано",
  "Hi, {n}! This device will remember you.": "Привіт, {n}! Цей пристрій тебе запам'ятає.",
  "Accounts are not set up on this server yet.": "На цьому сервері акаунти ще не налаштовано.",
  "Use 3 to 14 letters or digits for the name.": "Ім'я має містити від 3 до 14 літер або цифр.",
  "The password needs at least 8 characters.": "Пароль має містити щонайменше 8 символів.",
  "That name is taken.": "Це ім'я вже зайняте.",
  "Wrong name or password.": "Неправильне ім'я або пароль.",
  "Too many tries. Wait a little and try again.": "Забагато спроб. Трохи зачекай і спробуй ще раз.",
  "Something went wrong. Try again.": "Щось пішло не так. Спробуй ще раз.",
  "That name belongs to an account. Log in or pick another.": "Це ім'я належить акаунту. Увійди або обери інше.",
  // Outfit, arsenal, ammo and story
  "Outfit": "Вигляд",
  "Arsenal": "Арсенал",
  "Raider": "Рейдер",
  "Warden": "Вартовий",
  "Side": "Сторона",
  "Your friends see this too. Jackets keep the colour of your side.": "Друзі теж це бачать. Колір куртки завжди показує твою сторону.",
  "Surprise me": "Здивуй мене",
  "Done": "Готово",
  "Back": "Назад",
  "Hat": "Шапка",
  "Face": "Обличчя",
  "Skin": "Шкіра",
  "Details": "Деталі",
  "previous": "попередній варіант",
  "next": "наступний варіант",
  "Classic": "Класика",
  "Party hat": "Святковий ковпак",
  "Bucket": "Відро",
  "Fried egg": "Яєчня",
  "Flowerpot": "Вазон",
  "Propeller cap": "Кепка з пропелером",
  "Pickle": "Огірок",
  "No hat": "Без шапки",
  "Round glasses": "Круглі окуляри",
  "Eyepatch": "Пов'язка на оці",
  "Red nose": "Червоний ніс",
  "Big moustache": "Пишні вуса",
  "Sleepy mask": "Маска для сну",
  "Plain face": "Без прикрас",
  "You find weapons on the cards before a round and in purple crates. Every one has limited ammo.": "Зброя трапляється на картках перед раундом і у фіолетових ящиках. Набої до кожної обмежені.",
  "Both sides": "Для обох сторін",
  "Raiders only": "Лише для Рейдерів",
  "Wardens only": "Лише для Вартових",
  "Damage": "Шкода",
  "Shots per second": "Пострілів за с",
  "Range": "Дальність",
  "Magazine": "Магазин",
  "Spare ammo": "У запасі",
  "No ammo": "порожньо",
  "No ammo! Find a green box": "Набої скінчилися! Знайди зелену коробку",
  "Ammo refilled": "Набої поповнено",
  "Soaked!": "Черевики мокрі!",
  "Why all the noise?": "Навіщо весь цей шум?",
  "The town of Saltwick has one law: total silence. The pickle company believes noise spoils the brine, so music, laughter and squeaky shoes are banned. The company owns the factory, the fair and the ice cream plant.": "У місті Розсільськ один закон: повна тиша. Огіркова компанія вважає, що шум псує розсіл, тому музика, сміх і рипучі черевики заборонені. Компанії належать завод, ярмарок і фабрика морозива.",
  "are the last band in town. Every song they know is on one Boombox. Sites A and B are the company's loudspeakers: if the Boombox plays there to the end, the whole town hears it, and nobody can ban that song again.": "це останній музичний гурт у місті. Усі їхні пісні записані на одному Бумбоксі. Точки A і B: це гучномовці компанії. Якщо Бумбокс дограє там до кінця, його почує все місто, і цю пісню вже ніхто не заборонить.",
  "are not villains. They work the early shift, have not slept since the band formed, and a huge order of pickles is due tomorrow. One pulled plug and they can finally rest.": "зовсім не лиходії. Вони працюють у ранкову зміну, не спали відтоді, як з'явився гурт, а завтра треба здати величезне замовлення огірків. Висмикнути один штекер, і можна нарешті відпочити.",
  "Nobody gets hurt. Whoever is knocked out bursts into confetti and is back next round.": "Ніхто не страждає. Хто вибув, розсипається на конфеті й повертається в наступному раунді.",
  "The rules": "Правила",
  "Ammo": "Набої",
  "runs out. Green boxes on the map refill it, and come back after 18 seconds. With nothing left, Fire gives a shove.": "закінчуються. Зелені коробки на мапі їх поповнюють і з'являються знову через 18 секунд. Якщо нічого не лишилося, кнопка вогню штовхає суперника.",
  "Popcorn Maker": "Попкорниця",
  "The longer you fire, the faster it pops": "Що довше стріляєш, то швидше лускає",
  "Subwoofer": "Сабвуфер",
  "One bass note goes through everyone": "Один бас пробиває всіх наскрізь",
  "Label Gun": "Етикетниця",
  "Hits stick a label your team can see": "Клеїть мітку, яку бачить уся команда",
  "Brine Hose": "Розсільний шланг",
  "Short stream that slows people down": "Короткий струмінь, що сповільнює",
  "The factory door alarm, rebuilt to be useful. Light enough that you run faster with it.": "Дверна сигналізація заводу, з якої нарешті є користь. Така легка, що з нею бігаєш швидше.",
  "Shakes like a jar of loose bolts. Forgives bad aim up close and wastes ammo far away.": "Трясеться, як банка з болтами. Зблизька пробачає промахи, а здалеку марнує набої.",
  "Built from a bottling pump. No tricks, just works at any distance.": "Зібрана з насоса для розливу. Без фокусів, просто працює на будь-якій відстані.",
  "Eight pellets at once. Knock first, ask who is there later.": "Вісім дробин одразу. Спершу стукає, а потім питає, хто там.",
  "Greetings from very far away. Aim, breathe, send. It slows you down.": "Вітання здалеку. Прицілься, видихни, надсилай. З нею ходиш повільніше.",
  "Lobs jars in an arc, over crates and even over walls. Mind your own feet.": "Кидає банки по дузі, через ящики й навіть через стіни. Бережи власні ноги.",
  "A ship horn on a handle. Little damage, but it throws people off ledges, sites and good ideas.": "Корабельний гудок на ручці. Шкоди мало, зате здуває з ящиків, точок і добрих намірів.",
  "Stolen from a cinema that asked for quiet. Starts slow, then goes wild if you keep the button down.": "Поцуплена з кінотеатру, де просили тиші. Починає повільно, а якщо не відпускати кнопку, шаленіє.",
  "The spare speaker of the Boombox. The bass does not stop at the first person in line.": "Запасний динамік Бумбокса. Бас не зупиняється на першому, хто трапився.",
  "Every jar needs a label, and so does every Raider. Whoever you hit is shown to your whole team for 4 seconds.": "Кожній банці потрібна етикетка, і кожному Рейдеру теж. Того, у кого влучиш, уся команда бачить 4 секунди.",
  "Standard cleaning equipment. Soaked shoes run 40% slower, which is all a Warden needs.": "Звичайне обладнання для прибирання. У мокрих черевиках бігають на 40% повільніше, а Вартовому більше й не треба.",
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
