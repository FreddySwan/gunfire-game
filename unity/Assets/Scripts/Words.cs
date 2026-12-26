using System.Collections.Generic;
using UnityEngine;

namespace Gunfire
{
    /// Two languages. English is the key, most of the Ukrainian comes from the browser game, and the rest is here.
    public static class Words
    {
        static readonly Dictionary<string, string> Uk = new() {
            ["Loading"] = "Завантаження", ["Sound"] = "Звук", ["Yes"] = "Так", ["No"] = "Ні", ["Sharpness"] = "Чіткість", ["adapts by itself"] = "сама підлаштовується",
            ["Language"] = "Мова", ["Easy"] = "Легко", ["View"] = "Вид", ["From the shoulder"] = "Від плеча", ["Through the eyes"] = "Від першої особи",
            ["Fire by itself on touch"] = "Автовогонь на сенсорі", ["Frames a second"] = "Кадри за секунду", ["Pause"] = "Пауза", ["New match"] = "Новий матч",
            ["Main menu"] = "Головне меню", ["Victory!"] = "Перемога!", ["Defeat"] = "Поразка", ["fps"] = "кадрів/с",
            ["On average {a} frames a second, {b} in the hardest moments"] = "У середньому {a} кадрів/с, у найважчі миті {b}",
            ["40 and more: {n}% of the time"] = "40 і більше кадрів: {n}% часу", ["cost {n}"] = "ціна {n}", ["Weapon"] = "Зброя",
            ["Where to come back"] = "Куди повернутися", ["free"] = "безкоштовно", ["Return in {n}"] = "Повернення через {n}", ["blast"] = "вибух", ["sentry"] = "турель",
            ["fire"] = "вогонь", ["Armor"] = "Броня", ["Enemies on the map for {n} s"] = "Ворогів видно ще {n} с", ["Player"] = "Гравець", ["Points"] = "Очки",
            ["Help"] = "Допомога", ["You"] = "Ти", ["Bots play for both sides, you against them"] = "Боти грають за обидві сторони", ["m"] = "м",
            ["Watching {n}"] = "Дивимося за: {n}", ["Look around"] = "Огляд", ["Clothes"] = "Одяг", ["Coins"] = "Монети",
            ["At least 8 characters. There is no way to recover it yet, so write it down."] = "Щонайменше 8 символів. Відновити пароль поки не можна, тож запиши його.",
            ["Create a room and send its code to your friends. Bots take the empty places."] = "Створи кімнату й надішли друзям її код. Порожні місця займуть боти.",
            ["Create a room"] = "Створити кімнату", ["Bots fill the empty spots, eight on each side."] = "Порожні місця займуть боти, по вісім на кожному боці.",
            ["Bot difficulty"] = "Складність ботів", ["Number of bots"] = "Кількість ботів", ["The bots are shared out so that the teams are even, with up to eight on each side."] = "Боти розподіляються так, щоб команди були рівні, до восьми на кожному боці.",
            ["Switch side"] = "Перейти сюди", ["Copy the code"] = "Копіювати код", ["Play against bots"] = "Грати з ботами",
            ["{n} points on the map"] = "точок на мапі: {n}", ["Hold {s}"] = "Утримуй точку {s}",
            ["The map could not be loaded. Check the connection"] = "Не вдалося завантажити мапу. Перевір зʼєднання", ["Start"] = "Старт", ["Skills"] = "Навички",
            ["Drag a button to move it"] = "Перетягни кнопку, щоб перемістити", ["Layout {n}"] = "Схема {n}", ["Size"] = "Розмір", ["Opacity"] = "Видимість", ["Reset the layout"] = "Скинути схему",
            ["Buttons on the screen"] = "Кнопки на екрані", ["Move and resize"] = "Налаштувати", ["Look speed when aiming"] = "Швидкість у прицілі",
            ["Help with aiming on touch"] = "Допомога в прицілюванні",
            ["Flamethrower"] = "Вогнеметник", ["Clears rooms and trenches with fire"] = "Випалює кімнати й окопи вогнем", ["Reaches only 11 metres. Keep your distance"] = "Дістає лише на 11 метрів. Тримай дистанцію",
            ["Vehicles on Wild Field"] = "Техніка на мапі «Дике поле»", ["the button with a door appears beside a vehicle, and the one with a seat changes places"] = "біля техніки зʼявляється кнопка з дверима, а кнопка з сидінням змінює місце",
            ["E beside a vehicle, X changes places, Space brakes"] = "E біля техніки, X змінює місце, пробіл гальмує", ["fast, carries four and has no gun"] = "швидкий, везе чотирьох, без зброї",
            ["fast, but whoever fires sits in the open"] = "швидкий, але стрілець сидить відкрито", ["carries four, its cannon goes through light armour"] = "везе чотирьох, гармата пробиває легку броню",
            ["slow, and only missiles, cannons and other tanks hurt it much"] = "повільний, і сильно шкодять йому лише ракети, гармати та інші танки",
            ["take it from a rack on the map, keep a vehicle in the sight until it locks on, then fire"] = "візьми зі стійки на мапі, тримай техніку в прицілі до захоплення цілі й стріляй",
            ["Classes and vehicles"] = "Класи й техніка",
            ["Classes"] = "Класи",
            ["Vehicles"] = "Техніка",
            ["Vehicles on open maps"] = "Техніка на відкритих мапах",
            ["Turn it with a finger or the mouse"] = "Крути модель пальцем або мишею",
            ["On open maps, whoever gets in first"] = "На відкритих мапах, хто перший сів",
            ["Free class"] = "Безкоштовний клас",
            ["Class for {n} points"] = "Клас за {n} очок",
            ["Class for {n} points, only on open maps"] = "Клас за {n} очок, лише на відкритих мапах",
            ["Protection"] = "Захист",
            ["Health"] = "Здоровʼя",
            ["Armor stops"] = "Броня гасить",
            ["Running"] = "Біг",
            ["m/s"] = "м/с",
            ["km/h"] = "км/год",
            ["s"] = "с",
            ["Weapons"] = "Зброя",
            ["Damage"] = "Шкода",
            ["Blast"] = "Радіус вибуху",
            ["Shots a second"] = "Пострілів за секунду",
            ["Rockets at once"] = "Ракет у залпі",
            ["Magazine"] = "Магазин",
            ["Reload"] = "Перезарядка",
            ["Range"] = "Дальність",
            ["Steady when crouched"] = "Точніше навприсядки",
            ["Ready after"] = "Готова за",
            ["Pace while shooting"] = "Хода під час стрільби",
            ["Pistol"] = "Пістолет",
            ["Light and ready at once, but weak from afar"] = "Легкий і одразу готовий, але слабкий здалеку",
            ["Submachine gun"] = "Пістолет-кулемет",
            ["Light and fast, stays accurate on the run, weak beyond 15 metres"] = "Легкий і швидкий, точний на бігу, слабкий далі ніж за 15 метрів",
            ["Rifle"] = "Гвинтівка",
            ["Good at every distance, best from behind the sights"] = "Добра на будь-якій відстані, найкраща через приціл",
            ["Marksman rifle"] = "Марксманська гвинтівка",
            ["Precise through the scope, wild from the hip"] = "Точна через оптику, неточна від стегна",
            ["Sniper rifle"] = "Снайперська гвинтівка",
            ["One shot decides. Useless without the scope, slow to raise"] = "Вирішує один постріл. Без оптики марна, піднімається повільно",
            ["Shotgun"] = "Дробовик",
            ["Final up close, harmless across the street"] = "Нищівний зблизька, безпечний через вулицю",
            ["Machine gun"] = "Кулемет",
            ["Heavy and wild while you stand. Crouch and it becomes steady"] = "Важкий і неточний, поки стоїш. Присядь, і він стане влучним",
            ["Launcher"] = "Гранатомет",
            ["Heavy, slow to raise, and strong against vehicles and groups"] = "Важкий, повільно піднімається, сильний проти техніки й груп",
            ["Special weapon"] = "Особлива зброя",
            ["Works like nothing else, but only up close"] = "Працює як ніщо інше, але лише зблизька",
            ["Melee"] = "Холодна зброя",
            ["You run fastest with it"] = "З нею бігаєш найшвидше",
            ["Zoom"] = "Наближення",
            ["Hull"] = "Міцність",
            ["Damage from bullets"] = "Шкода від куль",
            ["From armour-piercing rounds"] = "Від бронебійних",
            ["From explosions"] = "Від вибухів",
            ["Harpoon missiles to destroy it"] = "Ракет «Гарпун» до знищення",
            ["On the move"] = "Рух",
            ["Speed"] = "Швидкість",
            ["Seats"] = "Місць",
            ["At a time on each side"] = "Одночасно на бік",
            ["Against vehicles and groups"] = "Проти техніки й скупчень",
            ["Against vehicles"] = "Додатково по техніці",
            ["Against helicopters"] = "Проти вертольотів",
            ["Hit on a helicopter"] = "Влучання у вертоліт",
            ["Ready again after"] = "Перезаряджання",
            ["Lasts"] = "Діє",
            ["Helicopter"] = "Вертоліт",
            ["Artillery"] = "Артилерія",
            ["Starts in a tank with a cannon. A team-mate can take the machine gun"] = "Починає в танку з гарматою. Товариш може сісти за кулемет",
            ["Slow. Launchers, artillery and helicopters find it easily"] = "Повільний. Ракетниці, артилерія й вертольоти легко його знаходять",
            ["Starts in the air with a chin gun and rockets"] = "Починає в повітрі з гарматою під носом і ракетами",
            ["Everybody can shoot at it, and missiles bring it down quickly"] = "По ньому стріляють усі, а ракети швидко його збивають",
            ["Drives a rocket launcher and strikes places on the map from far away"] = "Керує реактивною установкою і бʼє по місцях на мапі здалеку",
            ["Has no gun for close range. Drones and helicopters destroy it quickly"] = "Не має зброї для ближнього бою. Дрони й вертольоти швидко її знищують",
            ["fast and high up, but every weapon reaches it, and missiles bring it down"] = "швидкий і високо, але його дістає будь-яка зброя, а ракети збивають",
            ["strikes places on the map from far away, but has no gun and thin armour"] = "бʼє по місцях на мапі здалеку, але без гармати й із тонкою бронею",
            ["slow, and only missiles, cannons, artillery and other tanks hurt it much"] = "повільний, і сильно шкодять йому лише ракети, гармати, артилерія та інші танки",
            ["Smoke launchers"] = "Димові гранати",
            ["A wall of smoke around the tank that hides it and shakes off missiles"] = "Стіна диму навколо танка ховає його й збиває ракети з цілі",
            ["Flares"] = "Теплові пастки",
            ["Lead missiles away from the helicopter"] = "Відводять ракети від вертольота",
            ["Strike map"] = "Мапа удару",
            ["Commander"] = "Командир", ["Command tablet"] = "Командирський планшет",
            ["Choose a place on the map: a plane drops bombs there, or three crates with supplies"] = "Обери місце на мапі: літак скине туди бомби або три ящики з припасами",
            ["Calls in air strikes and supplies. Everybody close by heals and hits harder"] = "Викликає авіаудари й припаси. Усі поруч лікуються і бʼють сильніше",
            ["Only one in a team, with a pistol, a knife and explosives"] = "Лише один у команді, має пістолет, ніж і вибухівку",
            ["Supplies are on the way"] = "Припаси вже летять", ["Air strike is on the way"] = "Авіаудар уже летить", ["Air strike! Get away from here"] = "Авіаудар! Тікай звідси", ["Air strike"] = "Авіаудар",
            ["Commander is close: health and damage up"] = "Командир поруч: здоровʼя і шкода +",
            ["the button with the tablet opens a map: choose bombs or supplies, tap a place and send the plane. Everybody close to you heals and hits harder"] = "кнопка з планшетом відкриває мапу: обери бомби або припаси, торкнись місця і відправ літак. Усі поруч із тобою лікуються і бʼють сильніше",
            ["F opens the tablet: choose bombs or supplies, click a place and send the plane. Everybody close to you heals and hits harder"] = "F відкриває планшет: обери бомби або припаси, клацни місце і відправ літак. Усі поруч із тобою лікуються і бʼють сильніше",
            ["Bombs"] = "Бомби", ["Supplies"] = "Припаси",
            ["Three crates come down on parachutes. They hold health, armor, a golden weapon or speed."] = "Три ящики спускаються на парашутах. У них здоровʼя, броня, золота зброя або швидкість.",
            ["Six bombs come down in a row, along the line from you. They stop vehicles and leave craters. Your team is safe from them."] = "Шість бомб падають у ряд, уздовж лінії від тебе. Вони зупиняють техніку й лишають вирви. Своїм вони не шкодять.",
            ["Next plane in {n} s"] = "Наступний літак за {n} с", ["Plane is ready"] = "Літак готовий", ["Tap a place on the map"] = "Торкнись місця на мапі", ["Put it away"] = "Сховати", ["Send the plane"] = "Відправити літак",
            ["Choose an enemy that your team has spotted. Twelve rockets come down there, or missiles go for a helicopter"] = "Вибери ворога, якого помітила команда. Туди впадуть дванадцять ракет, а у вертоліт полетять ракети-перехоплювачі",
            ["Chin gun"] = "Носова гармата",
            ["30 mm gun below the nose of the helicopter"] = "30-мм гармата під носом вертольота",
            ["Rocket pods"] = "Блоки ракет",
            ["Rockets that fly straight ahead"] = "Ракети, що летять прямо",
            ["Rocket salvo"] = "Залп ракет",
            ["Twelve rockets that come down on a place on the map"] = "Дванадцять ракет падають у вибране місце на мапі",
            ["Interceptor"] = "Перехоплювач",
            ["Missiles against helicopters"] = "Ракети проти вертольотів",
            ["Gun on the roof of a vehicle"] = "Кулемет на даху техніки",
            ["30 mm gun of the fighting vehicle"] = "30-мм гармата БМП",
            ["Main gun of the tank"] = "Головна гармата танка",
            ["Stand still and open the strike map"] = "Стань і відкрий мапу удару",
            ["You fly"] = "Ти за штурвалом",
            ["You go on as {n}"] = "Далі ти: {n}",
            ["Ready"] = "Готово",
            ["W A S D fly, Space up, C down, X other gun, F flares, E jump out"] = "W A S D летіти, пробіл вгору, C вниз, X інша зброя, F пастки, E вистрибнути",
            ["F or a click opens the strike map, E gets out"] = "F або клік відкриває мапу удару, E вийти",
            ["W A S D drive, F smoke, X changes the seat, E gets out"] = "W A S D їхати, F дим, X змінити місце, E вийти",
            ["Artillery! Drive away"] = "Артилерія! Відʼїжджай",
            ["This game needs the newest version. Update and join again."] = "Для цієї гри потрібна найновіша версія. Онови гру й увійди ще раз.",
            ["The match has stopped. Start a new one."] = "Матч зупинився. Почніть новий.",
            ["Artillery! Take cover"] = "Артилерія! В укриття",
            ["Your side can have {n} at a time."] = "Одночасно на бік: {n}.",
            ["When you get out you go on as {n}."] = "Коли вийдеш, продовжиш як {n}.",
            ["Red are enemies that your team has found, also by drones and helicopters. Tap one of them. Only places close to a known enemy can be hit."] = "Червоні це вороги, яких знайшла твоя команда, зокрема дрони й вертольоти. Торкнись одного з них. Бити можна лише поруч із відомим ворогом.",
            ["Firing"] = "Вогонь",
            ["Fire"] = "Вогонь",
            ["Loading: {n} s"] = "Заряджання: {n} с",
            ["Loaded"] = "Заряджено",
            ["Nobody has been found right now"] = "Зараз нікого не знайдено",
            ["Too close, at least {n} m"] = "Занадто близько, щонайменше {n} м",
            ["Too far away"] = "Занадто далеко",
            ["No known enemy there"] = "Там немає відомого ворога",
            ["Wait until the truck stands still"] = "Зачекай, поки установка зупиниться",
            ["{n} missiles go for the helicopter"] = "Ракет по вертольоту: {n}",
            ["{n} rockets, about 9 m around the mark"] = "Ракет: {n}, розліт близько 9 м",
            ["Distance"] = "Відстань",
            ["Back to the truck"] = "До установки",
            ["the stick flies, the buttons with arrows go up and down, and the one with a weapon changes between the gun and rockets"] = "джойстик веде вертоліт, кнопки зі стрілками піднімають і опускають, а кнопка зброї перемикає гармату й ракети",
            ["W A S D fly, Space goes up, C down, X changes between the gun and rockets"] = "W A S D летіти, пробіл вгору, C вниз, X перемикає гармату й ракети",
            ["stop, open the strike map with the fire button and tap an enemy that your team has found. Helicopters can be hit too, but flares lead the missiles away"] = "зупинись, відкрий мапу удару кнопкою вогню й торкнись ворога, якого знайшла команда. Вертоліт теж можна збити, але пастки відводять ракети",
            ["Dust Plain"] = "Курна рівнина",
            ["Desert with an old town and vehicles, five points"] = "Пустеля зі старим містом і технікою, пʼять точок",
            ["White Airfield"] = "Білий аеродром",
            ["Airfield in the snow with vehicles, five points"] = "Засніжений аеродром із технікою, пʼять точок",
            ["Wild Field"] = "Дике поле", ["Open steppe with vehicles, five points"] = "Відкритий степ із технікою, пʼять точок", ["Hummer"] = "Хамер",
            ["Hummer with a machine gun"] = "Хамер із кулеметом", ["Fighting vehicle"] = "БМП", ["Tank"] = "Танк",
            ["Harpoon"] = "Гарпун", ["Missile that finds vehicles by itself"] = "Ракета, що сама знаходить техніку", ["Machine gun"] = "Кулемет",
            ["Autocannon"] = "Автоматична гармата", ["Cannon"] = "Танкова гармата", ["You drive"] = "Ти за кермом",
            ["You are at the gun"] = "Ти біля гармати", ["You ride along"] = "Ти пасажир", ["Launcher taken. Hold a vehicle in the sight until it locks on"] = "Ракетниця твоя. Тримай техніку в прицілі до захоплення цілі",
            ["{n} destroyed"] = "Знищено: {n}", ["W A S D drive, Space brakes, X changes the seat, E gets out"] = "W A S D їхати, пробіл гальмо, X змінити місце, E вийти", ["X changes the seat, E gets out"] = "X змінити місце, E вийти",
            ["Repairing"] = "Ремонт", ["Take the missile launcher"] = "Взяти ракетницю", ["Get in"] = "Сісти",
            ["Locked on. Fire!"] = "Ціль захоплено. Вогонь!", ["Locking on"] = "Захоплення цілі", ["No vehicle in the sight"] = "У прицілі немає техніки",
            ["Missile incoming!"] = "Летить ракета!", ["They are locking on to you"] = "Тебе беруть на приціл",
            ["Stands still while the drone flies, and carries no grenades"] = "Стоїть на місці, поки дрон летить, і не має гранат",
            ["Weapons and grenades"] = "Зброя й гранати", ["Change weapon"] = "Зміна зброї", ["Change grenade"] = "Зміна гранати", ["Scope"] = "Приціл",
            ["tap the weapon button for the next one, or hold it and slide to the one you want"] = "торкнись кнопки зброї, щоб узяти наступну, або затримай її й проведи до потрібної",
            ["hold the grenade button and slide to the one you want. A tap throws, holding and moving at once aims"] = "затримай кнопку гранати й проведи до потрібної. Дотик кидає, а якщо одразу повести пальцем, можна прицілитися",
            ["1 to 3, X or the wheel"] = "1–3, X або колесо миші", ["4 to 7, then G throws"] = "4–7, потім G кидає",
            ["you look through the sight of every weapon. The scopes of Ghost and Longbow bring things 3 and 4 times closer"] = "ти дивишся крізь приціл кожної зброї. Оптика Ghost і Longbow наближає у 3 і 4 рази", ["Aim"] = "Прицілювання", ["Aim through the sight"] = "Цілитися крізь приціл",
            ["Hold the weapon or grenade button to choose another one"] = "Затримай кнопку зброї чи гранати, щоб вибрати іншу",
            ["Energy Blade"] = "Енергоклинок", ["Two cuts, or one from behind"] = "Два удари або один зі спини",
            ["A long blade with a glowing edge. Useless across a street, final across a table."] = "Довгий клинок із сяйливим лезом. Через вулицю марний, через стіл вирішальний.",
            ["Whisper"] = "Шепіт", ["Silenced pistol, only good across a room"] = "Безшумний пістолет, добрий лише в межах кімнати",
            ["Silenced pistol of the infiltrator. It is weak and reaches only 15 metres, but hardly anybody hears it."] = "Безшумний пістолет диверсанта. Слабкий і бʼє лише на 15 метрів, зате його майже ніхто не чує.",
            ["Black smoke"] = "Чорний дим", ["Thick smoke around you. Infiltrators see through smoke with night vision"] = "Густий дим навколо тебе. Крізь дим диверсант бачить у нічному баченні",
            ["A ninja with an energy blade, bombs, smoke, and night vision that sees through any smoke"] = "Ніндзя з енергоклинком, бомбами, димом і нічним баченням, що бачить крізь будь-який дим",
            ["No armor and only a weak pistol. Keep your distance or stand together"] = "Немає броні, а пістолет слабкий. Тримай дистанцію або стійте разом",
            ["jump again beside a wall to kick yourself off it, up to three times. Your steps make no noise"] = "стрибни ще раз біля стіни, щоб відштовхнутися від неї, до трьох разів. Твоїх кроків не чути",
            ["the picture fades towards the edge of the signal. Beyond it you have 6 seconds to turn back, or the drone is lost"] = "ближче до межі звʼязку картинка гасне. За межею є 6 секунд, щоб повернутися, інакше дрон втрачено",
            ["No signal"] = "Немає сигналу", ["Turn back or the drone is lost"] = "Повертайся, інакше втратиш дрон", ["Connection to the drone lost"] = "Звʼязок із дроном втрачено", ["Strike zone"] = "Зона удару",
            ["Drone pilot"] = "Оператор дронів", ["Bombs enemies from the air, or sends a machine gun on tracks"] = "Бомбить ворогів з повітря або посилає кулемет на гусеницях",
            ["Ground drone"] = "Наземний дрон", ["Drive a small tracked drone with a machine gun that heals everybody of the team around it. You stand still meanwhile"] = "Керуй гусеничним дроном із кулеметом, що лікує всіх своїх навколо. Сам ти тим часом стоїш",
            ["Loading version {v}: {n}%"] = "Завантажую версію {v}: {n}%", ["Install version {v}"] = "Встановити версію {v}", ["Installing. Open the game again afterwards"] = "Встановлюю. Потім відкрий гру знову",
            ["The update failed. Try again"] = "Не вдалося оновити. Спробуй ще раз", ["Update to {v} ({n} MB)"] = "Оновити до {v} ({n} МБ)",
            ["Night vision"] = "Нічне бачення", ["the button with goggles. It sees far through any smoke, but only a few steps outside of it"] = "кнопка з окулярами. Бачить далеко крізь будь-який дим, але поза димом лише на кілька кроків",
            ["N. It sees far through any smoke, but only a few steps outside of it"] = "N. Бачить далеко крізь будь-який дим, але поза димом лише на кілька кроків",
            ["the stick drives, the fire button shoots. Everybody of the team inside the ring gets better"] = "джойстик веде, кнопка вогню стріляє. Усі свої всередині кола лікуються",
            ["W A S D drive, the mouse aims and shoots, R loads, F brings you back. Everybody of the team inside the ring gets better"] = "W A S D їхати, миша цілить і стріляє, R перезаряджає, F повертає тебе. Усі свої всередині кола лікуються",
            ["Dragon"] = "Дракон", ["A stream of fire that keeps burning"] = "Струмінь вогню, що горить далі",
            ["Ammo pack"] = "Набої для всіх", ["A box that keeps filling the magazines of everybody around it"] = "Ящик, що поповнює набої всім навколо",
            ["Armor pack"] = "Броня для всіх", ["A box that gives armor to everybody around it"] = "Ящик, що дає броню всім навколо",
            ["Combat Knife"] = "Бойовий ніж",
            ["Drone"] = "Дрон", ["Fly a quadcopter that spots enemies and drops bombs. You stand still meanwhile"] = "Керуй квадрокоптером, що помічає ворогів і скидає бомби. Сам ти тим часом стоїш",
            ["Fire wall"] = "Стіна вогню", ["Sets a strip of ground in front of you on fire"] = "Підпалює смугу землі перед тобою",
            ["Hold to rise, let go to hover, hold slide to sink"] = "Тримай, щоб злетіти, відпусти, щоб зависнути, тримай підкат, щоб опускатися",
            ["Reloads 25% faster and supplies the team with ammo"] = "Перезаряджає на 25% швидше й постачає команді набої",
            ["120 health, 100 armor and a machine gun that pins people down"] = "120 здоровʼя, 100 броні й кулемет, що не дає підвести голову",
            ["Slower than the others and without grenades"] = "Повільніший за інших і без гранат",
            ["Rises above the cover, hangs in the air and fires rockets from there"] = "Злітає над укриттями, зависає й стріляє звідти ракетами",
            ["Battery"] = "Батарея", ["Bombs"] = "Бомби", ["Signal"] = "Сигнал", ["The signal is getting weak"] = "Сигнал слабшає", ["On fire!"] = "Горить!",
            ["Drone shot down"] = "Дрон збито", ["Your drone was shot down"] = "Твій дрон збито", ["The drone is back"] = "Дрон повернувся", ["Skill"] = "Навичка",
            ["Bomb"] = "Бомба",
            ["Boss raid"] = "Рейд на боса",
            ["Boss"] = "Бос",
            ["Modes"] = "Режими",
            ["Houses"] = "Будинки",
            ["Houses on Dust Plain and White Airfield"] = "Будинки на Пиловій рівнині та Білому аеродромі",
            ["go in through the doors, up the stairs, and shoot from the windows. Bullets break glass and furniture, explosions also tear holes into walls, floors and stairs. Jump to climb through a window"] = "заходь крізь двері, піднімайся сходами й стріляй з вікон. Кулі б'ють скло та меблі, а вибухи ще й пробивають діри в стінах, підлозі та сходах. Стрибни, щоб вилізти у вікно",
            ["Rounds without a way back: one side plants a bomb at one of two points, the other one stops it. The sides change their tasks after three rounds."] = "Раунди без відродження: одна команда закладає бомбу на одній з двох точок, інша заважає. Після трьох раундів команди міняються завданнями.",
            ["Everybody together: four waves of enemies, then a boss. The team shares its lives."] = "Усі разом: чотири хвилі ворогів, а потім бос. Життя в команди спільні.",
            ["Plant the bomb or stop those who do. The first side to win {n} rounds wins."] = "Заклади бомбу або завадь це зробити. Перемагає команда, що першою виграє {n} раунди.",
            ["Hold out together against {n} waves, then beat the boss."] = "Витримайте разом {n} хвилі й переможіть боса.",
            ["Plant the bomb at one of the two points"] = "Заклади бомбу на одній з двох точок",
            ["Do not let them plant the bomb"] = "Не дай їм закласти бомбу",
            ["The boss is beaten"] = "Боса переможено",
            ["The team is out of lives"] = "У команди скінчилися життя",
            ["Round {n}"] = "Раунд {n}",
            ["You carry the bomb"] = "Бомба в тебе",
            ["You attack"] = "Ви атакуєте",
            ["You defend"] = "Ви захищаєтесь",
            ["The bomb is planted"] = "Бомбу закладено",
            ["Do not let them reach it"] = "Не підпускай їх до неї",
            ["Take it apart!"] = "Знешкодь її!",
            ["The bomb is taken apart"] = "Бомбу знешкоджено",
            ["The bomb was dropped"] = "Бомбу загублено",
            ["{n} has the bomb"] = "Бомба в {n}",
            ["Round won"] = "Раунд виграно",
            ["Round lost"] = "Раунд програно",
            ["Wave {n}"] = "Хвиля {n}",
            ["Here they come!"] = "Вони йдуть!",
            ["Wave {n} is beaten"] = "Хвилю {n} відбито",
            ["Health and ammo are full again"] = "Здоров'я та набої знову повні",
            ["The boss is here!"] = "Бос уже тут!",
            ["A walking machine. Bullets do nothing, only launchers and explosives hurt it"] = "Крокуюча машина. Кулі їй не страшні, шкодять лише ракети й вибухівка",
            ["Walker"] = "Крокун", ["Aim to look for vehicles"] = "Приціляйся, щоб шукати техніку",
            ["Stick a bomb on"] = "Приліпити бомбу", ["Sticky bomb"] = "Липка бомба", ["Sticky bombs"] = "Липкі бомби",
            ["Volt"] = "Вольт", ["Fifty rounds in a tiny gun"] = "П'ятдесят набоїв у маленькій зброї", ["Personal defence weapon. The magazine lies on top and holds fifty rounds, so there is no need to reload in the middle of a fight. Weak beyond 25 metres."] = "Компактний пістолет-кулемет. Магазин лежить зверху і вміщує п'ятдесят набоїв, тож не доведеться перезаряджати посеред бою. Далі 25 метрів слабкий.",
            ["Girder"] = "Балка", ["Short carbine for work and for the way there"] = "Короткий карабін для роботи й дороги до неї", ["Compact carbine with a sliding stock. Quicker in the hands than a rifle, and still good across a street."] = "Компактний карабін з висувним прикладом. Швидший у руках за гвинтівку і добре б'є через вулицю.",
            ["Riveter"] = "Клепальник", ["Heavy slugs that go through light armour"] = "Важкі кулі, що пробивають легку броню", ["Rifle for slugs. Slow, but it hurts light vehicles and helicopters and takes cover apart three times as fast."] = "Гвинтівка під важкі кулі. Повільна, але шкодить легкій техніці й гелікоптерам і втричі швидше розбиває укриття.",
            ["Spike"] = "Шип", ["One light rocket against vehicles"] = "Одна легка ракета проти техніки", ["Light launcher that flies straight. One hit takes most of a car, and two or three stop heavy armour. It does not follow anybody."] = "Легка ракетниця, б'є прямо. Одне влучання знищує майже всю машину, два-три зупиняють важку броню. Ціль не переслідує.",
            ["Takes points 50% faster, repairs vehicles and carries a light launcher against them"] = "Захоплює точки на 50% швидше, лагодить техніку і носить легку ракетницю проти неї",
            ["the boss of the raids. Walks on two legs, and only rockets and other explosives hurt it"] = "бос рейдів. Ходить на двох ногах, шкодять йому лише ракети та інша вибухівка",
            ["You have a missile launcher against the boss"] = "У вас є ракетниця проти боса",
            ["Attack: {n}"] = "Атака: {n}",
            ["Defence: {n}"] = "Захист: {n}",
            ["Next round"] = "Далі раунд",
            ["Round"] = "Раунд",
            ["Lives"] = "Життя",
            ["Enemies"] = "Вороги",
            ["Next wave in {n}"] = "Хвиля за {n}",
            ["Beat it"] = "Переможи його",
            ["Wave"] = "Хвиля",
            ["No lives left. The others fight on"] = "Життя скінчилися. Інші ще б'ються",
            ["Reload and get ready"] = "Перезарядись і готуйся",
            ["You are back in the next round"] = "Ти повернешся в наступному раунді",
            ["Taking the bomb apart"] = "Знешкодження бомби",
            ["Planting the bomb"] = "Закладання бомби",
            ["Hold to plant the bomb"] = "Тримай, щоб закласти бомбу",
            ["Hold to take the bomb apart"] = "Тримай, щоб знешкодити бомбу",
            ["Defend points {a} and {b}"] = "Захищай точки {a} та {b}",
            ["Carry the bomb to point {a} or {b}"] = "Неси бомбу на точку {a} або {b}",
            ["Pick up the bomb"] = "Підбери бомбу",
            ["Protect {n}, who has the bomb"] = "Прикривай: бомба в {n}",
            ["Guard the bomb"] = "Охороняй бомбу",
            ["Take the bomb apart"] = "Знешкодь бомбу",
            ["You beat the boss!"] = "Ви перемогли боса!",
            ["The enemies were stronger"] = "Вороги виявилися сильнішими",
            ["Mode"] = "Режим", ["Battle for points"] = "Бій за точки", ["Hide and seek"] = "Хованки", ["Your role"] = "Твоя роль", ["Seeker"] = "Шукач", ["Hider"] = "Ховаєшся", ["Hiders"] = "Ховаються",
            ["New Year Square"] = "Новорічна площа", ["One player seeks. The others turn into things on the map and hide."] = "Один гравець шукає. Інші перетворюються на предмети на мапі й ховаються.",
            ["One player seeks, another one every round. The others turn into things and hide. The next round starts by itself."] = "Один гравець шукає, щораунду інший. Решта перетворюються на предмети й ховаються. Наступний раунд починається сам.",
            ["Players"] = "Гравці", ["You are the seeker"] = "Ти шукаєш", ["You are hiding"] = "Ти ховаєшся", ["Close your eyes. The others are hiding"] = "Заплющ очі. Інші ховаються", ["Turn into a thing and stand still"] = "Перетворись на предмет і не рухайся",
            ["Go and find them!"] = "Шукай!", ["The seeker is coming!"] = "Шукач іде!", ["Some things here are not what they seem"] = "Деякі предмети тут несправжні", ["Stand still"] = "Не рухайся", ["The seeker rings the bells!"] = "Шукач дзвонить у дзвіночки!",
            ["Out of strength"] = "Забракло сил", ["You were found"] = "Тебе знайшли", ["Every miss costs health"] = "Кожен промах забирає здоровʼя", ["Found!"] = "Знайдено!", ["{n} was found"] = "Знайдено: {n}", ["Everybody was found"] = "Усіх знайдено", ["The hiders win!"] = "Ті, хто ховався, перемогли!", ["The seeker wins!"] = "Шукач переміг!", ["Nobody found you"] = "Тебе ніхто не знайшов", ["Found: {n}"] = "Знайдено: {n}",
            ["Hiding"] = "Ховаються", ["Seeking"] = "Пошук", ["Hidden"] = "Сховано", ["Found"] = "Знайдено", ["Turn into"] = "Стати", ["Another look"] = "Інший вигляд", ["Bells"] = "Дзвіночки", ["The others are hiding"] = "Інші ховаються", ["Get ready"] = "Приготуйся", ["shot at real things"] = "стріляв по справжніх предметах",
            ["Back to the room"] = "До кімнати", ["Next round soon"] = "Скоро наступний раунд", ["Shoot at things that look wrong. The bells tell where to look"] = "Стріляй по підозрілих предметах. Дзвіночки підкажуть, де шукати",
            ["Red gift"] = "Червоний подарунок", ["Tall gift"] = "Високий подарунок", ["Snowman"] = "Сніговик", ["Candy cane"] = "Карамельна тростина", ["Little fir"] = "Ялинка", ["Barrel"] = "Бочка", ["Lantern"] = "Ліхтар", ["Sack of presents"] = "Мішок подарунків", ["Firewood"] = "Дрова", ["Nutcracker"] = "Лускунчик",
            ["Knocked out {a}, was out {b} times"] = "Нокаутів: {a}, програно сутичок: {b}",
        };

        public static void Start()
        {
            foreach (var q in Pack.D(Pack.Read("Baked/uk"))) Uk.TryAdd(q.Key, (string)q.Value);
        }

        /// The text in the language of the player. Whatever stands in braces is replaced: T("Point {s}", ("s", "A")).
        public static string T(string key, params (string name, object value)[] with)
        {
            if (string.IsNullOrEmpty(key)) return "";
            if (Prefs.lang != "uk" || !Uk.TryGetValue(key, out var text)) text = key;
            foreach (var (name, value) in with) text = text.Replace("{" + name + "}", value.ToString());
            return text;
        }
    }

    /// What the player chose, kept on the device.
    public static class Prefs
    {
        public static string name = "", map = "valley", lang = "uk", token = "", key = "";
        /// 0 easy, 1 normal, 2 hard; and 0 for the Raiders, 1 for the Wardens.
        public static int level = 1, side, kind, arm;
        /// 0 a battle for points, 1 hide and seek. There 0 is the side of the seeker.
        public static int mode;
        /// The second skill of a class that has two of them.
        public static bool pick;
        /// Step of the sharpness, or -1 for a picture that adapts by itself.
        public static int sharp = -1;
        public static float sens = 1, scoped = 1, music = 0.7f, effects = 0.8f;
        /// `auto` fires by itself, and `help` slows the view down on an enemy. Both are for thumbs.
        public static bool auto = true, help = true, first, sights = true, rate = true;
        /// Which of the three layouts of buttons is in use.
        public static int layout;

        public static void Read()
        {
            var own = Application.systemLanguage;
            string S(string k, string or) => PlayerPrefs.GetString(k, or);
            int I(string k, int or) => PlayerPrefs.GetInt(k, or);
            name = S("name", name);
            map = S("map", map);
            lang = S("lang", own == SystemLanguage.Ukrainian || own == SystemLanguage.Russian || own == SystemLanguage.Belarusian ? "uk" : "en");
            token = S("token", token);
            key = S("key", key);
            level = I("level", level);
            side = I("side", side);
            mode = I("mode", mode);
            kind = I("kind", kind);
            arm = I("arm", arm);
            pick = I("pick", 0) != 0;
            sharp = I("sharp", sharp);
            sens = PlayerPrefs.GetFloat("sens", sens);
            music = PlayerPrefs.GetFloat("music", music);
            effects = PlayerPrefs.GetFloat("effects", effects);
            scoped = PlayerPrefs.GetFloat("scoped", scoped);
            auto = I("auto", 1) != 0;
            help = I("help", 1) != 0;
            layout = Mathf.Clamp(I("layout", 0), 0, Layout.Slots - 1);
            first = I("first", 0) != 0;
            sights = I("sights", 1) != 0;
            rate = I("rate", 1) != 0;
        }

        public static void Save()
        {
            foreach (var (k, v) in new[] { ("name", name), ("map", map), ("lang", lang), ("token", token), ("key", key) }) PlayerPrefs.SetString(k, v);
            foreach (var (k, v) in new[] { ("level", level), ("side", side), ("mode", mode), ("kind", kind), ("arm", arm), ("pick", pick ? 1 : 0), ("sharp", sharp), ("auto", auto ? 1 : 0), ("help", help ? 1 : 0), ("layout", layout), ("first", first ? 1 : 0), ("sights", sights ? 1 : 0), ("rate", rate ? 1 : 0) }) PlayerPrefs.SetInt(k, v);
            foreach (var (k, v) in new[] { ("sens", sens), ("scoped", scoped), ("music", music), ("effects", effects) }) PlayerPrefs.SetFloat(k, v);
            PlayerPrefs.Save();
        }
    }
}
