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
