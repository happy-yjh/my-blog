import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const blog = defineCollection({
	// Load Markdown and MDX files in the `src/content/blog/` directory.
	loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
	// Type-check frontmatter using a schema.
	schema: ({ image }) =>
		z.object({
			title: z.string(),
			description: z.string(),
			// Transform string to Date object.
			pubDate: z.coerce.date(),
			updatedDate: z.coerce.date().optional(),
			heroImage: z.optional(image()),
			// 文章（技术长文）/ 笔记（生活随记），借鉴 innei.in 的内容二分。
			type: z.enum(['article', 'note']).default('article'),
			// Trim empty values and remove exact duplicates.
			tags: z
				.array(z.string().trim().min(1))
				.default([])
				.transform((tags) => [...new Set(tags)]),
		}),
});

export const collections = { blog };