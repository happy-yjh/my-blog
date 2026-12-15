import type { CollectionEntry } from 'astro:content';

export type BlogPost = CollectionEntry<'blog'>;

export interface TagGroup {
	tag: string;
	posts: BlogPost[];
	count: number;
}

/**
 * 按发布时间倒序排列；同一天的文章按 ID 排序，保证构建结果稳定。
 */
export const sortPosts = (posts: BlogPost[]): BlogPost[] =>
	[...posts].sort(
		(a, b) =>
			b.data.pubDate.valueOf() - a.data.pubDate.valueOf() ||
			a.id.localeCompare(b.id),
	);

/**
 * 汇总标签及其文章。标签按文章数倒序，再按名称排序。
 */
export const getTagGroups = (posts: BlogPost[]): TagGroup[] => {
	const groups = new Map<string, BlogPost[]>();

	for (const post of posts) {
		for (const tag of post.data.tags) {
			const taggedPosts = groups.get(tag) ?? [];
			taggedPosts.push(post);
			groups.set(tag, taggedPosts);
		}
	}

	return [...groups.entries()]
		.map(([tag, taggedPosts]) => ({
			tag,
			posts: sortPosts(taggedPosts),
			count: taggedPosts.length,
		}))
		.sort(
			(a, b) =>
				b.count - a.count ||
				a.tag.localeCompare(b.tag, 'zh-CN', { sensitivity: 'base' }),
		);
};

export const getPostUrl = (id: string): string => {
	const encodedId = id
		.split('/')
		.filter(Boolean)
		.map((segment) => encodeURIComponent(segment))
		.join('/');

	return `/blog/${encodedId}/`;
};

export const getTagUrl = (tag: string): string =>
	`/tags/${encodeURIComponent(tag)}/`;

/**
 * 使用 UTC，避免仅包含日期的 frontmatter 在不同构建时区中偏移一天。
 */
export const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

export const formatMonthDay = (date: Date): string =>
	date.toISOString().slice(5, 10);

export const getYear = (date: Date): number => date.getUTCFullYear();