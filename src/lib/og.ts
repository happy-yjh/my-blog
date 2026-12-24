// 构建时为每篇文章生成 1200×630 分享图（OG image）。
// 路线：satori（布局+文字转 SVG 路径）→ @resvg/resvg-js（栅格化 PNG）。
// 中文字体：@fontsource/noto-sans-sc 的 unicode-range 切片（WOFF），
// 只加载标题/站名实际用到的切片，字体随 package-lock 在构建机安装，
// 不依赖本地字体，Cloudflare Pages 可复现。Noto Sans SC 为 SIL OFL 1.1。
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { SITE_TITLE } from '../consts';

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
			background: '#eef5fc',
		},
	})
		.composite([{ input: badge, gravity: 'centre' }])
		.png()
		.toBuffer();
}

const h = (type: string, props: Record<string, unknown>, ...children: unknown[]) => ({
	type,
	props: { ...props, children: children.length <= 1 ? children[0] : children },
});

function titleFontSize(title: string) {
	// 按等效全角字数估算：中文记 1，拉丁/数字记 0.55。
	const width = [...title].reduce(
		(sum, char) => sum + (char.codePointAt(0)! > 0x2e7f ? 1 : 0.55),
		0,
	);
	if (width <= 11) return 76;
	if (width <= 16) return 68;
	if (width <= 24) return 60;
	return 52;
}

export interface OgOptions {
	title: string;
	/** 标题上方的小标签，如日期或分类。 */
	eyebrow?: string;
}

export async function renderOgImage({ title, eyebrow }: OgOptions): Promise<Buffer> {
	const badge = await loadBadge();
	const metaText = `${SITE_TITLE} yandl.space System online Koi.sys ${eyebrow ?? ''}`;
	const titleFont = await loadFonts(title, 700);
	const metaFont = await loadFonts(metaText, 400);
	const metaBoldFont = await loadFonts(metaText, 700);
	const fonts = [...titleFont.fonts, ...metaFont.fonts, ...metaBoldFont.fonts];

	// 微信卡片按中心方图裁切（约 x 285–915）：标题主体收在居中 680px 安全区内，
	// 大字号、左对齐；边框与角落装饰被裁掉也不影响信息。
	const pixelRow = h(
		'div',
		{ style: { display: 'flex', gap: 8 } },
		...[0, 1, 2, 3, 4].map((i) =>
			h('div', {
				style: {
					width: 14,
					height: 14,
					backgroundColor: i % 2 ? '#7cc4f5' : '#1479d6',
				},
			}),
		),
	);

	const tree = h(
		'div',
		{
			style: {
				width: 1200,
				height: 630,
				display: 'flex',
				flexDirection: 'column',
				backgroundColor: '#f5f8fc',
				backgroundImage:
					'linear-gradient(135deg, #ffffff 0%, #eef5fc 55%, #e1f0fd 100%)',
				fontFamily: metaFont.families,
				color: '#0b1f33',
				position: 'relative',
			},
		},
		// 弱边框内框
		h('div', {
			style: {
				position: 'absolute',
				top: 34,
				left: 34,
				right: 34,
				bottom: 34,
				border: '2px solid #cfddec',
				borderRadius: 24,
				display: 'flex',
			},
		}),
		// 顶部：徽章 + 站名 / System online
		h(
			'div',
			{
				style: {
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'space-between',
					padding: '64px 84px 0 315px',
				},
			},
			h(
				'div',
				{ style: { display: 'flex', alignItems: 'center', gap: 20 } },
				h('img', { src: badge, width: 76, height: 76, style: { borderRadius: 38 } }),
				h(
					'div',
					{ style: { display: 'flex', flexDirection: 'column', gap: 4 } },
					h(
						'div',
						{ style: { fontSize: 27, fontWeight: 700, color: '#0b1f33', fontFamily: metaBoldFont.families } },
						SITE_TITLE,
					),
					h(
						'div',
						{ style: { fontSize: 21, color: '#5f7488', letterSpacing: 1 } },
						'yandl.space',
					),
				),
			),
			h(
				'div',
				{
					style: {
						display: 'flex',
						alignItems: 'center',
						gap: 10,
						border: '2px solid #cfddec',
						borderRadius: 999,
						padding: '8px 18px',
						fontSize: 19,
						color: '#0d68c4',
						backgroundColor: '#ffffff',
					},
				},
				h('div', {
					style: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#1479d6' },
				}),
				'System online',
			),
		),
		// 中部：像素点 + 标题（居中安全区）
		h(
			'div',
			{
				style: {
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'center',
					justifyContent: 'center',
					flexGrow: 1,
					padding: '0 315px',
				},
			},
			h(
				'div',
				{
					style: {
						display: 'flex',
						flexDirection: 'column',
						gap: 26,
						width: 570,
					},
				},
				pixelRow,
				h(
					'div',
					{
						style: {
							fontSize: titleFontSize(title),
							fontWeight: 700,
							fontFamily: titleFont.families,
							lineHeight: 1.28,
							color: '#0b1f33',
						},
					},
					title,
				),
				eyebrow
					? h(
							'div',
							{ style: { fontSize: 24, color: '#5f7488', letterSpacing: 1 } },
							eyebrow,
						)
					: h('div', { style: { display: 'flex' } }),
			),
		),
		// 底部：域名 + Koi.sys
		h(
			'div',
			{
				style: {
					display: 'flex',
					alignItems: 'center',
					justifyContent: 'space-between',
					padding: '0 84px 60px 315px',
					fontSize: 21,
					color: '#5f7488',
				},
			},
			h('div', { style: { display: 'flex', letterSpacing: 1 } }, 'yandl.space'),
			h('div', { style: { display: 'flex', letterSpacing: 1 } }, 'Koi.sys'),
		),
	);

	const svg = await satori(tree as never, { width: 1200, height: 630, fonts });
	const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } })
		.render()
		.asPng();
	return Buffer.from(png);
}
