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

const h = (type: string, props: Record<string, unknown>, ...children: unknown[]) => ({
	type,
	props: { ...props, children: children.length <= 1 ? children[0] : children },
});

function titleFontSize(title: string) {
	// 按等效全角字数估算：中文记 1，拉丁/数字记 0.55。
	// 分档按 570px 安全栏宽校准：短标题大而稳，长标题收小，避免溢出与末行孤字。
	const width = [...title].reduce(
		(sum, char) => sum + (char.codePointAt(0)! > 0x2e7f ? 1 : 0.55),
		0,
	);
	if (width <= 12) return 72;
	if (width <= 16) return 64;
	if (width <= 18) return 56;
	if (width <= 30) return 48;
	return 40;
}

export interface OgOptions {
	title: string;
	/** 标题下方的小字，如日期或分类。 */
	eyebrow?: string;
}

export async function renderOgImage({ title, eyebrow }: OgOptions): Promise<Buffer> {
	const badge = await loadBadge();
	const metaText = `yandl.space ${eyebrow ?? ''}`;
	const titleFont = await loadFonts(title, 700);
	const metaFont = await loadFonts(metaText, 400);
	const metaBoldFont = await loadFonts(metaText, 700);
	const fonts = [...titleFont.fonts, ...metaFont.fonts, ...metaBoldFont.fonts];

	// 微信卡片按中心方图裁切（约 x 285–915）：全部信息收在 x=315 起、宽 570 的
	// 安全栏内并左对齐，栏外纯留白，被裁不丢信息。
	const tree = h(
		'div',
		{
			style: {
				width: 1200,
				height: 630,
				display: 'flex',
				flexDirection: 'column',
				alignItems: 'flex-start',
				padding: '72px 315px',
				backgroundColor: '#f5f8fc',
				fontFamily: metaFont.families,
			},
		},
		// 顶部品牌行：锦鲤徽章 + 域名，全图只出现这一次。
		h(
			'div',
			{
				style: {
					display: 'flex',
					alignItems: 'center',
					flexShrink: 0,
					gap: 16,
				},
			},
			h('img', {
				src: badge,
				width: 56,
				height: 56,
				style: { borderRadius: 28 },
			}),
			h(
				'div',
				{
					style: {
						fontSize: 24,
						fontWeight: 700,
						fontFamily: metaBoldFont.families,
						lineHeight: 1.3,
						color: '#1a2b3c',
					},
				},
				'yandl.space',
			),
		),
		// 主体：蓝色短线 + 标题 + 日期，在品牌行与底边之间居中。
		h(
			'div',
			{
				style: {
					display: 'flex',
					flexDirection: 'column',
					alignItems: 'flex-start',
					justifyContent: 'center',
					flexGrow: 1,
					flexShrink: 0,
					width: 570,
					gap: 24,
				},
			},
			h('div', { style: { width: 48, height: 6, backgroundColor: '#1479d6' } }),
			h(
				'div',
				{
					style: {
						width: 570,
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
									fontSize: 22,
									lineHeight: 1.4,
									color: '#5f7488',
								},
							},
							eyebrow,
						),
					]
				: []),
		),
	);

	const svg = await satori(tree as never, { width: 1200, height: 630, fonts });
	const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1200 } })
		.render()
		.asPng();
	return Buffer.from(png);
}
