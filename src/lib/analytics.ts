// 构建时从 Cloudflare Web Analytics 取访问统计，写进关于我页。
// 令牌只存在于 Cloudflare Pages 的变量和密钥里（CF_ANALYTICS_TOKEN，
// Account Analytics 只读），绝不进仓库。变量缺失或接口失败时返回
// null，页面整块隐藏，构建不受影响（与 GitHub 活动图同一做法）。

export interface SiteAnalytics {
  /** 近 30 天访问（visits） */
  visits30d: number;
  /** 近 30 天浏览（pageviews） */
  pageviews30d: number;
  /** 累计浏览（自统计启用日 2026-12-26 起） */
  pageviewsTotal: number;
}

const HOST = 'yandl.space';
const STATS_START = '2026-12-26';

const buildQuery = (recentStart: string, today: string): string => `
{
  viewer {
    accounts(filter: { accountTag: $account }) {
      recent: rumPageloadEventsAdaptiveGroups(
        limit: 1
        filter: { requestHost: "${HOST}", date_geq: "${recentStart}", date_leq: "${today}", bot: 0 }
      ) {
        count
        sum { visits }
      }
      total: rumPageloadEventsAdaptiveGroups(
        limit: 1
        filter: { requestHost: "${HOST}", date_geq: "${STATS_START}", date_leq: "${today}", bot: 0 }
      ) {
        count
      }
    }
  }
}`;

/** Asia/Shanghai 时区的今天，格式 YYYY-MM-DD */
const shanghaiToday = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date());

const shiftDate = (dateKey: string, days: number): string => {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const toCount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.round(value)
    : null;

export async function getSiteAnalytics(): Promise<SiteAnalytics | null> {
  const accountId = process.env.CF_ACCOUNT_ID;
  const token = process.env.CF_ANALYTICS_TOKEN;
  if (!accountId || !token) {
    console.warn('[analytics] CF_ACCOUNT_ID / CF_ANALYTICS_TOKEN 未设置，统计块隐藏');
    return null;
  }

  try {
    const today = shanghaiToday();
    const response = await fetch('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: `query ($account: String!) ${buildQuery(shiftDate(today, -29), today)}`,
        variables: { account: accountId },
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.warn(`[analytics] GraphQL 请求失败 HTTP ${response.status}，统计块隐藏`);
      return null;
    }

    const payload = (await response.json()) as {
      data?: {
        viewer?: {
          accounts?: Array<{
            recent?: Array<{ count?: unknown; sum?: { visits?: unknown } }>;
            total?: Array<{ count?: unknown }>;
          }>;
        };
      };
      errors?: unknown;
    };

    if (payload.errors) {
      console.warn('[analytics] GraphQL 返回错误，统计块隐藏:', JSON.stringify(payload.errors).slice(0, 300));
      return null;
    }

    const account = payload.data?.viewer?.accounts?.[0];
    const recent = account?.recent?.[0];
    const total = account?.total?.[0];

    // 没有任何访问记录时接口返回空数组，按 0 呈现而不是隐藏
    const visits30d = recent ? toCount(recent.sum?.visits) : 0;
    const pageviews30d = recent ? toCount(recent.count) : 0;
    const pageviewsTotal = total ? toCount(total.count) : 0;

    if (visits30d === null || pageviews30d === null || pageviewsTotal === null) {
      return null;
    }

    return { visits30d, pageviews30d, pageviewsTotal };
  } catch {
    return null;
  }
}
