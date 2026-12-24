import type { APIRoute } from 'astro';
import { SITE_DESCRIPTION, SITE_TITLE } from '../../consts';
import { loadFallbackOg, renderOgImage } from '../../lib/og';

// 首页与无图页面的品牌分享图，替代 Astro 模板默认图。
export const GET: APIRoute = async () => {
	let body: Buffer;
	try {
		body = await renderOgImage({ title: SITE_TITLE, eyebrow: SITE_DESCRIPTION });
	} catch (error) {
		console.warn('Default OG image generation failed:', error);
		body = await loadFallbackOg();
	}
	return new Response(new Uint8Array(body), {
		headers: { 'Content-Type': 'image/png' },
	});
};
