// Draws all icons into one picture, ten in a row, 96 points each: node tools/icons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

// Icons that the browser game draws elsewhere
const MORE = {
	jump: `<path d='M12 3l9 9-2.6 2.6L12 8.200l-6.400 6.400L3 12zM12 11l9 9-2.600 2.600L12 16.200l-6.400 6.400L3 20z'/>`,
	zoom: `<path d='M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2.600a7.400 7.400 0 1 1 0 14.800 7.400 7.400 0 0 1 0-14.800zM10.800 7.500h2.400v3.300h3.300v2.400h-3.300v3.300h-2.400v-3.300H7.500v-2.400h3.300z'/>`,
	fire: `<path d='M10.800 1h2.400v6h-2.400zM10.800 17h2.400v6h-2.400zM1 10.800h6v2.400H1zM17 10.800h6v2.400h-6zM12 8.600a3.400 3.400 0 1 0 0 6.800 3.400 3.400 0 0 0 0-6.800z'/>`,
	slide: `<path d='M6.500 4a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5zM3 11l5-.8 5.500 4.800H21v2.800h-8.500L8 14l-3 3 5 2.200v2.500L1.500 18z'/>`,
	reload: `<path d='M12 3.500V0l6 5-6 5V6.500a5.800 5.800 0 1 0 5.800 5.800h3A8.800 8.800 0 1 1 12 3.500z'/>`,
	swap: `<path d='M7 3v4h13v3H7v4L1 8.500zM17 10.500v4H4v3h13v4l6-5.500z'/>`,
	nade0: `<path d='M9.500 1.500h5V5h-5z'/><path d='M15 2.200l5.800 3.300-.6 6.500-1.800-.2.400-5.200-4.200-2.300z'/><path d='M12 6.300c5 0 7.800 3.500 7.800 8.200S16.800 23 12 23s-7.800-3.800-7.800-8.500S7 6.300 12 6.300z'/>`,
	nade1: `<path d='M7 19.500a5 5 0 0 1-1-9.900A6.500 6.500 0 0 1 18.500 8.500a5.500 5.500 0 0 1-.5 11z'/>`,
	nade2: `<path d='M12 0l2.200 7.300L21 3.500l-3.800 6.300L24 12l-6.800 2.200 3.800 6.300-6.800-3.800L12 24l-2.200-7.300L3 20.500l3.800-6.300L0 12l6.800-2.200L3 3.500l6.800 3.800z'/>`,
	nade3: `<path d='M13 1c.5 4.500 6.500 6.500 6.500 13.300A7.500 7.500 0 0 1 12 22.500a7.500 7.500 0 0 1-7.500-8c0-3.300 2-5 2.500-8 2 .8 3 2.200 3.300 4C12.300 8 13.500 5 13 1z'/>`,
	view: `<path d='M12 4.500c5 0 8.800 3.600 11 7.500-2.200 3.900-6 7.500-11 7.500S3.200 15.900 1 12c2.200-3.900 6-7.500 11-7.500zm0 3a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9z'/>`,
	head: `<path d='M12 1a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm0 3a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'/>`,
	base: `<path d='M12 2l11 9-1.800 2.200L20 12.200V22h-6v-6h-4v6H4v-9.800l-1.200 1L1 11z'/>`,
	inf: `<path d='M7 7.500c-2.500 0-4.500 2-4.500 4.500s2 4.500 4.500 4.500c2 0 3.500-1.200 5-3 1.500 1.800 3 3 5 3 2.500 0 4.500-2 4.500-4.500s-2-4.500-4.500-4.500c-2 0-3.500 1.200-5 3-1.500-1.800-3-3-5-3zm0 2.300c1.200 0 2.200.9 3.500 2.200-1.300 1.300-2.300 2.200-3.500 2.200a2.200 2.200 0 0 1 0-4.400zm10 0a2.200 2.200 0 0 1 0 4.400c-1.200 0-2.200-.9-3.500-2.200 1.300-1.300 2.300-2.200 3.500-2.200z'/>`,
	list: `<path d='M3 4h18v3H3zM3 10.500h18v3H3zM3 17h18v3H3z'/>`,
	armor: `<path d='M12 1l9.500 3.300v7.200c0 6-4 9.700-9.500 11.700-5.500-2-9.500-5.700-9.500-11.700V4.300z'/>`,
};
const to = new URL('../Assets/Resources/Baked/', import.meta.url);
const icons = { ...JSON.parse(readFileSync(new URL('icons.json', to))), ...MORE }, names = Object.keys(icons), cell = 96, across = 10;
const svg = names.map((id, n) => `<svg x="${n % across * cell + 4}" y="${Math.floor(n / across) * cell + 4}" width="88" height="88" viewBox="0 0 24 24" fill="#fff">${icons[id].replaceAll('class="b"', 'fill="#10130d"')}</svg>`).join('');
const w = across * cell, h = Math.ceil(names.length / across) * cell;
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: w, height: h } });
await page.setContent(`<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" style="display:block">${svg}</svg>`);
writeFileSync(new URL('icons.png', to), await page.screenshot({ omitBackground: true }));
writeFileSync(new URL('iconnames.json', to), JSON.stringify(names));
await browser.close();
console.log(`${names.length} icons, ${w}x${h}`);
