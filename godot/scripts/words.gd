class_name Words extends RefCounted
## Text that the browser game does not have, and icons it draws elsewhere. English is the key.

const UK := {
	"The code is copied": "Код скопійовано",
	"Loading": "Завантаження", "Sound": "Звук", "Yes": "Так", "No": "Ні", "Sharpness": "Чіткість", "adapts by itself": "сама підлаштовується", "Language": "Мова", "Easy": "Легко",
	"View": "Вид", "From the shoulder": "Від плеча", "Through the eyes": "Від першої особи", "Fire by itself on touch": "Автовогонь на сенсорі", "Frames a second": "Кадри за секунду", "Pause": "Пауза",
	"New match": "Новий матч", "Main menu": "Головне меню", "Victory!": "Перемога!", "Defeat": "Поразка", "fps": "кадрів/с", "On average {a} frames a second, {b} in the hardest moments": "У середньому {a} кадрів/с, у найважчі миті {b}",
	"40 and more: {n}% of the time": "40 і більше кадрів: {n}% часу", "cost {n}": "ціна {n}", "Weapon": "Зброя", "Where to come back": "Куди повернутися", "free": "безкоштовно", "Return in {n}": "Повернення через {n}",
	"blast": "вибух", "sentry": "турель", "fire": "вогонь", "Armor": "Броня", "Enemies on the map for {n} s": "Ворогів видно ще {n} с", "Player": "Гравець", "Points": "Очки", "Help": "Допомога", "You": "Ти",
	"Trial on Godot": "Версія на Godot", "Bots play for both sides, you against them": "Боти грають за обидві сторони", "m": "м", "Watching {n}": "Дивимося за: {n}", "Look around": "Огляд",
	"Clothes": "Одяг", "Coins": "Монети", "At least 8 characters. There is no way to recover it yet, so write it down.": "Щонайменше 8 символів. Відновити пароль поки не можна, тож запиши його.",
	"Create a room and send its code to your friends. Bots take the empty places.": "Створи кімнату й надішли друзям її код. Порожні місця займуть боти.", "Create a room": "Створити кімнату",
	"Bots fill the empty spots, eight on each side.": "Порожні місця займуть боти, по вісім на кожному боці.", "Switch side": "Перейти сюди", "Copy the code": "Копіювати код",
	"Play against bots": "Грати з ботами", "{n} points on the map": "точок на мапі: {n}", "Hold {s}": "Утримуй точку {s}", "The map could not be loaded. Check the connection": "Не вдалося завантажити мапу. Перевір зʼєднання", "Start": "Старт", "Skills": "Навички", "Knocked out {a}, was out {b} times": "Нокаутів: {a}, програно сутичок: {b}",
}

const ICONS := {
	jump = "<path d='M12 3l9 9-2.6 2.6L12 8.200l-6.400 6.400L3 12zM12 11l9 9-2.600 2.600L12 16.200l-6.400 6.400L3 20z'/>",
	zoom = "<path d='M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.600a7.400 7.400 0 1 1 0 14.800 7.400 7.400 0 0 1 0-14.800zM10.800 7.500h2.400v3.300h3.300v2.400h-3.300v3.300h-2.400v-3.300H7.500v-2.400h3.300z'/>",
	fire = "<path d='M10.800 1h2.400v6h-2.400zM10.800 17h2.400v6h-2.400zM1 10.800h6v2.400H1zM17 10.800h6v2.400h-6zM12 8.600a3.400 3.400 0 1 0 0 6.800 3.400 3.400 0 0 0 0-6.800z'/>",
	slide = "<path d='M6.500 4a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM3 11l5-.8 5.500 4.800H21v2.800h-8.500L8 14l-3 3 5 2.200v2.500L1.500 18z'/>",
	reload = "<path d='M12 3.500V0l6 5-6 5V6.500a5.800 5.800 0 1 0 5.800 5.800h3A8.800 8.800 0 1 1 12 3.500z'/>",
	swap = "<path d='M7 3v4h13v3H7v4L1 8.500zM17 10.500v4H4v3h13v4l6-5.500z'/>",
	nade0 = "<path d='M9.500 1.500h5V5h-5z'/><path d='M15 2.200l5.800 3.300-.6 6.500-1.800-.2.400-5.200-4.200-2.300z'/><path d='M12 6.300c5 0 7.800 3.500 7.800 8.200S16.800 23 12 23s-7.800-3.800-7.800-8.500S7 6.300 12 6.300z'/>",
	nade1 = "<path d='M7 19.500a5 5 0 0 1-1-9.900A6.500 6.500 0 0 1 18.500 8.500a5.500 5.500 0 0 1-.5 11z'/>",
	nade2 = "<path d='M12 0l2.200 7.300L21 3.500l-3.800 6.300L24 12l-6.800 2.200 3.800 6.300-6.800-3.800L12 24l-2.200-7.300L3 20.500l3.800-6.300L0 12l6.800-2.200L3 3.500l6.800 3.800z'/>",
	nade3 = "<path d='M13 1c.5 4.500 6.500 6.500 6.500 13.300A7.500 7.500 0 0 1 12 22.500a7.500 7.500 0 0 1-7.500-8c0-3.300 2-5 2.500-8 2 .8 3 2.200 3.300 4C12.300 8 13.500 5 13 1z'/>",
	view = "<path d='M12 4.500c5 0 8.800 3.600 11 7.500-2.200 3.900-6 7.500-11 7.500S3.200 15.900 1 12c2.200-3.900 6-7.500 11-7.500zm0 3a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z'/>",
	head = "<path d='M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm0 3a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'/>",
	base = "<path d='M12 2l11 9-1.800 2.200L20 12.200V22h-6v-6h-4v6H4v-9.800l-1.200 1L1 11z'/>",
	inf = "<path d='M7 7.500c-2.500 0-4.500 2-4.500 4.500s2 4.500 4.500 4.500c2 0 3.500-1.200 5-3 1.500 1.800 3 3 5 3 2.500 0 4.500-2 4.500-4.500s-2-4.500-4.500-4.500c-2 0-3.500 1.200-5 3-1.500-1.800-3-3-5-3zm0 2.300c1.200 0 2.200.9 3.500 2.200-1.300 1.300-2.300 2.200-3.500 2.200a2.200 2.200 0 0 1 0-4.400zm10 0a2.200 2.200 0 0 1 0 4.400c-1.200 0-2.200-.9-3.500-2.200 1.300-1.300 2.300-2.200 3.500-2.200z'/>",
	list = "<path d='M3 4h18v3H3zM3 10.500h18v3H3zM3 17h18v3H3z'/>",
	armor = "<path d='M12 1l9.500 3.300v7.200c0 6-4 9.700-9.500 11.700-5.500-2-9.500-5.700-9.500-11.700V4.300z'/>",
	progress = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><path d='M4 20V13M10 20V9M16 20V5M3 20.500h18M14 6.500L16.500 4 19 6.500'/></g>",
	inventory = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><path d='M4 8h16v12H4zM8 8V5a4 4 0 0 1 8 0v3M4 13h16'/></g>",
	shop = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><path d='M3 4h3l2.500 11h9L20 7H7'/><circle cx='10' cy='19.500' r='1.400'/><circle cx='16.500' cy='19.500' r='1.400'/></g>",
	arsenal = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><path d='M2.500 8H21v4h-7l-1 3H9.500l-1.500 5H4l1.500-8h-3z'/></g>",
	help = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9'/><path d='M9.300 9.300a2.800 2.800 0 1 1 4 2.600c-.900 .500-1.300 1-1.300 2M12 17.200v.1'/></g>",
	gear = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='3.200'/><path d='M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100'/></g>",
	left = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><path d='M15 4l-8 8 8 8'/></g>",
	right = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><path d='M9 4l8 8-8 8'/></g>",
	close = "<g fill='none' stroke='#fff' stroke-width='2.200' stroke-linecap='round' stroke-linejoin='round'><path d='M5 5l14 14M19 5L5 19'/></g>",
}
