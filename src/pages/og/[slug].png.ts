import type { APIRoute, GetStaticPaths } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import { loadFallbackOg, renderOgImage } from '../../lib/og';

export const getStaticPaths: GetStaticPaths = async () => {
	const posts = await getCollection('blog');
	return posts.map((post) => ({
		params: { slug: post.id },
		props: { post },
	}));
};

export const GET: APIRoute = async ({ props }) => {
	const post = props.post as CollectionEntry<'blog'>;
	const date = post.data.pubDate.toISOString().slice(0, 10);
	let body: Buffer;
	try {
		body = await renderOgImage({ title: post.data.title, eyebrow: date });
	} catch (error) {
		// 生成失败不拖垮构建：回退品牌默认图。
		console.warn(`OG image generation failed for ${post.id}:`, error);
		body = await loadFallbackOg();
	}
	return new Response(new Uint8Array(body), {
		headers: { 'Content-Type': 'image/png' },
	});
};
