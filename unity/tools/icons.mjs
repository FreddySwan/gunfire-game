// Draws all icons into one picture, ten in a row, 96 points each: node tools/icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

// Icons that the browser game draws elsewhere, for the buttons with lines of the same width
const MORE = {
	jump: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M5 13l7-7 7 7M5 19l7-7 7 7'/></g>`,
	zoom: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='8'/><path d='M12 8v8M8 12h8'/></g>`,
	fire: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M12 2v5M12 17v5M2 12h5M17 12h5'/><circle cx='12' cy='12' r='3.2'/></g>`,
	slide: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><circle cx='8' cy='6' r='2.4'/><path d='M6 11l4 5h9M10 12l5 1M3 20h18'/></g>`,
	reload: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M19 12a7 7 0 1 1-2-5M17 3v4h-4'/></g>`,
	heart: `<path d='M12 20.5S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11.5-8.5 11.5z'/>`,
	nade0: `<path d='M9.500 1.500h5V5h-5z'/><path d='M15 2.200l5.800 3.300-.6 6.500-1.800-.2.400-5.200-4.200-2.300z'/><path d='M12 6.300c5 0 7.800 3.500 7.800 8.200S16.800 23 12 23s-7.800-3.800-7.800-8.500S7 6.300 12 6.300z'/>`,
	nade1: `<path d='M7 19.500a5 5 0 0 1-1-9.900A6.500 6.500 0 0 1 18.500 8.500a5.500 5.500 0 0 1-.5 11z'/>`,
	nade2: `<path d='M12 0l2.200 7.300L21 3.500l-3.800 6.300L24 12l-6.800 2.200 3.800 6.300-6.800-3.800L12 24l-2.200-7.300L3 20.500l3.800-6.300L0 12l6.800-2.200L3 3.500l6.800 3.800z'/>`,
	nade3: `<path d='M13 1c.5 4.500 6.500 6.500 6.500 13.300A7.500 7.500 0 0 1 12 22.500a7.500 7.500 0 0 1-7.500-8c0-3.300 2-5 2.500-8 2 .8 3 2.200 3.300 4C12.300 8 13.500 5 13 1z'/>`,
	view: `<path d='M12 4.500c5 0 8.800 3.600 11 7.500-2.200 3.900-6 7.500-11 7.500S3.200 15.900 1 12c2.200-3.900 6-7.500 11-7.500zm0 3a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z'/>`,
	head: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='7.5'/><circle cx='12' cy='12' r='1.5'/><path d='M12 1.5v5M12 17.5v5M1.5 12h5M17.5 12h5'/></g>`,
	base: `<path d='M12 2l11 9-1.800 2.200L20 12.200V22h-6v-6h-4v6H4v-9.800l-1.200 1L1 11z'/>`,
	inf: `<path d='M7 7.500c-2.500 0-4.500 2-4.500 4.500s2 4.500 4.500 4.500c2 0 3.500-1.200 5-3 1.500 1.800 3 3 5 3 2.500 0 4.500-2 4.500-4.500s-2-4.500-4.500-4.500c-2 0-3.500 1.200-5 3-1.500-1.800-3-3-5-3zm0 2.300c1.200 0 2.200.9 3.500 2.200-1.300 1.300-2.300 2.200-3.500 2.200a2.200 2.200 0 0 1 0-4.400zm10 0a2.200 2.200 0 0 1 0 4.400c-1.200 0-2.200-.9-3.500-2.200 1.300-1.300 2.300-2.200 3.500-2.200z'/>`,
	list: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M4 7h16M4 12h16M4 17h16'/></g>`,
	armor: `<path d='M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z'/>`,
	class9: `<path d='M12.500 1c.8 4.200 6.700 6.600 6.700 13.200A7.200 7.200 0 0 1 12 21.500a7.200 7.200 0 0 1-7.200-7.600c0-3.300 2.200-4.900 2.700-7.700 1.700.8 2.700 2.200 3 3.900C11.900 7.900 13 5 12.500 1z'/><path class="b" d='M12.200 12c.3 1.800 2.700 2.700 2.700 5a2.900 2.900 0 0 1-5.800 0c0-1.300.9-2 1.100-3.200.6.300 1 .8 1.200 1.400.5-.8.900-1.800.8-3.200z'/>`,
	class10: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M8.500 9.500L5.500 6.500M15.500 9.500l3-3M8.500 14.500l-3 3M15.500 14.500l3 3'/><path d='M2 5.500h7M15 5.500h7M2 18.500h7M15 18.500h7'/></g><path d='M8 8.500h8v7H8z'/><circle class="b" cx='12' cy='12' r='1.700'/>`,
	rover: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M5 14.500h14a3 3 0 0 1 0 6H5a3 3 0 0 1 0-6zM6 14.500v-3h12v3M12 11.500V8'/></g><path d='M8 4.500h7v4H8zM1.500 5.500H8v2H1.500z'/><circle cx='7' cy='17.500' r='1.200'/><circle cx='12' cy='17.500' r='1.200'/><circle cx='17' cy='17.500' r='1.200'/>`,
	night: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><circle cx='7' cy='14' r='4.500'/><circle cx='17' cy='14' r='4.500'/><path d='M11 12.500h2M3.500 10.500L6 5h3l1 4M20.500 10.500L18 5h-3l-1 4'/></g><circle cx='7' cy='14' r='1.800'/><circle cx='17' cy='14' r='1.800'/>`,
	drone: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M8.500 9.500L5.500 6.500M15.500 9.500l3-3M8.500 14.500l-3 3M15.500 14.500l3 3'/><path d='M2 5.500h7M15 5.500h7M2 18.500h7M15 18.500h7'/></g><path d='M8 8.500h8v7H8z'/><circle class="b" cx='12' cy='12' r='1.700'/>`,
	ammo: `<path d='M4.500 9.500C4.500 6 5.600 3.500 6.500 2c.9 1.500 2 4 2 7.500V17h-4zM10 9.500C10 6 11.100 3.500 12 2c.9 1.500 2 4 2 7.500V17h-4zM15.500 9.500c0-3.500 1.100-6 2-7.500.9 1.500 2 4 2 7.500V17h-4zM4 18.500h5V22H4zM9.500 18.500h5V22h-5zM15 18.500h5V22h-5z'/>`,
	plates: `<path d='M10 2.500l7.500 2.800V10c0 4.700-3.300 8-7.500 9.400C5.800 18 2.500 14.700 2.500 10V5.300z'/><path class="b" d='M13 11h10v11H13z'/><path d='M16.700 12.500h2.600v2.700H22v2.600h-2.700v2.700h-2.600v-2.700H14v-2.600h2.700z'/>`,
	wall: `<path d='M2 21v-6c0-2.500 1.500-3.600 1.900-5.800C6 10.400 7 12 7.200 13.500 8.300 11 8.500 6.500 11 2c.6 4.500 3.400 6.500 4 10 .9-1.200 1.100-2.600 1-4 3 2 6 4.600 6 8.500V21z'/><path d='M1 22h22v1.500H1z'/>`,
	bomb: `<path d='M10.500 7.500L8 4V1.500h8V4l-2.500 3.500c2.700.8 4 3 4 5.700 0 4-3 7.300-5.500 9.300-2.500-2-5.500-5.300-5.500-9.300 0-2.700 1.300-4.900 4-5.700z'/>`,
	truck: `<path d='M1 15.500v-3.300l2.600-.6L6.800 7.500h7.700l3.600 3.900 3.900.7c.7.1 1 .6 1 1.200v2.200h-2a3 3 0 0 0-5.800 0H8.800a3 3 0 0 0-5.800 0z'/><circle cx='5.900' cy='16.500' r='2.200'/><circle cx='18.100' cy='16.500' r='2.200'/><path class="b" d='M7.600 8.900h2.700v2.500H5.700zM11.500 8.900h2.400l2.200 2.500h-4.600z'/>`,
	gunner: `<path d='M1 16.500v-3.300l2.600-.6 3.200-3.600h7.700l3.600 3.400 3.900.7c.7.1 1 .6 1 1.200v2.200h-2a3 3 0 0 0-5.800 0H8.800a3 3 0 0 0-5.800 0z'/><circle cx='5.900' cy='17.500' r='2.200'/><circle cx='18.100' cy='17.500' r='2.200'/><path d='M7.500 5.200h4V4h2.200v1h7.800v1.500h-7.800v1h-2.200v1.500h-2V7.300h-2z'/><path class="b" d='M7.700 10.200h2.600v2.300H5.700zM11.500 10.200h2.400l2.100 2.300h-4.500z'/>`,
	ifv: `<path d='M1.500 10.500h16l5 3-1.500 2.500H2z'/><path d='M6 6h7l1.500 1.200h8.500v1.300h-8.300L14 9.800H5z'/><path d='M3.500 16.800h16.700c1.200 0 1.800.8 1.300 1.700l-.6.900c-.3.500-.8.800-1.400.8H4.600c-.6 0-1.100-.3-1.400-.8l-.8-1c-.5-.8 0-1.600 1.100-1.600z'/><g class="b"><circle cx='6' cy='18.500' r='1'/><circle cx='10' cy='18.500' r='1'/><circle cx='14' cy='18.500' r='1'/><circle cx='18' cy='18.500' r='1'/></g>`,
	tank: `<path d='M.8 11.500h19l3 1.800-1.300 2.700H1.500z'/><path d='M4 6h9.500l2 1.500H24v1.800h-8.500l-1 1.500H3z'/><path d='M2.800 16.500h18.200c1.300 0 2 1 1.400 2l-.8 1.300c-.4.700-1 1-1.700 1H4c-.7 0-1.300-.3-1.700-1l-.9-1.400c-.6-1 .1-1.900 1.400-1.900z'/><g class="b"><circle cx='5' cy='18.600' r='1.200'/><circle cx='9.700' cy='18.600' r='1.200'/><circle cx='14.300' cy='18.600' r='1.200'/><circle cx='19' cy='18.600' r='1.200'/></g>`,
	class11: `<path d='M.8 11.500h19l3 1.800-1.300 2.700H1.500z'/><path d='M4 6h9.500l2 1.500H24v1.800h-8.500l-1 1.500H3z'/><path d='M2.800 16.500h18.200c1.300 0 2 1 1.400 2l-.8 1.300c-.4.700-1 1-1.700 1H4c-.7 0-1.300-.3-1.700-1l-.9-1.400c-.6-1 .1-1.900 1.400-1.900z'/><g class="b"><circle cx='5' cy='18.600' r='1.200'/><circle cx='9.700' cy='18.600' r='1.200'/><circle cx='14.300' cy='18.600' r='1.200'/><circle cx='19' cy='18.600' r='1.200'/></g>`,
	class12: `<path d='M1.500 4.200h17v1.600h-7.600v2h1.600c3.600 0 6.600 2.600 7.600 6.200.300 1.200-.5 2.200-1.700 2.200H11c-1.700 0-2.800-.8-3.500-2.300L6.300 11.500 1.300 10V6.500h1.600l1 2.200h5.300v-3H1.500z' transform='translate(1.500 1)'/><path class="b" d='M14.700 10.200c2.200.4 3.900 1.700 4.800 3.700h-4.800z'/><path d='M9 19.300h11v1.700H9zM12 17h1.500v2.500H12zM16 17h1.500v2.500H16z'/>`,
	class13: `<path d='M1 14.500h13.500V9.800h4.300l3.700 3.700v4H1z'/><path d='M1.200 9.800L12.300 2.200l2.200 3.200L3.400 13z'/><circle cx='5' cy='18.500' r='2.100'/><circle cx='10' cy='18.500' r='2.100'/><circle cx='18.300' cy='18.500' r='2.100'/><path class="b" d='M16 11.200h2.300l2 2.200H16zM5.500 8.600l5.300-3.600.7 1L6.200 9.700z'/>`,
	heli: `<path d='M1.500 4.200h17v1.600h-7.600v2h1.600c3.600 0 6.600 2.600 7.600 6.200.300 1.200-.5 2.200-1.700 2.200H11c-1.700 0-2.800-.8-3.500-2.300L6.300 11.500 1.300 10V6.500h1.600l1 2.200h5.300v-3H1.500z' transform='translate(1.500 1)'/><path class="b" d='M14.700 10.200c2.200.4 3.900 1.700 4.800 3.700h-4.800z'/><path d='M9 19.300h11v1.700H9zM12 17h1.500v2.500H12zM16 17h1.500v2.500H16z'/>`,
	sticky: `<path d='M3 8h18v11H3z'/><path class="b" d='M6.500 8h2v11h-2zM15.500 8h2v11h-2zM10 10.500h4v3.500h-4z'/><path d='M8 3.500h8V8h-2V5.500h-4V8H8z'/>`,
	mech: `<path d='M7.500 2h9l2.300 3.200v5L16.500 13h-9l-2.300-2.800v-5z'/><path d='M0.800 5h3.400v7H0.800zM19.800 5h3.400v7h-3.400z'/><path d='M8 13.500h3l-2 4 1.500 3.300V22.500H4.500v-1.700l2.300-.8-1-2.700zM13 13.500h3l2.200 3.800-1 2.700 2.300.8v1.700h-6v-1.700l1.500-3.300z'/><path class="b" d='M9 5h6v1.700H9zM9 7.700h6v1.700H9z'/>`,
	battery: `<path d='M1 14.500h13.500V9.800h4.300l3.700 3.700v4H1z'/><path d='M1.200 9.800L12.300 2.200l2.200 3.200L3.400 13z'/><circle cx='5' cy='18.500' r='2.100'/><circle cx='10' cy='18.500' r='2.100'/><circle cx='18.300' cy='18.500' r='2.100'/><path class="b" d='M16 11.200h2.300l2 2.200H16zM5.500 8.600l5.300-3.600.7 1L6.200 9.700z'/>`,
	flares: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M12 3v5M12 8L4.500 16M12 8l7.500 8M12 8l-3 12M12 8l3 12'/></g><circle cx='4' cy='17.500' r='1.900'/><circle cx='20' cy='17.500' r='1.900'/><circle cx='8.700' cy='21.300' r='1.900'/><circle cx='15.300' cy='21.300' r='1.900'/>`,
	shroud: `<path d='M5.500 12a3.800 3.800 0 0 1 .4-7.400A5.600 5.600 0 0 1 16.500 4a4.300 4.300 0 0 1 2.300 8c1.700 0 3 1.200 3 2.800S20.500 17.600 18.900 17.600H5.200a2.800 2.800 0 0 1 .3-5.600z'/><path d='M4 19.300h10v2H4zM16 19.300h4.500v2H16z'/><path class="b" d='M7 9.200c1.600-1.500 3.200-2.200 5-2.200s3.400.7 5 2.200c-1.600 1.500-3.200 2.200-5 2.200s-3.400-.7-5-2.200z'/><circle cx='12' cy='9.200' r='1.300'/>`,
	screen: `<path d='M6 13.500a4 4 0 0 1-.8-7.900A5.200 5.200 0 0 1 15.200 4.700a4.400 4.400 0 0 1 3.300 8.800z'/><path d='M3 16h14v2H3zM7 19.500h14v2H7z'/>`,
	strike: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='15.500' r='6.300'/><path d='M12 12.500v6M9 15.500h6'/></g><path d='M12 1.200l1.800 3.300v5h-3.600v-5zM5.200 2.700l1.300 2.400v3.600H3.900V5.100zM18.800 2.700l1.300 2.400v3.600h-2.600V5.100z'/>`,
	guide: `<path d='M3 3.500c3.300-.7 6-.2 8 1.300v16c-2-1.400-4.700-1.900-8-1.300zM21 3.500c-3.300-.7-6-.2-8 1.300v16c2-1.400 4.700-1.900 8-1.300z'/>`,
	missile: `<path d='M21.800 2.200c-4.200-.3-7.300.7-9.800 3.200L6.200 11.200l6.600 6.600L18.600 12c2.500-2.500 3.500-5.600 3.200-9.800zM5.600 12.800L2 13.500l3 3zM11.200 18.400l-.7 3.600-3-3zM5.500 16.500L2.200 21.800l5.300-3.300z'/>`,
	enter: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M13 3.500h7v17h-7M3 12h11M10 7.500l4.500 4.500L10 16.500'/></g>`,
	exit: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><path d='M11 3.500H4v17h7M9.500 12H21M16.500 7.500L21 12l-4.500 4.500'/></g>`,
	seat: `<path d='M6 2.500h3.800c.7 0 1.200.4 1.300 1l1.500 9h5.400c1.200 0 2 .8 2 2v7h-2.800V17H9.500c-1 0-1.800-.7-2-1.700L4.700 4c-.2-.8.4-1.500 1.300-1.500z'/><path d='M15.500 1.500l5 3.500-5 3.500V6.300H13V3.700h2.500z'/>`,
	wheel: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='9.500'/><circle cx='12' cy='12' r='2.500'/><path d='M2.500 11l7 .5M21.500 11l-7 .5M12 14.500v7'/></g>`,
	brake: `<g fill='none' stroke='#fff' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='7'/><path d='M12 8v5M12 15.700v.3M3.300 6a10.500 10.500 0 0 0 0 12M20.700 6a10.500 10.500 0 0 1 0 12'/></g>`,
};
const to = new URL('../Assets/Resources/Baked/', import.meta.url);
const icons = { ...JSON.parse(readFileSync(new URL('icons.json', to))), ...MORE }, names = Object.keys(icons), cell = 96, across = 10;
const svg = names.map((id, n) => `<svg x="${n % across * cell + 4}" y="${Math.floor(n / across) * cell + 4}" width="88" height="88" viewBox="0 0 24 24" fill="#fff">${icons[id].replaceAll('class="b"', 'fill="#10130d"')}</svg>`).join('');
const w = across * cell, h = Math.ceil(names.length / across) * cell;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: w, height: h } });
await page.setContent(`<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="display:block">${svg}</svg>`);
writeFileSync(new URL('icons.png', to), await page.screenshot({ omitBackground: true }));
writeFileSync(new URL('iconnames.json', to), JSON.stringify(names));
// The logo of the page before the game, for the start screen
const high = 288, logo = readFileSync(new URL('../Assets/WebGLTemplates/Gunfire/logo.svg', import.meta.url), 'utf8');
await page.setViewportSize({ width: 1290, height: high });
await page.setContent(`<body style="margin:0;background:transparent"><style>svg { display: block; width: 1290px; height: ${high}px }</style>${logo}`);
writeFileSync(new URL('logo.png', to), await page.screenshot({ omitBackground: true }));
await browser.close();
console.log(`${names.length} icons, ${w}x${h}`);
