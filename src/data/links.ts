export interface LinkItem {
  name: string;
  desc: string;
  url: string;
}

export interface LinkCategory {
  title: string;
  links: readonly LinkItem[];
}

export const linkCategories: readonly LinkCategory[] = [
  {
    title: '🎮 游戏资讯',
    links: [
      { name: 'GameSpot', desc: '老牌游戏评测站，评分严谨', url: 'https://www.gamespot.com/' },
      { name: 'PC Gamer', desc: 'PC 游戏专长，硬件与 MOD 也强', url: 'https://www.pcgamer.com/' },
      { name: 'Kotaku', desc: '资讯快，游戏文化与趣闻多', url: 'https://kotaku.com/' },
      { name: 'VG247', desc: '资讯更新快，指南攻略多', url: 'https://www.vg247.com/' },
      { name: 'Gematsu', desc: '日系游戏资讯最全的英文站', url: 'https://www.gematsu.com/' },
    ],
  },
  {
    title: '🎬 影视书影',
    links: [
      { name: 'IMDb', desc: '全球最大影视数据库，Top 250', url: 'https://www.imdb.com/' },
      { name: '烂番茄', desc: '影评人新鲜度评分', url: 'https://www.rottentomatoes.com/' },
      { name: 'Letterboxd', desc: '影迷片单与短评社区', url: 'https://letterboxd.com/' },
      { name: 'TMDB', desc: '影视数据库，海报剧照齐全', url: 'https://www.themoviedb.org/' },
    ],
  },
  {
    title: '💻 开发/学习',
    links: [
      { name: 'GitHub', desc: '代码托管与开源社区', url: 'https://github.com/' },
      { name: 'Astro 文档', desc: '本站所用的静态网站框架', url: 'https://docs.astro.build/zh-cn/' },
      { name: 'Hacker News', desc: '英文科技资讯与讨论', url: 'https://news.ycombinator.com/' },
      { name: 'Kaggle', desc: '数据分析练手与竞赛', url: 'https://www.kaggle.com/' },
      { name: '掘金', desc: '中文开发者社区', url: 'https://juejin.cn/' },
      { name: 'V2EX', desc: '程序员社区', url: 'https://www.v2ex.com/' },
    ],
  },
];
