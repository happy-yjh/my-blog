import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { formatDate, getPostUrl, sortPosts } from '../utils/posts';
import { stripMarkdown } from '../utils/search';

// 搜索索引只在构建时生成，浏览器端只负责加载和查询。
export const prerender = true;

export const GET: APIRoute = async () => {
	const posts = sortPosts(await getCollection('blog'));

	const documents = posts.map((post) => ({
		title: post.data.title,
		description: post.data.description,
		url: getPostUrl(post.id),
		date: formatDate(post.data.pubDate),
		updatedDate: post.data.updatedDate
			? formatDate(post.data.updatedDate)
			: undefined,
		tags: post.data.tags,
		content: stripMarkdown(post.body ?? ''),
	}));

	return new Response(JSON.stringify(documents), {
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			'Cache-Control': 'public, max-age=0, must-revalidate',
			'X-Robots-Tag': 'noindex',
		},
	});
};