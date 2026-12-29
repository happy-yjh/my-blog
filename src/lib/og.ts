// 构建时为每篇文章生成 1200×630 分享图（OG image）。
// 路线：satori（布局+文字转 SVG 路径）→ @resvg/resvg-js（栅格化 PNG）。
// 中文字体：@fontsource/noto-sans-sc 的 unicode-range 切片（WOFF），
// 只加载标题/元信息实际用到的切片，字体随 package-lock 在构建机安装，
// 不依赖本地字体，Cloudflare Pages 可复现。Noto Sans SC 为 SIL OFL 1.1。
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const fontPkgDir = path.dirname(
	require.resolve('@fontsource/noto-sans-sc/package.json'),
);

type UnicodeRanges = Record<string, string>;
let rangesPromise: Promise<Array<[string, Array<[number, number]>]>> | null =
	null;

function loadRanges() {
	rangesPromise ??= readFile(path.join(fontPkgDir, 'unicode.json'), 'utf8').then(
		(raw) => {
			const json = JSON.parse(raw) as UnicodeRanges;
			return Object.entries(json).map(([key, value]) => {
				const slice = key.replace(/^\[(.*)\]$/, '$1');
				const ranges = value.split(',').map((part) => {
					const [start, end] = part
						.trim()
						.replace(/^U\+/i, '')
						.split('-')
						.map((hex) => parseInt(hex, 16));
					return [start, end ?? start] as [number, number];
				});
				return [slice, ranges] as [string, Array<[number, number]>];
			});
		},
	);
	return rangesPromise;
}

const fontCache = new Map<string, Buffer>();

async function loadFonts(text: string, weight: 400 | 700) {
	const slices = await loadRanges();
	const needed = new Set<string>();
	for (const char of text) {
		const code = char.codePointAt(0)!;
		if (code < 0x20) continue;
		for (const [slice, ranges] of slices) {
			if (ranges.some(([start, end]) => code >= start && code <= end)) {
				needed.add(slice);
				break;
			}
		}
	}
	// 拉丁/数字/标点兜底切片始终带上。
	needed.add('latin');
	// satori 不在同名 family 的多个切片间逐字回退，故每切片注册独立 family 名，
	// 元素 fontFamily 列出全部切片名实现逐字回退。
	const fonts = await Promise.all(
		[...needed].map(async (slice) => {
			const file = `noto-sans-sc-${slice}-${weight}-normal.woff`;
			let data = fontCache.get(file);
			if (!data) {
				data = await readFile(path.join(fontPkgDir, 'files', file));
				fontCache.set(file, data);
			}
			return {
				name: `NotoSC-${slice}-${weight}`,
				data,
				weight,
				style: 'normal' as const,
			};
		}),
	);
	return { fonts, families: fonts.map((f) => f.name).join(', ') };
}

// 锦鲤徽章复用仓库已有的 public/favicon.svg（内嵌 WebP），构建时转 PNG，
// 不往仓库新增二进制素材。
let badgePngPromise: Promise<Buffer> | null = null;
function loadBadgePng() {
	badgePngPromise ??= (async () => {
		const svg = await readFile(
			path.join(process.cwd(), 'public/favicon.svg'),
			'utf8',
		);
		const match = svg.match(/base64,([A-Za-z0-9+/=]+)/);
		if (!match) throw new Error('favicon.svg 中未找到内嵌图片');
		return sharp(Buffer.from(match[1], 'base64'))
			.resize(256, 256)
			.png()
			.toBuffer();
	})();
	return badgePngPromise;
}

let badgePromise: Promise<string> | null = null;
function loadBadge() {
	badgePromise ??= loadBadgePng().then(
		(buf) => `data:image/png;base64,${buf.toString('base64')}`,
	);
	return badgePromise;
}

/** 生成失败时的品牌回退图：浅底 + 居中锦鲤徽章（无文字，不依赖字体）。 */
export async function loadFallbackOg(): Promise<Buffer> {
	const badge = await sharp(await loadBadgePng())
		.resize(420, 420)
		.png()
		.toBuffer();
	return sharp({
		create: {
			width: 1200,
			height: 630,
			channels: 3,
			background: '#f5f8fc',
		},
	})
		.composite([{ input: badge, gravity: 'centre' }])
		.png()
		.toBuffer();
}

// 像素贴纸：字符串位图 → SVG rect 拼图 → sharp 最近邻放大成 PNG data URI，
// 以 1:1 尺寸嵌入 satori，像素边缘保持锐利不糊。
// 配色只用站点色系：深灰描边、站点蓝、浅蓝、白。
const CAT_COLORS: Record<string, string> = {
	K: '#1a2b3c', // 描边
	W: '#ffffff', // 白
	N: '#1479d6', // 站点蓝（鼻头、项圈）
	L: '#cfe1f5', // 浅蓝（耳内）
	B: '#8ea6c0', // 悠悠球：蓝灰毛
	b: '#7890ab', // 悠悠球：暗部
	S: '#b7c3d0', // 汤圆：银灰底毛
	s: '#7c8b9c', // 汤圆：虎斑条纹
};

// 悠悠球：蓝灰英短，圆脸胖身，尾巴在左侧。
const YOUYOU_ROWS = [
	'.......KK..............KK...',
	'......KLLK............KLLK..',
	'.....KLLLKKKKKKKKKKKKKKLLLK.',
	'.....KLLBBBBBBBBBBBBBBBBLLK.',
	'.....KBBBBBBBBBBBBBBBBBBK.',
	'....KBBBBBBBBBBBBBBBBBBBBK',
	'....KBBBBBBBBBBBBBBBBBBBBK',
	'....KBBBBBWKKBBBBBBWKKBBBBBK',
	'....KBBBBBKKKBBBBBBKKKBBBBBK',
	'....KBBBBBKKKBBBBBBKKKBBBBBK',
	'....KBKKKBBBBBBNNBBBBBBKKKBK',
	'....KBBBBBBBBBKBBKBBBBBBBBBK',
	'....KBKKKBBBBBBKKBBBBBBKKKBK',
	'.....KKKKBBBBBBBBBBBBBBKKKK.',
	'.....KBBBNNNNNNNNNNNNNNBBBK.',
	'.KK.KBBBBBBBBBBWWBBBBBBBBBBK',
	'KLLKKBBBBBBBBBBBBBBBBBBBBbK',
	'KBBKKBBBBBBBBBBBBBBBBBBBBbK',
	'KBBKKBBBBBBBBBBBBBBBBBBBBbK',
	'KBBKKBBBBBBBBBBBBBBBBBBBBbK',
	'KBBKKBBBBBBBBBBBBBBBBBBBBbK',
	'KBBKKBBBBBKBBBBKKBBBBKBBBbK',
	'KBBKKBBBBBKBBBBKKBBBBKBBBbK',
	'KBBKKBBBBBKBBBBKKBBBBKBBBbK',
	'.KBBKbbbbbbbbbbbbbbbbbbbbK',
	'..KKKKKKKKKKKKKKKKKKKKKKKK',
	'..........KBBBBKKBBBBK......',
	'...........KKKK..KKKK.......',
];

// 汤圆：银虎斑白美短，白色脸胸 + 灰条纹，尾巴在右侧。
const TANGYUAN_ROWS = [
	'....KK..............KK.......',
	'..KLLK............KLLK......',
	'.KLLLKKKKKKKKKKKKKKKKLLLK.....',
	'.KLLSSSssSSssSSssSSSLLK.....',
	'.KSSSSSssSSssSSssSSSSSK.....',
	'KSSSSSSssSSWWSSssSSSSSSK....',
	'KSSSSSSSSSWWWWSSSSSSSSSK....',
	'KSssSSWKKWWWWWWWWKKSSssSK....',
	'KSSSSSKKKWWWWWWKKKSSSSSK....',
	'KSssSSKKKWWWWWWKKKssSSSK....',
	'KSKKKSSWWWWNNWWWWSSKKKSK....',
	'KSKKKSWWWWKWWKWWWWSKKKSK....',
	'KSKKKSSWWWWKKWWWWSSKKKSK....',
	'.KKKKWWWWWWWWWWWWWWKKKK.....',
	'.KSSSNNNNNNNNNNNNNNSSSK.....',
	'KSSSSSSSWWWWNNWWWWSSSSK.KK.',
	'KSsssSSWWWWWWWWWWSSsssSKKssK',
	'KSSSSSSWWWWWWWWWWSSSSSSKKssK',
	'KsssSSWWWWWWWWWWSSsssSKKSSK',
	'KSSSSSSWWWWWWWWWWSSSSSSKKssK',
	'KsssSSWWWWWWWWWWSSsssSKKSSK',
	'KSSSSSKWWWWKKWWWWKSSSSSKKssK',
	'KSsssSKWWWWKKWWWWKSsssSKKSSK',
	'KSSSSSKWWWWKKWWWWKSSSSSKKssK',
	'KSSSSSSWWWWWWWWWWWWSSSSSSKSSK.',
	'KKKKKKKKKKKKKKKKKKKKKKKK..',
	'......KWWWWKKWWWWK..........',
	'.......KKKK..KKKK...........',
];

function pixelStickerPng(
	rows: string[],
	colors: Record<string, string>,
	scale: number,
) {
	const width = Math.max(...rows.map((row) => row.length));
	const height = rows.length;
	const cell = (x: number, y: number) => rows[y]?.[x] ?? '.';
	const cells: string[][] = [];
	for (let y = -1; y <= height; y++) {
		const line: string[] = [];
		for (let x = -1; x <= width; x++) {
			const char = cell(x, y);
			if (char !== '.') {
				line.push(colors[char]);
				continue;
			}
			// 贴纸白边：紧邻图形的透明格补一圈白。
			let near = false;
			for (let dy = -1; dy <= 1 && !near; dy++) {
				for (let dx = -1; dx <= 1; dx++) {
					if (cell(x + dx, y + dy) !== '.') {
						near = true;
						break;
					}
				}
			}
			line.push(near ? '#ffffff' : '.');
		}
		cells.push(line);
	}
	const rects: string[] = [];
	cells.forEach((line, y) => {
		let x = 0;
		while (x < line.length) {
			let end = x + 1;
			while (end < line.length && line[end] === line[x]) end++;
			if (line[x] !== '.') {
				rects.push(
					`<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${line[x]}"/>`,
				);
			}
			x = end;
		}
	});
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width + 2}" height="${height + 2}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
	return sharp(Buffer.from(svg))
		.resize((width + 2) * scale, (height + 2) * scale, { kernel: 'nearest' })
		.png()
		.toBuffer();
}

let catsPromise: Promise<{ youyou: string; tangyuan: string }> | null = null;
function loadCats() {
	catsPromise ??= Promise.all([
		pixelStickerPng(YOUYOU_ROWS, CAT_COLORS, 5),
		pixelStickerPng(TANGYUAN_ROWS, CAT_COLORS, 5),
	]).then(([youyou, tangyuan]) => ({
		youyou: `data:image/png;base64,${youyou.toString('base64')}`,
		tangyuan: `data:image/png;base64,${tangyuan.toString('base64')}`,
	}));
	return catsPromise;
}

// 小像素图标：位图每个字符一个 div 方块，透明格留空。
const STAR_ROWS = [
	'....K....',
	'....K....',
	'...KWK...',
	'..KWWWK..',
	'KKKWWWKKK',
	'..KWWWK..',
	'...KWK...',
	'....K....',
	'....K....',
];

const HEART_ROWS = [
	'.KK...KK.',
	'KNNK.KNNK',
	'KNNNKNNNK',
	'KNNNNNNNK',
	'.KNNNNNK.',
	'..KNNNK..',
	'...KNK...',
	'....K....',
];

function pixelDivs(
	rows: string[],
	colors: Record<string, string>,
	size: number,
) {
	return h(
		'div',
		{ style: { display: 'flex', flexDirection: 'column' } },
		...rows.map((row) =>
			h(
				'div',
				{ style: { display: 'flex', flexDirection: 'row' } },
				...[...row].map((char) =>
					h('div', {
						style: {
							width: size,
							height: size,
							backgroundColor: char === '.' ? 'transparent' : colors[char],
						},
					}),
				),
			),
		),
	);
}

// 底部像素水面：白底上三档蓝色阶梯方块按列高起伏，横贯全宽压住画面底边。
function pixelWave() {
	const unit = 12;
	const heights = [1, 2, 3, 3, 2, 1, 1, 2, 3, 2];
	const colors = ['#1479d6', '#4f9ae2', '#9cc8f1'];
	const columns = 1200 / unit;
	return h(
		'div',
		{
			style: {
				position: 'absolute',
				left: 0,
				top: 594,
				width: 1200,
				height: unit * 3,
				display: 'flex',
				flexDirection: 'column',
				justifyContent: 'flex-end',
				backgroundColor: '#ffffff',
			},
		},
		...[3, 2, 1].map((level) => {
			const runs: Array<{ width: number; filled: boolean }> = [];
			for (let i = 0; i < columns; i++) {
				const filled = heights[i % heights.length] >= level;
				const last = runs[runs.length - 1];
				if (last && last.filled === filled) last.width += unit;
				else runs.push({ width: unit, filled });
			}
			return h(
				'div',
				{
					style: {
						display: 'flex',
						flexDirection: 'row',
						width: 1200,
						height: unit,
					},
				},
				...runs.map((run) =>
					h('div', {
						style: {
							width: run.width,
							height: unit,
							backgroundColor: run.filled ? colors[level - 1] : 'transparent',
						},
					}),
				),
			);
		}),
	);
}

// 右上角像素阶梯点阵：四行递减的 8px 方块，深浅渐次。
function pixelCluster() {
	const colors = ['#1479d6', '#3f91e1', '#69a8e7', '#93c1ee', '#b9d7f4', '#d6e7f8'];
	return h(
		'div',
		{
			style: {
				position: 'absolute',
				left: 1080,
				top: 72,
				display: 'flex',
				flexDirection: 'column',
				gap: 8,
			},
		},
		...[4, 3, 2, 1].map((count, row) =>
			h(
				'div',
				{ style: { display: 'flex', flexDirection: 'row', gap: 8 } },
				...Array.from({ length: count }, (_, col) =>
					h('div', {
						style: {
							width: 8,
							height: 8,
							backgroundColor: colors[row + col],
						},
					}),
				),
			),
		),
	);
}

const h = (type: string, props: Record<string, unknown>, ...children: unknown[]) => ({
	type,
	props: { ...props, children: children.length <= 1 ? children[0] : children },
});

function titleFontSize(title: string) {
	// 按等效全角字数估算：中文记 1，拉丁/数字记 0.55。
	// 分档按 570px 安全栏宽校准：每档上限都能排成末行不孤字的行数
	// （1 行 / 7+7 / 8+8 / 10+10 / 11+11+8），短标题放大一档，长标题收小防溢出。
	const width = [...title].reduce(
		(sum, char) => sum + (char.codePointAt(0)! > 0x2e7f ? 1 : 0.55),
		0,
	);
	if (width <= 8) return 70;
	if (width <= 14) return 72;
	if (width <= 16) return 64;
	if (width <= 30) return 48;
	return 40;
}

export interface OgOptions {
	title: string;
	/** 标题下方的小字，如日期或分类。 */
	eyebrow?: string;
}

export async function renderOgImage({ title, eyebrow }: OgOptions): Promise<Buffer> {
	const [badge, cats] = await Promise.all([loadBadge(), loadCats()]);
	const metaText = `yandl.space ${eyebrow ?? ''}`;
	const titleFont = await loadFonts(title, 700);
	const metaFont = await loadFonts(metaText, 400);
	const metaBoldFont = await loadFonts(metaText, 700);
	const fonts = [...titleFont.fonts, ...metaFont.fonts, ...metaBoldFont.fonts];

	const squares = ['#1479d6', '#2f86db', '#4a94e0', '#65a2e5', '#80b1ea', '#9bc0ef'];

	// 微信卡片按中心方图裁切（约 x 285–915）：标题、域名、日期收在 x=315 起、宽 570 的
	// 安全栏内并左对齐；像素猫、星星、爱心、点阵只是装饰，可落在安全栏外，被裁不丢信息。
	const tree = h(
		'div',
		{
			style: {
				width: 1200,
				height: 630,
				display: 'flex',
				position: 'relative',
				backgroundColor: '#f5f8fc',
				fontFamily: metaFont.families,
			},
		},
		// 信息组：品牌行 → 像素方块行 → 标题 → 日期，同一左轴线，组内距小于上下留白，
		// 整体在像素水面之上居中略偏上。
		h(
			'div',
			{
				style: {
					display: 'flex',
					flexDirection: 'column',
					justifyContent: 'center',
					width: 1200,
					height: 594,
					padding: '0 315px 24px',
				},
			},
			// 品牌行：放大的像素锦鲤徽章 + 域名，全图只出现这一次。
			h(
				'div',
				{ style: { display: 'flex', alignItems: 'center', gap: 18 } },
				h('img', {
					src: badge,
					width: 88,
					height: 88,
					style: { width: 88, height: 88, borderRadius: 44 },
				}),
				h(
					'div',
					{
						style: {
							fontSize: 28,
							fontWeight: 700,
							fontFamily: metaBoldFont.families,
							lineHeight: 1.3,
							color: '#1a2b3c',
						},
					},
					'yandl.space',
				),
			),
			// 像素方块行：站点蓝由深到浅的一排方块，与标题左对齐成组。
			h(
				'div',
				{ style: { display: 'flex', gap: 6, marginTop: 26 } },
				...squares.map((color) =>
					h('div', {
						style: { width: 12, height: 12, backgroundColor: color },
					}),
				),
			),
			// 标题：唯一主角。
			h(
				'div',
				{
					style: {
						width: 570,
						marginTop: 18,
						fontSize: titleFontSize(title),
						fontWeight: 700,
						fontFamily: titleFont.families,
						lineHeight: 1.3,
						color: '#1a2b3c',
					},
				},
				title,
			),
			...(eyebrow
				? [
						h(
							'div',
							{
								style: {
									display: 'flex',
									alignItems: 'center',
									gap: 10,
									marginTop: 18,
								},
							},
							h('div', {
								style: { width: 8, height: 8, backgroundColor: '#1479d6' },
							}),
							h(
								'div',
								{
									style: {
										fontSize: 22,
										lineHeight: 1.4,
										color: '#5f7488',
									},
								},
								eyebrow,
							),
						),
					]
				: []),
		),
		// 底部像素水面压底，平衡重心。
		pixelWave(),
		// 两只像素猫贴纸：坐在水面上，并排，不与标题争视线。
		h('img', {
			src: cats.youyou,
			width: 150,
			height: 150,
			style: {
				position: 'absolute',
				left: 888,
				top: 444,
				width: 150,
				height: 150,
			},
		}),
		h('img', {
			src: cats.tangyuan,
			width: 150,
			height: 150,
			style: {
				position: 'absolute',
				left: 1038,
				top: 444,
				width: 150,
				height: 150,
			},
		}),
		// 猫头顶的一颗像素星、一颗像素爱心。
		h(
			'div',
			{
				style: {
					position: 'absolute',
					left: 930,
					top: 398,
					display: 'flex',
				},
			},
			pixelDivs(STAR_ROWS, CAT_COLORS, 4),
		),
		h(
			'div',
			{
				style: {
					position: 'absolute',
					left: 1020,
					top: 402,
					display: 'flex',
				},
			},
			pixelDivs(HEART_ROWS, CAT_COLORS, 4),
		),
		pixelCluster(),
	);

	const svg = await satori(tree as never, { width: 1200, height: 630, fonts });
	const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } })
		.render()
		.asPng();
	return Buffer.from(png);
}
