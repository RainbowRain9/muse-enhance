// Ported from homieyangg/muse-auto-approve (MIT License, Copyright (c) 2026 homieyangg)
// shared.js 的文案正则与卡片解析（设计稿 §5.1 的 labels.ts）。界面语言本项目是中文，
// 但按钮 / 拒绝 / 购买 / 会话来源的匹配必须保留四语正则——muse 界面语言随账号而变。

import { cleanText, normalizeHost, UPLOAD_POLICY } from '../../config/approval-rules';

const HOST_RE = /(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}/i;
// 來源：副聊天室寫「此任務來自…」，排程任務寫「這是針對排定的…任務」，排程名稱也當成聊天室，才能用信任清單涵蓋
// 日本語は「このタスクは…から」「予定されたタスク「…」」のような言い回しになる
const CHAT_RES = [
  /此任務來自([^。]*)。/, /此任务来自([^。]*)。/, /這是針對排定的([^。]*)任務。/, /这是预定任务([^。]*)。/,
  /this task (?:is |comes |came )?from ([^.]*)\./i, /this is for the scheduled task ([^.]*)\./i,
  /このタスクは([^。]*)から/, /このタスクは([^。]*)のため/, /これは([^。]*)という予定/,
  /(?:予定|スケジュール)されたタスク[「『“"]([^」』”"]+)[」』”"]/,
] as const;
const QUOTED_RE = /[「『“"]([^」』”"]+)[」』”"]/;
// English verbs need word boundaries, otherwise the "Browser" connector name in browser cards reads as "browse"
// 日本語のサイト審批は「example.com にアクセスしますか？」のように動詞が漢字かな混じりになる
const ACCESS_RE = /(存取|訪問|访问|開啟|打開|打开|前往|瀏覽|浏览|アクセス|閲覧|接続|開く|開きます|\b(?:access|visit|open|browse)\b)/i;
// muse scopes browser upload approvals to the destination site ("Always allow uploads to this site")
// 承認カードのボタン文字。日本語は「許可する」「許可しない」「常に許可」。
// 「常に許可」は主語が前に付く（例: このサイトへのアップロードを常に許可）ので末尾で照合する。
// 末尾を固定することで「常に許可しない」「常に許可済み」とは一致しない。
// 「すべてを常に許可」はコネクター全体を許可する広い操作なので、英語・中国語と同じく対象外にする
const ALWAYS_RE = /^(?:一律允許|永久允許|總是允許|始終允許|永遠允許|一律允许|永久允许|总是允许|始终允许|always allow|allow always)|^(?!.*すべて).*常に許可(?:する)?$/i;
const ONCE_RE = /^(?:(?:允許|允许|allow)(?: ?(?:一次|本次|此次|once|this time))?|許可(?:する)?|(?:1|一)回だけ許可(?:する)?|今回(?:だけ|のみ)?許可(?:する)?|一度だけ許可(?:する)?)$/i;
// 連接器動作卡的拒絕鈕是「不要＋動作」，例如寄信卡的「不要傳送」，簡體是「不发送」；日本語は「許可しない」「承認しない」「却下」「拒否」
// キャンセル / やめる は通常のダイアログにもあるため、拒否ボタンとして扱わない
const DENY_RE = /^(?:拒絕|拒绝|不允許|不允许|不要|不发|封鎖|阻擋|deny|reject|block|decline|don['’]t |do not |(?:この(?:サイト|タスク)を)?(?:許可|承認)しない|却下(?:する)?|拒否(?:する)?)/i;
// カード本文にサイト・権限・許可の話が出ているか。DOM 標記が無いときの誤クリック防止に使う
const CONTEXT_RE = /(網域|域名|網路|网络|網站|网站|連線|连接|存取|访问|外聯|外联|請求|请求|審批|审批|核准|批准|權限|权限|瀏覽器|浏览器|許可|承認|アクセス|サイト|ウェブ|ブラウザ|接続|権限|リクエスト|ドメイン|ネットワーク|読み取り|書き込み|approv|domain|network|website|egress|request|access|permission|browser|https?:\/\/)/i;
// 右側面板の分頁按鈕は「承認」「承認待ち」。「許可」は他のボタンにもあるため使わない
const APPROVALS_TAB_RE = /^(?:核可工具|批准|approvals|承認(?:待ち)?)$/i;
const PURCHASE_RE = /(結帳|下訂單|購買|结账|结帐|下单|购买|想买|購入|注文|決済|支払|チェックアウト|買う|check ?out|place (?:an )?order|purchase|\bbuy\b)/i;

export { APPROVALS_TAB_RE, ALWAYS_RE, ONCE_RE, DENY_RE, CONTEXT_RE };

export interface ApprovalCardInfo {
  host: string;
  chat: string;
  title: string;
  action: string;
  policy: string;
  site: string;
  /** bridge / 数据层写入：true / false 是数据答案，null 表示没有数据答案（无数据路径不设此字段）。 */
  purchase?: boolean | null;
  /** 数据层附加字段（AA2）：审批 ID、按钮数据里的策略等，labels 不解释。 */
  approvalId?: string;
  approvalPolicy?: string;
  approvalHost?: string;
  mixed?: boolean;
}

// 網站只從標題（第一個問號前）找，而且標題要是「存取某網站」；其他卡（發文、傳訊息）用標題當動作名稱。
// 批次卡的子項目沒有問號標題，由呼叫端傳 heading；policy 是 muse 的權限種類（例如 connector.gmail.users.messages.send），
// 同一個動作在單張卡和批次卡標題寫法不同，靠它認成同一個
// site is the upload destination read by bridge.js; only browser upload cards keep it
export function parseCard(text: string, heading = '', policy = '', site = ''): ApprovalCardInfo {
  const t = cleanText(text);
  const title = (heading ? cleanText(heading) : t.split(/[？?]/)[0]).slice(0, 120);
  const hostMatch = ACCESS_RE.test(title) ? title.match(HOST_RE) : null;
  let chat = '';
  for (const re of CHAT_RES) {
    const m = t.match(re);
    if (!m) continue;
    const quoted = m[1].match(QUOTED_RE);
    chat = cleanText(quoted ? quoted[1] : m[1]);
    break;
  }
  const host = hostMatch ? hostMatch[0].toLowerCase() : '';
  const uploadSite = !host && policy === UPLOAD_POLICY ? normalizeHost(site) : '';
  return { host, chat, title, action: host ? '' : title, policy: host ? '' : policy || '', site: uploadSite };
}

export function cardKey(card: { host?: string; policy?: string; action?: string; site?: string; chat?: string }): string {
  const subject = card.host || card.policy || card.action || '';
  return `${card.site ? `${subject}@${card.site}` : subject}|${card.chat || ''}`;
}

// 結帳、下單、購買的卡會花到錢，不管信任設定都不自動按，只接受使用者在待決清單按的「仅此一次」
// card.purchase comes from muse's approval data (data.ts) and holds in any language; the wording is only a fallback
export function isPurchase(card: ApprovalCardInfo): boolean {
  if (card.purchase) return true;
  return !card.host && PURCHASE_RE.test(card.title || card.action || '');
}
