// The Quotation Agent's brain that needs no network: the client form's choices,
// the 43 quote template, the PRICE BOOK learned from past quotations, the drafter
// and the approval rules. Pure functions only (safe in the browser and the server).
//
// The PRICES are NOT in this file: they live in the private Supabase table
// quote_price_book (row id 'main'), learned from your past quotations. This file
// only holds the template (which lines exist) and the rules.

// ---------------------------------------------------------------- form choices
export const EVENT_TYPES = [
  { key: 'concert', en: 'Concert', zh: '演唱会' },
  { key: 'fan_meeting', en: 'Fan meeting', zh: '见面会' },
  { key: 'popup', en: 'Pop-up store', zh: '快闪店' },
] as const

export const VENUES = [
  { key: 'zepp_kl', en: 'Zepp KL' },
  { key: 'jiospace', en: 'Jiospace' },
  { key: 'mega_star_arena', en: 'Mega Star Arena' },
  { key: 'ideal_live', en: 'Ideal Live' },
  { key: 'voxlive', en: 'Voxlive' },
  { key: 'others', en: 'Others' },
] as const

export const SERVICES = [
  { key: 'permit', en: 'Government permit', zh: '政府准证' },
  { key: 'visa', en: 'Working visa application', zh: '工作签证申请' },
  { key: 'venue', en: 'Venue booking', zh: '场地预订' },
  { key: 'ticketing', en: 'Ticketing', zh: '票务' },
  { key: 'production', en: 'Production', zh: '制作' },
  { key: 'operation', en: 'Operation', zh: '统筹' },
  { key: 'promotion', en: 'Promotion / marketing', zh: '推广 / 营销' },
  { key: 'flight', en: 'Flight booking', zh: '机票预订' },
  { key: 'hotel', en: 'Hotel reservation', zh: '酒店预订' },
  { key: 'transport', en: 'Transportation', zh: '交通' },
  { key: 'escort', en: 'Artist airport escort', zh: '艺人机场护送' },
  { key: 'crew_meal', en: 'Crew meal', zh: '工作人员餐饮' },
] as const

export const CREW_SIZES = ['10-20', '30-40', '50+'] as const

export const BOOTHS = [
  { key: 'sponsor', en: 'Sponsor', zh: '赞助' },
  { key: 'merch', en: 'Merch', zh: '周边' },
  { key: 'ticketing', en: 'Ticketing', zh: '票务' },
  { key: 'redemption', en: 'Redemption', zh: '兑换' },
] as const

export type Answers = {
  company: string
  contact_person: string
  email: string
  phone: string
  artist: string
  event_type: string
  venue: string
  venue_other: string
  setup_date: string
  rehearsal_date: string
  show_date: string
  capacity: number
  seating: 'seated' | 'standing' | ''
  services: string[]
  crew_size: string
  booths: string[]
  deadline: string
  notes: string
}

export const venueLabel = (a: Pick<Answers, 'venue' | 'venue_other'>) =>
  a.venue === 'others' ? a.venue_other || 'Others' : VENUES.find(v => v.key === a.venue)?.en || a.venue

// ---------------------------------------------------------------- past quotes
export type PastQuote = { id: string; label: string; venue: string; capacity: number }

// ---------------------------------------------------------------- template
// obs = [past quote id, qty, line amount MYR] — straight from the PDFs.
export type Obs = [string, number, number]
/** The price book (from Supabase): past quotes + priced observations per template line. */
export type PriceBook = { quotes: Record<string, PastQuote>; obs: Record<string, Obs[]> }
type Item = {
  key: string
  part: 1 | 2 | 3
  section: string
  en: string
  zh: string
  /** which form tick brings this line in ('booth:merch' for booth types) */
  when: string
  /** scale the quantity with audience size */
  perHead?: boolean
  /** show the line (flagged) even when no past quote priced it */
  core?: boolean
}

export const SECTIONS: Record<string, string> = {
  'Venue': '场馆', 'Production': '制作', 'Production Crew': '制作组人员', 'Director Team': '导演团队',
  'MC & Interpreter': '主持 & 翻译', 'Security': '保安团队', 'Front of House': '统筹',
  'Ticketing': '票务', 'Transportation': '交通', 'Printing': '印刷品', 'Promotion': '推广',
  'Booths': '摊位', 'Miscellaneous': '杂项', 'Management & Account': '行政与财务',
  'Flights': '机票', 'Accommodation': '酒店', 'Local Service': '本地服务', 'Insurance': '保险',
  'Meals': '餐饮', 'Refundable Deposit': '可退还押金',
}

const I = (part: 1 | 2 | 3, section: string, key: string, en: string, zh: string, when: string, _: unknown[], x: Partial<Item> = {}): Item =>
  ({ part, section, key, en, zh, when, ...x })

export const ITEMS: Item[] = [
  // ---- PART 1 · LOCAL EXPENSES
  I(1, 'Venue', 'rental', 'Rental', '租金', 'venue', [], { core: true }),
  I(1, 'Venue', 'rental_extra', 'Rental (Extra Hours)', '额外租金', 'venue', []),
  I(1, 'Venue', 'power', 'Power Supply', '电源', 'venue', []),
  I(1, 'Venue', 'equipment', 'Equipment', '设备', 'venue', [], { perHead: true }),
  I(1, 'Venue', 'cleaning', 'Cleaning Lady', '保洁员', 'venue', []),
  I(1, 'Venue', 'confetti', 'Confetti Cleaning Fee', '五彩纸屑清洁费', 'venue', []),

  I(1, 'Production', 'stage', 'Stage', '舞台', 'production', [], { core: true }),
  I(1, 'Production', 'led', 'LED Wall', '显示屏', 'production', [], { core: true }),
  I(1, 'Production', 'sound', 'Sound System', '音响系统', 'production', [], { core: true }),
  I(1, 'Production', 'lighting', 'Stage Lighting', '舞台灯光', 'production', [], { core: true }),
  I(1, 'Production Crew', 'prod_mgr', 'Production Manager', '制作总监', 'production', []),
  I(1, 'Production Crew', 'tech_eng', 'Tech Engineer', '技术统筹', 'production', []),
  I(1, 'Production Crew', 'light_op', 'Lighting Operator', '灯光操作员', 'production', []),
  I(1, 'Director Team', 'show_dir', 'Show Director', '演出总监', 'production', []),
  I(1, 'Director Team', 'mon_mix', 'Mon Mix', '监听混音', 'production', []),
  I(1, 'MC & Interpreter', 'mc', 'MC', '主持', 'production', []),
  I(1, 'MC & Interpreter', 'interpreter', 'Interpreter', '翻译', 'production', [], { core: true }),

  I(1, 'Security', 'handy_scanner', 'Security – Handy Scanner', '手持扫描仪', 'operation', [], { perHead: true }),
  I(1, 'Security', 'crowd', 'Security – Crowd Control', '人群管控', 'operation', [], { perHead: true }),
  I(1, 'Security', 'artist_sec', 'Security – Artist', '艺人保安', 'operation', []),
  I(1, 'Security', 'bag_check', 'Security – Bag Check', '行李检查', 'operation', [], { perHead: true }),
  I(1, 'Security', 'vip_escort', 'Security – VIP Airport Escort', 'VIP机场护送', 'escort', []),
  I(1, 'Security', 'golf_car', 'Airport Golf Car', '机场Golf车', 'escort', []),

  I(1, 'Front of House', 'foh', 'Front of House (FOH)', '前台统筹', 'operation', []),
  I(1, 'Front of House', 'floor_mgr', 'Floor Manager', '现场经理', 'operation', []),
  I(1, 'Front of House', 'floor_coord', 'Floor Co-ordinator', '现场协调员', 'operation', []),
  I(1, 'Front of House', 'entrance_sup', 'Entrance Supervisor', '入口主管', 'operation', []),
  I(1, 'Front of House', 'ushers', 'Ushers', '座位区带位员', 'operation', [], { perHead: true }),
  I(1, 'Front of House', 'backstage_mgr', 'Backstage Manager', '后台经理', 'operation', []),
  I(1, 'Front of House', 'backstage_coord', 'Backstage Co-ordinator', '后台协调员', 'operation', []),
  I(1, 'Front of House', 'helper', 'Helper', '工作人员', 'operation', [], { perHead: true }),
  I(1, 'Front of House', 'runner', 'Runner', '现场协理', 'operation', []),
  I(1, 'Front of House', 'hosp_mgr', 'Hospitality Manager', '接待经理', 'operation', []),
  I(1, 'Front of House', 'hosp_coord', 'Hospitality Co-ordinator', '接待协调员', 'operation', []),

  I(1, 'Ticketing', 'ticket_scan', 'Ticket Scanners', '票务扫码员', 'ticketing', [], { perHead: true }),
  I(1, 'Ticketing', 'wristband_chk', 'Wristband Checker', '手环核验员', 'ticketing', [], { perHead: true }),
  I(1, 'Ticketing', 'reentry', 'Re-Entry Control', '二次入场管控', 'ticketing', []),
  I(1, 'Ticketing', 'wristband', 'Wristband (printing)', '手环', 'ticketing', [], { core: true }),

  I(1, 'Transportation', 'car7', '7 Seaters (per hr)', '7座车', 'transport', []),
  I(1, 'Transportation', 'toll', 'Toll / Parking Fee', '路桥费 / 停车费', 'transport', []),
  I(1, 'Transportation', 'petrol', 'Petrol', '汽油费', 'transport', []),

  I(1, 'Printing', 'pass', 'PASS', '通行证', 'operation', []),
  I(1, 'Printing', 'guidebook', 'Operation Guidebook', '统筹指南手册', 'operation', []),

  I(1, 'Promotion', 'press', 'Press Release', '新闻稿', 'promotion', []),
  I(1, 'Promotion', 'online', 'Online Media (Meta, XHS, YT, Google)', '线上媒体', 'promotion', [], { core: true }),
  I(1, 'Promotion', 'kol', 'KOL Package', 'KOL合作套餐', 'promotion', [], { core: true }),
  I(1, 'Promotion', 'design', 'Design', '设计', 'promotion', [], { core: true }),

  I(1, 'Booths', 'booth_sponsor', 'Booth – Sponsor', '赞助摊位', 'booth:sponsor', [], { core: true }),
  I(1, 'Booths', 'booth_merch', 'Booth – Merch', '周边摊位', 'booth:merch', [], { core: true }),
  I(1, 'Booths', 'merch_staff', 'Merch Shop Sales', '周边商品销售员', 'booth:merch', [], { core: true }),
  I(1, 'Booths', 'booth_ticketing', 'Booth – Ticketing', '票务摊位', 'booth:ticketing', [], { core: true }),
  I(1, 'Booths', 'booth_redemption', 'Booth – Redemption', '兑换摊位', 'booth:redemption', [], { core: true }),

  I(1, 'Miscellaneous', 'basket', 'Basket', '篮子', 'operation', []),
  I(1, 'Miscellaneous', 'stationery', 'Stationery', '文具', 'operation', []),
  I(1, 'Miscellaneous', 'photographer', 'Photographer', '摄影师', 'operation', []),
  I(1, 'Management & Account', 'bank', 'Bank Charges', '银行手续费', 'operation', []),

  // ---- PART 2 · REIMBURSEMENTS
  I(2, 'Flights', 'flight_biz', 'Flights – Business', '机票 – 商务舱', 'flight', [], { core: true }),
  I(2, 'Flights', 'flight_eco', 'Flights – Economy', '机票 – 经济舱', 'flight', [], { core: true }),
  I(2, 'Accommodation', 'hotel_artist', 'Artist (room night)', '艺人 (间夜)', 'hotel', []),
  I(2, 'Accommodation', 'hotel_crew', 'Crew (room night)', '工作人员 (间夜)', 'hotel', []),
  I(2, 'Local Service', 'visa_stage', 'Visa Pass Application (Stage)', '签证 (台上)', 'visa', []),
  I(2, 'Local Service', 'visa_nonstage', 'Visa Pass Application (Non-Stage)', '签证 (台下)', 'visa', []),
  I(2, 'Local Service', 'withholding', 'Artist Withholding Tax', '艺人预扣所得税', 'visa', []),
  I(2, 'Local Service', 'puspal', 'PUSPAL Permit', 'PUSPAL 准证', 'permit', []),
  I(2, 'Local Service', 'first_aid', 'First Aid', '急救服务团队', 'operation', []),
  I(2, 'Insurance', 'pli', 'Public Liability Insurance', '公共责任险', 'operation', []),
  I(2, 'Meals', 'meal', 'Meal & Drinks (crew)', '餐饮', 'crew_meal', []),

  // ---- PART 3 · REFUNDABLE DEPOSIT
  I(3, 'Refundable Deposit', 'dep_venue', 'Venue Booking Deposit', '场地预订押金', 'venue', []),
  I(3, 'Refundable Deposit', 'dep_puspal', 'PUSPAL Refundable Deposit', 'PUSPAL 押金', 'permit', []),
]

// ---------------------------------------------------------------- drafting
export type Line = {
  key: string
  part: 1 | 2 | 3
  section: string
  en: string
  zh: string
  qty: number
  unit: number
  amount: number
  /** the price-book unit price the draft started from (null = no past price) */
  book_unit: number | null
  /** where the price came from, e.g. "Client X · Jiospace 1,000 pax" */
  basis: string | null
  /** true = no past price: a PM must fill it in before it means anything */
  flagged: boolean
}

const CREW_MEALS: Record<string, number> = { '10-20': 20, '30-40': 40, '50+': 50 }
const r2 = (n: number) => Math.round(n * 100) / 100

function pick(item: Item, a: Answers, book: PriceBook): Obs | null {
  const obs = (book.obs[item.key] || []).filter(o => book.quotes[o[0]] && o[1] > 0)
  if (!obs.length) return null
  const same = obs.filter(o => book.quotes[o[0]].venue === a.venue)
  const pool = same.length ? same : obs
  const cap = a.capacity || 0
  return [...pool].sort(
    (x, y) => Math.abs(book.quotes[x[0]].capacity - cap) - Math.abs(book.quotes[y[0]].capacity - cap),
  )[0]
}

/** 🟢 The drafter: form answers → priced lines, each saying which past quote it copied. */
export function draftLines(a: Answers, book: PriceBook): Line[] {
  const ticks = new Set([...(a.services || []), ...(a.booths || []).map(b => `booth:${b}`)])
  const lines: Line[] = []
  for (const it of ITEMS) {
    if (!ticks.has(it.when)) continue
    const o = pick(it, a, book)
    if (!o && !it.core) continue
    if (!o) {
      lines.push({ key: it.key, part: it.part, section: it.section, en: it.en, zh: it.zh, qty: 1, unit: 0, amount: 0, book_unit: null, basis: null, flagged: true })
      continue
    }
    const [qid, srcQty, srcAmt] = o
    const unit = r2(srcAmt / srcQty)
    let qty = srcQty
    if (it.key === 'meal' && CREW_MEALS[a.crew_size]) qty = CREW_MEALS[a.crew_size]
    else if (it.perHead && a.capacity > 0) qty = Math.max(1, Math.round((srcQty * a.capacity) / book.quotes[qid].capacity))
    // The Zepp KL rental already includes SST — keep the note on the line.
    const en = it.key === 'rental' && book.quotes[qid].venue === 'zepp_kl' ? 'Rental (incl. 8% SST)' : it.en
    lines.push({
      key: it.key, part: it.part, section: it.section, en, zh: it.zh,
      qty, unit, amount: r2(unit * qty), book_unit: unit, basis: book.quotes[qid].label, flagged: false,
    })
  }
  return lines
}

// ---------------------------------------------------------------- money rules
export const DEFAULT_FEE_RATE = 12 // Operation Handling Fee %
export const PM_MIN_FEE_RATE = 10  // a PM may lower it to 10%, never below
export const SST_RATE = 8
export const PM_LIMIT = 50_000     // PMs approve under this; at or above → Happy
export const VALID_DAYS = 30

export type Totals = { sub: number; fee: number; sst: number; local: number; reimb: number; deposit: number }

export function quoteTotals(lines: Line[], feeRate: number): Totals {
  const sum = (p: number) => r2(lines.filter(l => l.part === p).reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const sub = sum(1)
  const fee = Math.round((sub * feeRate) / 100)
  const sst = Math.round((sub * SST_RATE) / 100)
  return { sub, fee, sst, local: Math.round(sub + fee + sst), reimb: sum(2), deposit: sum(3) }
}

/** Who must approve this quote, and why. owner=true → only Happy (an Admin). */
export function approvalNeeds(lines: Line[], feeRate: number): { owner: boolean; reasons: string[] } {
  const t = quoteTotals(lines, feeRate)
  const reasons: string[] = []
  if (t.local >= PM_LIMIT) reasons.push(`total MYR ${t.local.toLocaleString('en-MY')} is MYR 50,000 or more`)
  if (feeRate < PM_MIN_FEE_RATE) reasons.push(`operation fee ${feeRate}% is below 10%`)
  const cut = lines.filter(l => l.book_unit != null && Number(l.unit) < l.book_unit - 0.001)
  if (cut.length) reasons.push(`discount on ${cut.map(l => l.en).join(', ')}`)
  return { owner: reasons.length > 0, reasons }
}

export const fmtMYR = (n: number) =>
  `MYR ${Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
