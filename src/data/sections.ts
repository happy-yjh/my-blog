export interface SectionItem {
  no: '01' | '02' | '03' | '04';
  title: string;
  description: string;
  href: string;
}

export const sections: readonly SectionItem[] = [
  { no: '01', title: '技术博客', description: '阅读学习笔记、踩坑心得与技术总结。', href: '/blog' },
  { no: '02', title: '网站推荐', description: '精选的开发文档、实用工具与设计资源。', href: '/links' },
  { no: '03', title: '在线小工具', description: '自己编写的高效轻量网页小工具。', href: '/tools' },
  { no: '04', title: '关于我', description: '个人介绍，以及豆瓣书影音动态。', href: '/about' },
];
