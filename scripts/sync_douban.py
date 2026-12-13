#!/usr/bin/env python3
"""同步豆瓣已看/想看全量数据与海报到本地。用法: python3 scripts/sync_douban.py（依赖 Pillow）"""
import base64, html as html_lib, io, json, os, re, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

DOUBAN_ID = os.environ.get("DOUBAN_ID", "204088971")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "src/data/douban-cache.json")
POSTERS = os.path.join(ROOT, "public/posters")
HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36"}
RATING = {5: "力荐", 4: "推荐", 3: "还行", 2: "较差", 1: "很差"}

def fetch(url, referer=None, binary=False):
    headers = dict(HEADERS)
    if referer:
        headers["Referer"] = referer
    last = None
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers=headers)
            raw = urllib.request.urlopen(req, timeout=25).read()
            return raw if binary else raw.decode("utf-8", "ignore")
        except Exception as e:
            last = e
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"fetch failed {url}: {last}")

def scrape(kind, status):
    items, start = [], 0
    while True:
        url = f"https://movie.douban.com/people/{DOUBAN_ID}/{kind}?start={start}&sort=time&rating=all&filter=all&mode=grid"
        html = fetch(url)
        blocks = re.findall(r'class="item.*?(?=class="item|\Z)', html, re.S)
        if not blocks:
            break
        for b in blocks:
            sid = re.findall(r"subject/(\d+)", b)
            img = re.findall(r'<img alt="([^"]*)" src="([^"]+)"', b)
            date = re.findall(r'class="date">(\d{4}-\d{2}-\d{2})', b)
            stars = re.findall(r"rating(\d)-t", b)
            if not sid or not img:
                continue
            s = int(stars[0]) if stars else 0
            items.append({
                "title": html_lib.unescape(img[0][0]), "status": status,
                "link": f"https://movie.douban.com/subject/{sid[0]}/",
                "date": date[0] if date else "",
                "stars": s, "rating": RATING.get(s, ""), "comment": "",
                "poster": f"/posters/{sid[0]}.svg", "_posterUrl": img[0][1],
            })
        if len(blocks) < 15:
            break
        start += 15
        time.sleep(1.2)
    return items

def download_poster(item):
    sid = re.search(r"subject/(\d+)", item["link"]).group(1)
    path = os.path.join(POSTERS, f"{sid}.svg")
    if os.path.exists(path) and os.path.getsize(path) > 8000:
        return True
    url = item["_posterUrl"].replace("s_ratio_poster", "m_ratio_poster")
    try:
        raw = fetch(url, referer="https://movie.douban.com/", binary=True)
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        im.thumbnail((320, 480))
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=82)
        b64 = base64.b64encode(buf.getvalue()).decode()
        os.makedirs(POSTERS, exist_ok=True)
        with open(path, "w") as f:
            f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {im.width} {im.height}"><image width="{im.width}" height="{im.height}" href="data:image/webp;base64,{b64}"/></svg>')
        return True
    except Exception as e:
        print(f"poster failed {item['title']}: {e}", file=sys.stderr)
        return False

def main():
    old = json.load(open(CACHE)) if os.path.exists(CACHE) else []
    items = scrape("collect", "看过") + scrape("wish", "想看")
    if len(items) < 50:
        print(f"scraped only {len(items)} items, aborting to protect existing data", file=sys.stderr)
        sys.exit(1)
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(download_poster, items))
    for i in items:
        i.pop("_posterUrl", None)
    old_keys = {(i["link"], i["status"]) for i in old}
    new_keys = {(i["link"], i["status"]) for i in items}
    print(f"total {len(items)} (看过 {sum(i['status']=='看过' for i in items)} / 想看 {sum(i['status']=='想看' for i in items)}), added {len(new_keys-old_keys)}, removed {len(old_keys-new_keys)}")
    with open(CACHE, "w") as f:
        json.dump(items, f, ensure_ascii=False)

if __name__ == "__main__":
    main()
