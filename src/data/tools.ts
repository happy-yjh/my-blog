export type ToolId =
  | 'text'
  | 'json'
  | 'time'
  | 'color'
  | 'base64'
  | 'url'
  | 'password'
  | 'qr';

export interface ToolItem {
  readonly id: ToolId;
  readonly name: string;
  readonly desc: string;
}

export type ToolIconMap = Record<ToolId, string>;

export const toolIcons = {
  text: `<path d="M5 6V4h14v2M12 4v16M9 20h6"/>`,
  json: `<path d="M8 3H7a2 2 0 0 0-2 2v4a2 2 0 0 1-2 2 2 2 0 0 1 2 2v4a2 2 0 0 0 2 2h1M16 3h1a2 2 0 0 1 2 2v4a2 2 0 0 0 2 2 2 2 0 0 0-2 2v4a2 2 0 0 1-2 2h-1"/>`,
  time: `<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>`,
  color: `<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1.3" fill="currentColor"/><circle cx="12" cy="7.5" r="1.3" fill="currentColor"/><circle cx="15.5" cy="10" r="1.3" fill="currentColor"/><path d="M12 21a2.5 2.5 0 0 1 0-5h2a4 4 0 0 0 4-4"/>`,
  base64: `<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v3"/>`,
  url: `<path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>`,
  password: `<circle cx="8" cy="15" r="5"/><path d="M11.5 11.5 20 3M16 7l3 3M13.5 9.5l2 2"/>`,
  qr: `<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM21 14v.01M14 21v.01M18 18h3v3h-3z"/>`,
} as const satisfies ToolIconMap;

export const tools = [
  { id: 'text', name: '文本统计', desc: '字符、字数、行数统计' },
  { id: 'json', name: 'JSON 格式化', desc: '格式化、压缩、校验' },
  { id: 'time', name: '时间戳转换', desc: 'Unix 时间戳与日期互转' },
  { id: 'color', name: '颜色转换', desc: 'HEX / RGB / HSL 互转' },
  { id: 'base64', name: 'Base64 编解码', desc: '文本 Base64 转换' },
  { id: 'url', name: 'URL 编解码', desc: 'URL 编码与解码' },
  { id: 'password', name: '密码生成器', desc: '随机强密码' },
  { id: 'qr', name: '二维码生成', desc: '文本/链接转二维码' },
] as const satisfies readonly ToolItem[];
