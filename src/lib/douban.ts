import cache from '../data/douban-cache.json';
import { DOUBAN_USER_ID } from '../data/profile';
export type DoubanItem = { title:string; status:string; link:string; date:string; stars:number; rating:string; comment:string; poster?:string; posterUrl?:string };
const RATING: Record<string,{stars:number;label:string}> = { '力荐':{stars:5,label:'力荐'},'推荐':{stars:4,label:'推荐'},'还行':{stars:3,label:'还行'},'较差':{stars:2,label:'较差'},'很差':{stars:1,label:'很差'} };
async function fetchWithTimeout(url:string, ms=6000, headers:Record<string,string>={}) {
  const ctrl = new AbortController();
  const timer = setTimeout(()=>ctrl.abort(), ms);
  try { return await fetch(url,{headers,signal:ctrl.signal}); } finally { clearTimeout(timer); }
}
const clean = (s='') => s.replace(/<!\[CDATA\[|\]\]>/g,'').trim();
export async function getDoubanItems(): Promise<{items:DoubanItem[]; fromCache:boolean}> {
  if ((cache as DoubanItem[]).length > 50) return {items: cache as DoubanItem[], fromCache:true};
  try {
    const res = await fetchWithTimeout(`https://www.douban.com/feed/people/${DOUBAN_USER_ID}/interests`, 6000, {'User-Agent':'Mozilla/5.0'});
    if (!res.ok) throw new Error(`Douban RSS ${res.status}`);
    const xml = await res.text();
    const blocks = xml.split('<item>').slice(1);
    const items: DoubanItem[] = [];
    for (const block of blocks.slice(0,50)) {
      const rawTitle = clean(block.match(/<title>([\s\S]*?)<\/title>/)?.[1]);
      const statusMatch = rawTitle.match(/^(看过|想看|在看|读过|想读|在读|听过|想听|在听)/);
      const status = statusMatch?.[1] ?? '看过';
      const title = statusMatch ? rawTitle.slice(status.length).trim() : rawTitle;
      const link = clean(block.match(/<link>([\s\S]*?)<\/link>/)?.[1]);
      const rawDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '';
      const date = rawDate ? new Date(rawDate).toLocaleDateString('zh-CN') : '';
      const desc = block.match(/<description>([\s\S]*?)<\/description>/)?.[1] ?? '';
      const ratingKey = desc.match(/推荐:\s*([^\s<\]]+)/)?.[1] ?? '';
      const rating = RATING[ratingKey] ?? {stars:0,label:''};
      const comment = clean(desc).replace(/<[^>]+>/g,' ').replace(/推荐:\s*[^\s]+/g,'').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
      let poster = '';
      const img = desc.match(/src=["'](https?:\/\/[^"']+)["']/i)?.[1]?.replace(/^http:\/\//i,'https://');
      if (img) {
        try {
          const imgRes = await fetchWithTimeout(img, 4000, {'Referer':'https://movie.douban.com/','User-Agent':'Mozilla/5.0'});
          if (imgRes.ok) {
            const buf = Buffer.from(await imgRes.arrayBuffer());
            if (buf.length < 300_000) poster = `data:${imgRes.headers.get('content-type')||'image/jpeg'};base64,${buf.toString('base64')}`;
          }
        } catch {}
      }
      if (title && link) items.push({title,status,link,date,stars:rating.stars,rating:rating.label,comment,poster});
    }
    if (!items.length) throw new Error('Douban RSS empty');
    return {items, fromCache:false};
  } catch (e) {
    console.warn('[douban] live fetch failed, using cache:', e instanceof Error ? e.message : e);
    return {items: cache as DoubanItem[], fromCache:true};
  }
}
