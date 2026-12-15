/**
 * 将 Markdown/MDX 源码转换成适合搜索的纯文本。
 * 代码块内容会被保留，标记、组件标签和链接地址会被移除。
 */
export const stripMarkdown = (source: string): string =>
	source
		.replace(/^\uFEFF/, '')
		.replace(/^---\s*\n[\s\S]*?\n---\s*\n/, ' ')
		.replace(/^\s*(?:import|export)\s.+$/gm, ' ')
		.replace(/```[^\n]*\n([\s\S]*?)```/g, ' $1 ')
		.replace(/~~~[^\n]*\n([\s\S]*?)~~~/g, ' $1 ')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, ' $1 ')
		.replace(/\[([^\]]+)\]\[[^\]]*\]/g, ' $1 ')
		.replace(/<\/?[A-Za-z][^>]*>/g, ' ')
		.replace(/^\s{0,3}#{1,6}\s+/gm, ' ')
		.replace(/^\s*>\s?/gm, ' ')
		.replace(/^\s*(?:[-+*]|\d+\.)\s+/gm, ' ')
		.replace(/\\([\\`*_[\]{}()#+.!-])/g, '$1')
		.replace(/[*_~`|]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();