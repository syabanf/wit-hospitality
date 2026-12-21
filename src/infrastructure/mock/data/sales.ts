import { ACTIVITY_TYPE, CONNECTOR, DEFAULT_SALES_SETTINGS, SEGMENT, STAGE, TIERS, type Activity, type CampaignChannel, type IntegrationMapping, type IntegrationRun, type MarketMonth, type MasterItem, type MasterKind, type Campaign, type Contact, type Entry, type Opportunity, type Production, type Review, type SalesAccount, type SalesContract, type SalesGroup, type SalesState, type SalesLogEntry, type Seat, type Target } from '@/domain/sales/model'
import { newTemplate, pickTemplate, quoteDocument, type LineGroup, type Quote, type QuoteLine, type QuoteTemplate } from '@/domain/sales/quotation'
import { addDays, addMonths, startOfWeek, type IsoDate } from '@/lib/dates'

const seat = (id: string, name: string, position: Seat['position'], managerId: string | null, userId: string | null = `usr-${id}`): Seat => ({ id: `seat-${id}`, userId, name, position, managerId: managerId && `seat-${managerId}`, active: true, email: `${id}@balivillas.id`, villaIds: [], locked: false, lastSeenOn: null })

const SEATS: readonly Seat[] = [
  seat('arya', 'Arya Santoso', 'gm', null),
  seat('bayu', 'Bayu Mahendra', 'dosm', 'arya'),
  seat('laras', 'Laras Pratiwi', 'sales_manager', 'bayu'),
  seat('budi', 'Budi Santoso', 'sales_executive', 'laras'),
  seat('maya', 'Maya Anggraini', 'sales_executive', 'laras'),
  seat('satria', 'Satria Nugraha', 'revenue', 'bayu'),
  seat('citra', 'Citra Lestari', 'marketing', 'bayu'),
  seat('kadek', 'Kadek Ariani', 'banquet', 'arya'),
  seat('dian', 'Dian Permata', 'reservation', 'bayu'),
  seat('ida', 'Ida Bagus Rai', 'finance', null),
]

const VILLA_SHEETS = [
  { villaId: 'vil-saka', name: 'Villa Saka', address: 'Jl. Pantai Batu Bolong No. 88, Canggu, Badung, Bali 80351', email: 'saka@balivillas.id', phone: '+62 811 3801 2201', account: { bank: 'BCA', number: '7710452281', holder: 'PT Bali Villa Kelola' }, bg: '#c9141b' },
  { villaId: 'vil-tirta', name: 'Villa Tirta', address: 'Jl. Raya Sayan No. 21, Ubud, Gianyar, Bali 80571', email: 'tirta@balivillas.id', phone: '+62 811 3801 2202', account: { bank: 'Mandiri', number: '1450011223344', holder: 'PT Bali Villa Kelola' }, bg: '#064e3b' },
  { villaId: 'vil-lumbung', name: 'Villa Lumbung', address: 'Jl. Petitenget No. 12A, Kerobokan Kelod, Badung, Bali 80361', email: 'lumbung@balivillas.id', phone: '+62 811 3801 2203', account: { bank: 'BCA', number: '7710452299', holder: 'PT Bali Villa Kelola' }, bg: '#101112' },
  { villaId: 'vil-karang', name: 'Villa Karang', address: 'Jl. Labuansait No. 7, Pecatu, Badung, Bali 80361', email: 'karang@balivillas.id', phone: '+62 811 3801 2204', account: { bank: 'BNI', number: '0612345789', holder: 'PT Bali Villa Kelola' }, bg: '#0c4a6e' },
] as const

/** The sales and marketing demo: every date counts from today, so alerts, stalled deals and expiring contracts always show. */
export function seedSales(today: IsoDate): SalesState {
  const d = (days: number) => addDays(today, days)
  const at = (days: number, time = '09:00') => `${d(days)}T${time}`
  const month = (back: number) => addMonths(`${today.slice(0, 7)}-01`, -back).slice(0, 7)
  const entry = (days: number, by: string, label: string, note = ''): Entry => ({ at: `${at(days)}:00`, by, label, note })
  const file = (name: string, days: number, by: string) => ({ id: `file-${name}`, name, type: 'application/pdf', size: 184_000, url: '', uploadedBy: by, uploadedAt: `${at(days)}:00` })

  type AccountSeed = Pick<SalesAccount, 'name' | 'segment' | 'city' | 'npwp' | 'source' | 'villaId' | 'status' | 'potentialNights' | 'enquiry'> & { owner: string | null; tier: 0 | 1 | 2 | null; contact: [string, string, string, string]; mice?: string; age: number; credit?: SalesAccount['credit'] }
  const accounts = (
    [
      { name: 'PT Bank Sentosa Tbk', segment: 'mice', city: 'Jakarta', npwp: '01.234.567.8-091.000', source: 'Exhibition', villaId: 'vil-saka', owner: 'budi', tier: 0, status: 'active', potentialNights: 860, enquiry: 'Annual meeting and quarterly training', mice: 'Two trainings a quarter, 40 people', contact: ['Rina Wijayanti', 'Procurement Manager', 'rina@banksentosa.example', '0812 3400 1101'], age: 320, credit: { days: 30, reason: 'Listed company, pays on time', status: 'approved', approvedDays: 30, decidedBy: 'Ida Bagus Rai' } },
      { name: 'PT Nusantara Energi', segment: 'corporate', city: 'Surabaya', npwp: '02.345.678.9-604.000', source: 'Referral', villaId: 'vil-saka', owner: 'maya', tier: 1, status: 'active', potentialNights: 420, enquiry: 'Corporate rate for site engineers', contact: ['Hendro Kusumo', 'GA Manager', 'hendro@nusantaraenergi.example', '0811 3300 7712'], age: 280, credit: { days: 14, reason: 'Monthly billing for project teams', status: 'pending', approvedDays: null, decidedBy: null } },
      { name: 'Bali Sunrise Travel', segment: 'travel_agent', city: 'Denpasar', npwp: '03.456.789.0-901.000', source: 'Phone', villaId: 'vil-tirta', owner: 'budi', tier: 0, status: 'active', potentialNights: 940, enquiry: 'Net rates for European couples', contact: ['Komang Yuda', 'Contracting Manager', 'yuda@balisunrise.example', '0813 3700 4420'], age: 400 },
      { name: 'Dinas Pariwisata Jawa Timur', segment: 'government', city: 'Surabaya', npwp: '', source: 'Sales blitz', villaId: 'vil-lumbung', owner: 'maya', tier: 2, status: 'active', potentialNights: 120, enquiry: 'Government rate for working visits', contact: ['Sulastri', 'Head of Programme', 'sulastri@disparjatim.example', '031 853 1814'], age: 210 },
      { name: 'PT Cipta Karya Digital', segment: 'corporate', city: 'Bandung', npwp: '04.567.890.1-428.000', source: 'Website', villaId: 'vil-saka', owner: null, tier: null, status: 'new', potentialNights: 0, enquiry: 'Team outing for 16 people in March', contact: ['Fajar Hidayat', 'People Lead', 'fajar@ciptakarya.example', '0857 2200 3310'], age: 1 },
      { name: 'Bank Sentosa', segment: 'corporate', city: 'Jakarta', npwp: '01.234.567.8-091.000', source: 'Email', villaId: 'vil-tirta', owner: null, tier: null, status: 'new', potentialNights: 0, enquiry: 'Rooms for auditors, two weeks', contact: ['Agung Prasetyo', 'Audit Lead', 'agung@banksentosa.example', '0812 3400 1188'], age: 2 },
      { name: 'Wedding by Ayu', segment: 'wedding', city: 'Denpasar', npwp: '05.678.901.2-901.000', source: 'Referral', villaId: 'vil-karang', owner: 'maya', tier: 1, status: 'active', potentialNights: 330, enquiry: 'Cliff weddings, eight a year', contact: ['Ayu Saraswati', 'Founder', 'ayu@weddingbyayu.example', '0819 1600 2201'], age: 260 },
      { name: 'PT Samudra Logistik', segment: 'corporate', city: 'Makassar', npwp: '06.789.012.3-805.000', source: 'Sales blitz', villaId: 'vil-saka', owner: 'budi', tier: 1, status: 'dormant', potentialNights: 310, enquiry: 'Crew stays', contact: ['Yusuf Rahman', 'Operations Head', 'yusuf@samudralog.example', '0811 4100 9080'], age: 420 },
      { name: 'Java Holidays', segment: 'travel_agent', city: 'Yogyakarta', npwp: '07.890.123.4-541.000', source: 'Exhibition', villaId: 'vil-lumbung', owner: 'maya', tier: 0, status: 'active', potentialNights: 810, enquiry: 'Overland tours ending in Bali', contact: ['Bagas Wicaksono', 'Product Manager', 'bagas@javaholidays.example', '0818 2700 6605'], age: 390 },
      { name: 'PT Mandala Farma', segment: 'mice', city: 'Jakarta', npwp: '', source: 'Campaign', villaId: 'vil-tirta', owner: 'budi', tier: null, status: 'new', potentialNights: 0, enquiry: 'Product launch retreat, 20 doctors', contact: ['Dr. Nadia Putri', 'Brand Manager', 'nadia@mandalafarma.example', '0812 9900 4512'], age: 4 },
    ] satisfies AccountSeed[]
  ).map(({ owner, tier, contact, mice, age, credit, ...a }: AccountSeed, i): SalesAccount => {
    const id = `sac-${i + 1}`
    const [name, position, email, phone] = contact
    const contacts: Contact[] = [{ id: `${id}-c1`, name, position, email, phone, birthday: i % 3 === 0 ? `19${80 + i}-0${(i % 9) + 1}-1${i % 9}` : null }]
    const history = [entry(-age, owner === 'maya' ? 'Maya Anggraini' : 'Budi Santoso', 'Lead recorded', `From ${a.source}`)]
    if (tier !== null) history.push(entry(-age + 5, 'Laras Pratiwi', 'Qualified', `Tier ${TIERS[tier]}, ${a.potentialNights} room nights a year`))
    if (a.status === 'dormant') history.push(entry(-12, 'Daily check', 'Dormant', '180 days without production'))
    return { ...a, id, code: `ACC-${String(i + 1).padStart(3, '0')}`, ownerId: owner && `seat-${owner}`, tier: tier === null ? null : TIERS[tier]!, contacts, miceNeeds: mice ?? '', routineMice: Boolean(mice), credit: credit ?? null, createdOn: d(-age), activatedOn: tier === null ? null : d(-age + 5), reactivation: null, mergedInto: null, ledgerAccountId: null, history }
  })

  /** Room nights a month, rate, and the months back it runs from and to. */
  const production: Production[] = (
    [
      ['sac-1', 'vil-saka', 46, 1_150_000, 11, 0],
      ['sac-1', 'vil-tirta', 12, 1_900_000, 8, 1],
      ['sac-2', 'vil-saka', 30, 1_050_000, 10, 0],
      ['sac-3', 'vil-tirta', 58, 1_700_000, 12, 0],
      ['sac-3', 'vil-karang', 14, 3_100_000, 9, 1],
      ['sac-4', 'vil-lumbung', 9, 950_000, 7, 1],
      ['sac-7', 'vil-karang', 16, 3_300_000, 8, 1],
      ['sac-8', 'vil-saka', 21, 1_000_000, 13, 7],
      ['sac-9', 'vil-lumbung', 52, 1_250_000, 12, 3],
    ] as const
  ).flatMap(([accountId, villaId, nights, rate, from, to]) =>
    Array.from({ length: from - to + 1 }, (_, i) => {
      const back = from - i
      // The running month has only the nights sold so far.
      const share = back === 0 ? Number(today.slice(8)) / 31 : 0.8 + ((back * 37) % 45) / 100
      const roomNights = Math.max(1, Math.round(nights * share))
      return { accountId, villaId, month: month(back), roomNights, revenue: roomNights * rate }
    }),
  )

  type ActivitySeed = [type: Activity['type'], account: number, owner: string, day: number, time: string, objective: string, outcome: Activity['outcome'], result: string, next: string, due: number, closed?: string]
  const activities = (
    [
      ['visit', 1, 'budi', -9, '10:00', 'Annual meeting brief', 'opportunity', 'They want eight rooms and the hall for two days.', 'Send the first offer', -5, 'Offer sent by email'],
      ['call', 3, 'budi', -6, '14:00', 'High season allotment', 'waiting', 'Contracting reviews the allotment this week.', 'Call back about the allotment', -2],
      ['call', 8, 'budi', -4, '11:00', 'Win back crew stays', 'no_answer', 'No answer, left a message.', 'Try the operations head again', 0],
      ['visit', 2, 'maya', -5, '09:30', 'Corporate rate renewal', 'positive', 'Happy with the rooms, wants a longer credit term.', 'Check credit with Finance', 1],
      ['site_inspection', 7, 'maya', -3, '15:00', 'June wedding venue', 'positive', 'The cliff lawn fits 60 guests.', 'Send the wedding package', 0],
      ['entertainment', 1, 'budi', -2, '19:00', 'Dinner with procurement', 'positive', 'Contract renewal is likely.', 'Prepare the renewal draft', 3],
      ['call', 9, 'maya', -3, '10:30', 'Why bookings stopped', null, '', '', 0],
      ['visit', 1, 'budi', 0, '10:00', 'Walk through the function sheet', null, '', '', 0],
      ['call', 10, 'budi', 0, '13:30', 'Qualify the retreat', null, '', '', 0],
      ['call', 4, 'maya', 0, '09:00', 'Working visit schedule', 'booking_won', 'Four rooms confirmed for next month.', 'Send the confirmation letter', 1],
      ['visit', 2, 'maya', 1, '10:00', 'Credit terms', null, '', '', 0],
      ['site_inspection', 10, 'budi', 2, '11:00', 'Show the garden rooms', null, '', '', 0],
      ['call', 3, 'budi', 1, '15:00', 'Allotment answer', null, '', '', 0],
    ] satisfies ActivitySeed[]
  ).map(([type, account, owner, day, time, objective, outcome, result, next, due, closed]: ActivitySeed, i): Activity => {
    const by = owner === 'budi' ? 'Budi Santoso' : 'Maya Anggraini'
    const done = outcome !== null
    const history = [entry(day - 2, by, 'Planned')]
    if (done) history.push(entry(day, by, 'Result recorded', result))
    return {
      id: `act-${i + 1}`, code: `ACT-${String(i + 1).padStart(3, '0')}`, type, accountId: `sac-${account}`, contactId: `sac-${account}-c1`, ownerId: `seat-${owner}`, at: at(day, time), objective,
      priority: account === 1 || account === 3 ? 'high' : account === 4 ? 'low' : 'normal',
      checkIn: done && type !== 'call' ? { at: `${at(day, time)}:00`, lat: -8.6478, lng: 115.1385 } : null,
      photo: null, outcome, result, doneAt: done ? `${at(day, time)}:00` : null,
      followUp: done ? { action: next, due: d(due), time: '10:00', doneAt: closed ? `${at(due, '16:00')}:00` : null, note: closed ?? '' } : null,
      expense: type === 'entertainment' ? { amount: 1_450_000, receipt: file('receipt-dinner.pdf', day, by), status: 'submitted' } : null,
      opportunityId: outcome === 'opportunity' ? 'opp-1' : null, createdAt: `${at(day - 2)}:00`, history,
    }
  })

  const templates = VILLA_SHEETS.flatMap(({ villaId, name, address, email, phone, account, bg }) =>
    ([true, false] as const).map((taxed): QuoteTemplate => {
      const t = newTemplate(villaId, name)
      const pair = { bg, text: '#ffffff' }
      return { ...t, id: `qtp-${villaId.slice(4)}-${taxed ? 'plus' : 'incl'}`, name: `${name}, ${taxed ? 'plus tax' : 'tax included'}`, isDefault: taxed, taxed, address, email, phone, officeAddress: address, website: 'www.balivillas.id', npwp: '00.000.000.0-000.000', showSections: villaId === 'vil-saka', colors: { ...t.colors, group: pair, total: pair }, accounts: [account], updatedBy: 'Bayu Mahendra', updatedAt: `${at(-20)}:00` }
    }),
  )
  const quoteLine = (group: LineGroup, item: string, qty: number, unit: string, days: number, price: number, section = '', detail = ''): QuoteLine => ({ group, section, item, detail, qty, unit, days, price })
  /** The lines add up to the value of their deal. */
  const quotes: Record<string, QuoteLine[]> = {
    'opp-1': [
      quoteLine('rooms', 'Saka standard', 8, 'room', 2, 1_100_000, '', 'Breakfast for two'),
      quoteLine('venue', 'Garden hall', 1, 'space', 2, 8_000_000, '', '08:00 to 22:00, theatre setup for 60'),
      quoteLine('food', 'Coffee break, two a day', 60, 'person', 2, 90_000, 'Meeting package'),
      quoteLine('food', 'Lunch buffet', 60, 'person', 2, 150_000, 'Meeting package', 'Indonesian menu, one vegetarian main'),
    ],
    'opp-6': [quoteLine('rooms', 'Lumbung lofts', 4, 'room', 3, 1_600_000, '', 'Breakfast for two')],
  }

  type DealSeed = Pick<Opportunity, 'name' | 'type' | 'villaId' | 'stage' | 'rooms' | 'pax' | 'value'> & { account: number; owner: string; from: number; nights: number; close: number; since: number } & Partial<Pick<Opportunity, 'optionDate' | 'lost' | 'groupId' | 'contractId' | 'discount' | 'terms' | 'confirmation' | 'depositRef'>>
  const opportunities = (
    [
      { name: 'Bank Sentosa annual meeting', type: 'mice', villaId: 'vil-saka', stage: 'tentative', rooms: 8, pax: 60, value: 62_400_000, account: 1, owner: 'budi', from: 24, nights: 2, close: 3, since: -4, optionDate: d(2), groupId: 'grp-s1', terms: { rate: 1_100_000, inclusions: 'Breakfast, two coffee breaks', payment: '50% deposit, rest on departure' } },
      { name: 'Nusantara Energi corporate rate', type: 'corporate_rate', villaId: 'vil-saka', stage: 'negotiation', rooms: 0, pax: 0, value: 380_000_000, account: 2, owner: 'maya', from: 20, nights: 365, close: 10, since: -18, terms: { rate: 1_000_000, inclusions: 'Breakfast', payment: '14 days credit' }, discount: { pct: 14, reason: 'They commit to 350 room nights', status: 'pending', decidedBy: null } },
      { name: 'Bali Sunrise summer allotment', type: 'ta_rate', villaId: 'vil-tirta', stage: 'proposal', rooms: 2, pax: 0, value: 710_000_000, account: 3, owner: 'budi', from: 150, nights: 90, close: 25, since: -6 },
      { name: 'Mandala Farma retreat', type: 'mice', villaId: 'vil-tirta', stage: 'prospect', rooms: 4, pax: 20, value: 48_000_000, account: 3, owner: 'budi', from: 55, nights: 2, close: 20, since: -3 },
      { name: 'June cliff wedding', type: 'wedding', villaId: 'vil-karang', stage: 'prospect', rooms: 3, pax: 60, value: 115_700_000, account: 7, owner: 'maya', from: 170, nights: 3, close: 14, since: -16, groupId: 'grp-s2' },
      { name: 'East Java working visit', type: 'government', villaId: 'vil-lumbung', stage: 'prospect', rooms: 4, pax: 8, value: 19_200_000, account: 4, owner: 'maya', from: 30, nights: 3, close: 12, since: -2 },
      { name: 'Sentosa training, last quarter', type: 'mice', villaId: 'vil-saka', stage: 'won', rooms: 8, pax: 40, value: 58_600_000, account: 1, owner: 'budi', from: -1, nights: 2, close: -30, since: -32, groupId: 'grp-s3', confirmation: 'Signed offer letter', depositRef: 'TT-20931' },
      { name: 'Bali Sunrise winter rates', type: 'ta_rate', villaId: 'vil-tirta', stage: 'won', rooms: 0, pax: 0, value: 540_000_000, account: 3, owner: 'budi', from: -40, nights: 90, close: -55, since: -58, contractId: 'sct-2', confirmation: 'Signed contract' },
      { name: 'Java Holidays year-end tour', type: 'group', villaId: 'vil-lumbung', stage: 'lost', rooms: 4, pax: 8, value: 36_000_000, account: 9, owner: 'maya', from: 6, nights: 3, close: -14, since: -15, lost: { reason: 'Competitor was cheaper', note: 'A hotel in Legian offered 15% less.' } },
    ] satisfies DealSeed[]
  ).map(({ account, owner, from, nights, close, since, ...o }: DealSeed, i): Opportunity => {
    const by = owner === 'budi' ? 'Budi Santoso' : 'Maya Anggraini'
    const sent = o.stage !== 'prospect'
    const lines = quotes[`opp-${i + 1}`]
    const quote: Quote | null = lines ? { templateId: pickTemplate(templates, o.villaId)!.id, taxed: true, lines, discountPct: 0, notes: '', accounts: pickTemplate(templates, o.villaId)!.accounts.map((a) => a.number) } : null
    const deal: Opportunity = {
      ...o, quote, id: `opp-${i + 1}`, code: `OPP-${String(i + 1).padStart(3, '0')}`, accountId: `sac-${account}`, ownerId: `seat-${owner}`, from: d(from), to: d(from + nights), expectedClose: d(close), stageSince: d(since),
      availability: sent ? { status: 'available', free: o.rooms, alternatives: '', note: 'Checked with reservations', at: `${at(since - 6)}:00` } : null,
      proposals: sent ? [{ version: 1, at: `${at(since - 4)}:00`, by, value: o.value, file: file(`offer-${i + 1}.pdf`, since - 4, by), document: null }] : [],
      terms: o.terms ?? null, discount: o.discount ?? null, optionDate: o.optionDate ?? null, confirmation: o.confirmation ?? '', confirmationFile: null, depositRef: o.depositRef ?? '', lost: o.lost ?? null,
      closedOn: o.stage === 'won' || o.stage === 'lost' ? d(since) : null, groupId: o.groupId ?? null, contractId: o.contractId ?? null,
      history: [entry(since - 10, by, 'Created', 'Prospect'), ...(sent ? [entry(since, by, `Prospect to ${STAGE.map[o.stage]}`)] : [])],
    }
    if (quote && sent) {
      const template = templates.find((t) => t.id === quote.templateId)!
      deal.proposals[0]!.document = quoteDocument({ deal, account: accounts.find((a) => a.id === deal.accountId), template, quote, version: 1, issued: d(since - 4), until: d(since + 10), preparedBy: by, depositPct: DEFAULT_SALES_SETTINGS.depositPct })
      deal.proposals[0]!.file = null
    }
    return deal
  })

  const displaced = (version: number, days: number, groupRooms: number, groupNights: number, groupRate: number, groupFb: number, transientRooms: number, bar: number, decided = true): SalesGroup['displacements'][number] => ({ groupRooms, groupNights, groupRate, groupFb, transientRooms, transientNights: groupNights, bar, transientFbPct: 17, version, by: 'Satria Nugraha', at: `${at(days)}:00`, decision: decided ? 'accept' : null, reason: decided ? 'The event fills the hall and the restaurant.' : '', decidedBy: decided ? 'Bayu Mahendra' : null })
  const group = (n: number, g: Partial<SalesGroup> & Pick<SalesGroup, 'name' | 'accountId' | 'villaId' | 'ownerId' | 'type' | 'start' | 'end' | 'pax' | 'rooms' | 'nights' | 'fbNeeds' | 'budget' | 'status'>): SalesGroup => ({ opportunityId: null, displacements: [], optionDate: null, contract: null, beo: null, oldBeos: [], pms: null, rooming: [], cutoff: addDays(g.start.slice(0, 10), -14), released: 0, attrition: null, payments: [], invoice: null, feedback: '', history: [entry(-20, 'Budi Santoso', 'Enquiry recorded')], ...g, id: `grp-s${n}`, code: `GRP-${String(n).padStart(3, '0')}` })
  const guests = (names: readonly string[], from: number, nights: number, roomType: string) => names.map((guest, i) => ({ id: `rm-${from}-${i}`, guest, roomType, from: d(from), to: d(from + nights), rooms: 1, addedOn: d(from - 16 + i) }))
  const schedule = [
    { time: '08:30', end: '09:00', activity: 'Registration and coffee', pic: 'Banquet captain' },
    { time: '12:00', end: '13:30', activity: 'Lunch', pic: 'Restaurant manager' },
    { time: '19:00', end: '21:30', activity: 'Dinner', pic: 'Chef' },
  ]
  const groups: SalesGroup[] = [
    group(1, { name: 'Bank Sentosa annual meeting', accountId: 'sac-1', opportunityId: 'opp-1', villaId: 'vil-saka', ownerId: 'seat-budi', type: 'event', start: at(24, '08:00'), end: at(26, '14:00'), pax: 60, rooms: 8, nights: 2, fbNeeds: 'Two lunches, one gala dinner', budget: 62_400_000, status: 'tentative', displacements: [displaced(1, -8, 8, 2, 1_100_000, 44_800_000, 4, 1_350_000)], optionDate: d(2), payments: [{ id: 'pay-1', due: d(2), amount: 31_200_000, received: 0, receivedOn: null, evidence: '' }] }),
    group(2, { name: 'June cliff wedding', accountId: 'sac-7', opportunityId: 'opp-5', villaId: 'vil-karang', ownerId: 'seat-maya', type: 'wedding', start: at(170, '10:00'), end: at(173, '12:00'), pax: 60, rooms: 3, nights: 3, fbNeeds: 'Dinner for 60 on the lawn', budget: 115_700_000, status: 'prospect', displacements: [displaced(1, -1, 3, 3, 2_300_000, 95_000_000, 2, 3_200_000, false)] }),
    group(3, { name: 'Sentosa training', accountId: 'sac-1', opportunityId: 'opp-7', villaId: 'vil-saka', ownerId: 'seat-budi', type: 'meeting', start: at(-1, '08:00'), end: at(1, '16:00'), pax: 40, rooms: 8, nights: 2, fbNeeds: 'Lunch and two coffee breaks a day', budget: 58_600_000, status: 'definite', displacements: [displaced(1, -40, 8, 2, 1_050_000, 41_800_000, 3, 1_200_000)], contract: file('sentosa-training-contract.pdf', -32, 'Budi Santoso'), beo: { version: 2, menu: 'Indonesian buffet lunch, two coffee breaks', setup: 'Classroom', av: 'Projector, two wireless microphones', schedule, signed: file('beo-signed.pdf', -9, 'Budi Santoso'), signedOn: d(-9), by: 'Budi Santoso', at: `${at(-10, '14:00')}:00` }, rooming: guests(['Rina Wijayanti', 'Agung Prasetyo', 'Dina Marlina', 'Tono Sugiarto', 'Lia Kurnia', 'Eko Saputra', 'Wulan Sari', 'Hari Nugroho'], -1, 2, 'Standard pool room'), payments: [{ id: 'pay-1', due: d(-28), amount: 29_300_000, received: 29_300_000, receivedOn: d(-29), evidence: 'TT-20931' }, { id: 'pay-2', due: d(6), amount: 29_300_000, received: 0, receivedOn: null, evidence: '' }] }),
    group(4, { name: 'Sunrise yoga retreat', accountId: 'sac-3', villaId: 'vil-tirta', ownerId: 'seat-budi', type: 'event', start: at(13, '14:00'), end: at(17, '11:00'), pax: 8, rooms: 4, nights: 4, fbNeeds: 'Vegetarian full board', budget: 52_000_000, status: 'definite', displacements: [displaced(1, -30, 4, 4, 1_650_000, 25_600_000, 2, 1_950_000)], contract: file('yoga-retreat-contract.pdf', -22, 'Budi Santoso'), rooming: guests(['Anneke de Vries', 'Sophie Martin'], 13, 4, 'Garden room'), cutoff: d(3), payments: [{ id: 'pay-1', due: d(-20), amount: 26_000_000, received: 26_000_000, receivedOn: d(-21), evidence: 'TT-21044' }, { id: 'pay-2', due: d(5), amount: 26_000_000, received: 0, receivedOn: null, evidence: '' }] }),
    group(5, { name: 'Cipta Karya launch dinner', accountId: 'sac-2', villaId: 'vil-lumbung', ownerId: 'seat-maya', type: 'gala', start: at(38, '17:00'), end: at(38, '23:00'), pax: 45, rooms: 0, nights: 0, fbNeeds: 'Gala dinner', budget: 27_000_000, status: 'enquiry' }),
  ]

  const line = (roomType: string, season: SalesContract['lines'][number]['season'], rate: number, allotment = 0) => ({ roomType, season, rate, allotment })
  const signed = [{ step: 'dos' as const, by: 'Bayu Mahendra', at: `${at(-300)}:00`, decision: 'approved' as const, reason: '' }, { step: 'gm' as const, by: 'Arya Santoso', at: `${at(-299)}:00`, decision: 'approved' as const, reason: '' }]
  const contract = (n: number, c: Partial<SalesContract> & Pick<SalesContract, 'accountId' | 'villaId' | 'ownerId' | 'type' | 'from' | 'to' | 'commitment' | 'lines' | 'status'>): SalesContract => ({ version: 1, previousId: null, opportunityId: null, releaseDays: 7, blackout: 'Year-end and Nyepi', blackouts: [], pms: c.status === 'active' ? { status: 'synced', reference: c.rateCode ?? '', at: `${at(-1, '06:00')}:00` } : null, cancellation: 'Free until 7 days before arrival, then one night', payment: '30 days after departure', justification: 'The commitment covers low season weekdays.', signed: null, signedOn: null, rateCode: '', approvals: [], submittedOn: null, history: [entry(-60, 'Budi Santoso', 'Draft')], ...c, id: `sct-${n}`, code: `CTR-${String(n).padStart(3, '0')}` })
  const contracts: SalesContract[] = [
    contract(1, { accountId: 'sac-1', villaId: 'vil-saka', ownerId: 'seat-budi', type: 'corporate', from: d(-339), to: d(26), commitment: 480, lines: [line('Standard pool room', 'low', 1_050_000), line('Standard pool room', 'high', 1_250_000)], status: 'active', signed: file('sentosa-2026.pdf', -338, 'Budi Santoso'), signedOn: d(-338), rateCode: 'CORP-SENTOSA', approvals: signed }),
    contract(2, { accountId: 'sac-3', opportunityId: 'opp-8', villaId: 'vil-tirta', ownerId: 'seat-budi', type: 'allotment', from: d(-310), to: d(54), commitment: 720, lines: [line('Pool suite', 'low', 1_650_000, 1), line('Garden room', 'high', 1_500_000, 1)], status: 'active', signed: file('sunrise-2026.pdf', -309, 'Budi Santoso'), signedOn: d(-309), rateCode: 'TA-SUNRISE', approvals: signed }),
    contract(3, { accountId: 'sac-2', opportunityId: 'opp-2', villaId: 'vil-saka', ownerId: 'seat-maya', type: 'corporate', from: d(20), to: d(385), commitment: 350, lines: [line('Standard pool room', 'low', 1_000_000), line('Standard pool room', 'high', 1_200_000)], status: 'waiting_dos', submittedOn: d(-2), justification: 'They fill Monday to Thursday, when the hotel runs under half full.' }),
    contract(4, { accountId: 'sac-9', villaId: 'vil-lumbung', ownerId: 'seat-maya', type: 'ta_net', from: d(10), to: d(375), commitment: 600, lines: [line('Barn loft', 'low', 1_100_000)], status: 'waiting_gm', submittedOn: d(-4), approvals: [{ step: 'dos', by: 'Bayu Mahendra', at: `${at(-1)}:00`, decision: 'approved', reason: '' }] }),
    contract(5, { accountId: 'sac-4', villaId: 'vil-lumbung', ownerId: 'seat-maya', type: 'government', from: d(15), to: d(380), commitment: 100, lines: [line('Barn loft', 'low', 950_000)], status: 'draft' }),
    contract(6, { accountId: 'sac-8', villaId: 'vil-saka', ownerId: 'seat-budi', type: 'corporate', from: d(-420), to: d(-55), commitment: 260, lines: [line('Standard pool room', 'low', 980_000)], status: 'expired', signed: file('samudra-2025.pdf', -418, 'Budi Santoso'), signedOn: d(-418), rateCode: 'CORP-SAMUDRA', approvals: signed }),
  ]

  const monday = startOfWeek(today)
  const campaign = (n: number, c: Partial<Campaign> & Pick<Campaign, 'name' | 'villaId' | 'objective' | 'segment' | 'channels' | 'budget' | 'from' | 'to' | 'targetRevenue' | 'promoCode' | 'status'>): Campaign => ({ budgetApprovedBy: c.status === 'planned' ? null : 'Bayu Mahendra', rateApprovedBy: c.status === 'planned' ? null : 'Satria Nugraha', villaIds: [c.villaId], results: [], leadIds: [], evaluation: null, history: [entry(-50, 'Citra Lestari', 'Planned')], ...c, id: `cmp-${n}`, code: `CMP-${String(n).padStart(3, '0')}` })
  /** One channel's weeks, or two that split them 70 to 30. */
  const weeks = (rows: readonly (readonly [number, number, number, number, number])[], channels: readonly CampaignChannel[], endBack = 0) =>
    rows.flatMap((row, i) =>
      channels.map((channel, n) => {
        const part = (v: number) => (channels.length === 1 ? v : n === 0 ? Math.round(v * 0.7) : v - Math.round(v * 0.7))
        const [spend, sessions, starts, bookings, revenue] = row
        return { week: addDays(monday, -7 * (rows.length - 1 - i + endBack)), channel, spend: part(spend), clicks: Math.round(part(sessions) * 1.2), sessions: part(sessions), starts: part(starts), bookings: part(bookings), revenue: part(revenue) }
      }),
    )
  const campaigns: Campaign[] = [
    campaign(1, { name: 'Year-end pool stay', villaId: 'vil-saka', objective: 'booking', segment: 'corporate', channels: ['google', 'metasearch'], villaIds: ['vil-saka', 'vil-lumbung'], budget: 18_000_000, from: d(-28), to: d(10), targetRevenue: 90_000_000, promoCode: 'POOL26', status: 'running', results: weeks([[3_900_000, 1240, 96, 8, 17_600_000], [4_200_000, 1410, 118, 11, 24_900_000], [4_100_000, 1380, 109, 10, 22_300_000], [2_300_000, 760, 61, 6, 13_800_000]], ['google', 'metasearch']) }),
    campaign(2, { name: 'Meeting planners in Jakarta', villaId: 'vil-tirta', objective: 'lead', segment: 'mice', channels: ['linkedin', 'email'], budget: 12_000_000, from: d(-20), to: d(20), targetRevenue: 0, promoCode: '', status: 'running', leadIds: ['sac-10'], results: weeks([[2_800_000, 420, 0, 0, 0], [3_000_000, 465, 0, 0, 0], [1_600_000, 240, 0, 0, 0]], ['linkedin', 'email']) }),
    campaign(3, { name: 'Nyepi quiet week', villaId: 'vil-tirta', objective: 'booking', segment: 'corporate', channels: ['meta'], budget: 9_000_000, from: d(40), to: d(75), targetRevenue: 45_000_000, promoCode: 'NYEPI27', status: 'planned', budgetApprovedBy: 'Bayu Mahendra' }),
    campaign(4, { name: 'Past guests, book direct', villaId: 'vil-lumbung', objective: 'booking', segment: 'corporate', channels: ['email'], budget: 0, from: d(-90), to: d(-50), targetRevenue: 30_000_000, promoCode: 'BACK10', status: 'evaluated', results: weeks([[0, 610, 44, 7, 15_400_000], [0, 380, 27, 4, 9_200_000]], ['email'], 8), evaluation: { decision: 'continue', note: 'Guests of the last two years open the mail most. Send it again in March.' } }),
  ]

  type ReviewSeed = [platform: Review['platform'], villaId: string, score: number, text: string, topic: string, days: number, time: string, reply?: string, escalation?: Review['escalation'], account?: string]
  const reviews = (
    [
      ['google', 'vil-saka', 2, 'The air conditioning leaked two nights in a row.', 'Air conditioning', -3, '08:20', 'Sorry about the leak. Our engineer replaced the drain line and we refunded one night.', { department: 'Engineering', pic: 'Gede Suardana', at: `${at(-3, '10:00')}:00`, action: '', resolvedAt: null }, 'sac-2'],
      ['booking', 'vil-tirta', 9, 'Beautiful valley view and a kind team.', 'Service', -2, '12:10', 'Thank you. The team in Ubud hopes to see you again.'],
      ['agoda', 'vil-karang', 5.5, 'Breakfast came 40 minutes late.', 'Breakfast', -2, '19:45'],
      ['tripadvisor', 'vil-lumbung', 5, 'Stylish lofts, walking distance to dinner.', 'Location', 0, '07:30'],
      ['google', 'vil-tirta', 4, 'Quiet garden, the path is dark at night.', 'Lighting', -8, '09:00', 'We added lamps along the path this week, thank you for telling us.', { department: 'Engineering', pic: 'Gede Suardana', at: `${at(-8, '11:00')}:00`, action: 'Six solar lamps along the garden path', resolvedAt: `${at(-7, '15:00')}:00` }],
      ['traveloka', 'vil-saka', 8.4, 'Clean room and a fast check-in.', 'Check-in', -12, '16:15', 'Thank you for staying with us in Canggu.'],
      ['booking', 'vil-lumbung', 7.8, 'Good stay, thin walls.', 'Noise', -20, '10:40', 'Thank you. We now offer the end loft to light sleepers.'],
      ['google', 'vil-saka', 5, 'The pool room is worth it.', 'Room', -33, '18:00', 'Thank you, see you next time.'],
    ] satisfies ReviewSeed[]
  ).map(([platform, villaId, score, text, topic, days, time, reply, escalation, account]: ReviewSeed, i): Review => ({ id: `rev-${i + 1}`, code: `REV-${String(i + 1).padStart(3, '0')}`, platform, villaId, score, text, topics: [topic], sentiment: score <= (platform === 'google' || platform === 'tripadvisor' ? 3 : 6) ? 'negative' : score < (platform === 'google' || platform === 'tripadvisor' ? 4.5 : 8) ? 'neutral' : 'positive', at: at(days, time), accountId: account ?? null, reply: reply ? { text: reply, at: `${at(Math.min(days + 1, 0), '09:30')}:00`, by: 'Citra Lestari' } : null, escalation: escalation ?? null }))

  const everywhere = { villaId: '', segment: '' } as const
  const targets: Target[] = [2, 1, 0, -1].flatMap((back) =>
    (['seat-budi', 'seat-maya'] as const).flatMap((seatId, i) => [
      { month: month(back), seatId, metric: 'room_nights' as const, amount: [120, 90][i]!, ...everywhere },
      { month: month(back), seatId, metric: 'revenue' as const, amount: [175_000_000, 120_000_000][i]!, ...everywhere },
      { month: month(back), seatId, metric: 'calls' as const, amount: 240, ...everywhere },
      { month: month(back), seatId, metric: 'new_accounts' as const, amount: 4, ...everywhere },
    ]),
  )
  // Each property's own budget, without a salesperson.
  for (const [villaId, nights, revenue] of [['vil-saka', 110, 125_000_000], ['vil-tirta', 95, 160_000_000], ['vil-karang', 60, 190_000_000], ['vil-lumbung', 70, 88_000_000]] as const)
    for (const back of [2, 1, 0, -1]) targets.push({ month: month(back), seatId: '', metric: 'room_nights', amount: nights, villaId, segment: '' }, { month: month(back), seatId: '', metric: 'revenue', amount: revenue, villaId, segment: '' })
  // The revenue budget again, split by the segments sales sells to.
  for (const [villaId, revenue] of [['vil-saka', 125_000_000], ['vil-tirta', 160_000_000], ['vil-karang', 190_000_000], ['vil-lumbung', 88_000_000]] as const)
    for (const back of [2, 1, 0, -1]) for (const [segment, share] of [['corporate', 0.4], ['travel_agent', 0.35], ['mice', 0.25]] as const) targets.push({ month: month(back), seatId: '', metric: 'revenue', amount: Math.round(revenue * share), villaId, segment })

  const lists: Record<MasterKind, readonly (readonly [code: string, label: string, value?: string])[]> = {
    segment: SEGMENT.keys.map((k) => [k, SEGMENT.map[k]]),
    source: [['EMAIL', 'Email'], ['PHONE', 'Phone'], ['WEB', 'Website'], ['WALK', 'Walk-in'], ['REF', 'Referral'], ['EXPO', 'Exhibition'], ['BLITZ', 'Sales blitz'], ['CAMP', 'Campaign'], ['IMPORT', 'Import']],
    activity_type: ACTIVITY_TYPE.keys.map((k) => [k, ACTIVITY_TYPE.map[k]]),
    lost_reason: [['PRICE', 'Competitor was cheaper'], ['DATES', 'Dates not available'], ['CANCEL', 'Client cancelled the event'], ['SILENT', 'No response'], ['OPTION', 'Option date passed'], ['OTHER', 'Other']],
    season: [['low', 'Low', '10 Jan to 31 Mar, 1 Oct to 19 Dec'], ['high', 'High', '1 Apr to 30 Sep'], ['peak', 'Peak', '20 Dec to 9 Jan, Lebaran week']],
    comp_set: [['SAK-1', 'Canggu Tide Villas', 'Villa Saka'], ['SAK-2', 'Berawa Garden Stay', 'Villa Saka'], ['TIR-1', 'Ubud Ridge Retreat', 'Villa Tirta'], ['KAR-1', 'Bukit Edge Residence', 'Villa Karang'], ['LUM-1', 'Seminyak Loft Hotel', 'Villa Lumbung']],
  }
  const master: MasterItem[] = (Object.keys(lists) as MasterKind[]).flatMap((kind) => lists[kind].map(([code, label, value = '']) => ({ id: `mst-${kind}-${code}`, kind, code, label, value, effective: `${today.slice(0, 4)}-01-01`, active: true, updatedBy: 'Bayu Mahendra', updatedAt: `${at(-60)}:00` })))

  const market: MarketMonth[] = ([['vil-saka', 0.68, 1_950_000], ['vil-tirta', 0.7, 2_250_000], ['vil-karang', 0.66, 3_300_000], ['vil-lumbung', 0.71, 2_100_000]] as const).flatMap(([villaId, occupancy, adr]) =>
    Array.from({ length: 7 }, (_, back) => ({ villaId, month: month(back), occupancy: occupancy + (((back * 29) % 11) - 5) / 100, adr: Math.round((adr * (100 + ((back * 17) % 9) - 4)) / 100_000) * 1000 })),
  )

  const mapping = (n: number, villaId: string, accountId: string): IntegrationMapping => ({ id: `map-${n}`, connector: 'pms_read', villaId, externalId: `PMS-${String(1000 + n)}`, accountId, from: d(-365), to: d(365) })
  const mappings = [mapping(1, 'vil-saka', 'sac-1'), mapping(2, 'vil-saka', 'sac-2'), mapping(3, 'vil-tirta', 'sac-3'), mapping(4, 'vil-karang', 'sac-3'), mapping(5, 'vil-lumbung', 'sac-4'), mapping(6, 'vil-lumbung', 'sac-9'), mapping(7, 'vil-tirta', 'sac-1')]
  const runs: IntegrationRun[] = [0, 1, 2].flatMap((back) =>
    CONNECTOR.keys.map((connector, i): IntegrationRun => {
      const failed = connector === 'reviews' && back === 0
      const start = `0${6 + Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, '0')}`
      return { id: `run-${back * 8 + i + 1}`, connector, villaId: 'vil-saka', from: d(-back - 1), to: d(-back), startedAt: `${at(-back, start)}:00`, endedAt: `${at(-back, start)}:${20 + i * 3}`, status: failed ? 'failed' : 'success', read: failed || connector === 'pms_write' ? 0 : 18 + i * 7, written: connector === 'pms_write' ? 2 : 0, errors: failed ? [{ record: 'Agoda', message: 'The platform refused the sign-in, simulated. Retry the run.' }] : [], by: 'Daily check', retryOf: null }
    }),
  )
  // The other properties send their stays right after Villa Saka.
  for (const back of [0, 1, 2]) for (const [i, villaId] of ['vil-tirta', 'vil-karang', 'vil-lumbung'].entries())
    runs.push({ id: `run-${runs.length + 1}`, connector: 'pms_read', villaId, from: d(-back - 1), to: d(-back), startedAt: `${at(-back, `06:${50 + i * 3}`)}:00`, endedAt: `${at(-back, `06:${50 + i * 3}`)}:24`, status: 'success', read: 12 + i * 4, written: 0, errors: [], by: 'Schedule', retryOf: null })

  const spaces = [
    { id: 'spc-1', villaId: 'vil-saka', name: 'Garden hall', capacity: 80, active: true },
    { id: 'spc-2', villaId: 'vil-saka', name: 'Meeting room', capacity: 20, active: true },
    { id: 'spc-3', villaId: 'vil-tirta', name: 'Yoga pavilion', capacity: 24, active: true },
    { id: 'spc-4', villaId: 'vil-karang', name: 'Cliff lawn', capacity: 100, active: true },
    { id: 'spc-5', villaId: 'vil-lumbung', name: 'Pool terrace', capacity: 50, active: true },
  ]
  // The trail starts with what the demo records already went through.
  const trail = (entity: string, list: readonly { code: string; villaId: string; history: { at: string; by: string; label: string; note: string }[] }[]) =>
    list.flatMap((r) => r.history.map((h): Omit<SalesLogEntry, 'id'> => ({ at: h.at, by: h.by, position: SEATS.find((x) => x.name === h.by)?.position ?? 'admin', action: /approved/i.test(h.label) ? 'approve' : /returned|sent back|refused/i.test(h.label) ? 'reject' : /created|drafted/i.test(h.label) ? 'create' : 'status', entity, code: r.code, villaId: r.villaId, outcome: 'success', reason: h.note, summary: `${r.code}: ${h.label}`, changes: [] })))
  const log: SalesLogEntry[] = [...trail('sales-account', accounts), ...trail('sales-opportunity', opportunities), ...trail('sales-group', groups), ...trail('sales-contract', contracts)].sort((a, b) => a.at.localeCompare(b.at)).map((x, i) => ({ ...x, id: `log-${i + 1}` }))
  return {
    seats: SEATS.map((x) => ({ ...x, lastSeenOn: x.position === 'gm' ? d(-4) : d(-1) })),
    permits: {},
    scopes: {},
    log,
    settings: structuredClone(DEFAULT_SALES_SETTINGS),
    accounts, production, activities,
    weekPlans: [{ ownerId: 'seat-budi', week: monday, status: 'submitted', note: '' }, { ownerId: 'seat-maya', week: monday, status: 'approved', note: 'Add one visit to Java Holidays.' }],
    opportunities, groups, spaces,
    holds: [
      { id: 'hold-1', spaceId: 'spc-1', groupId: 'grp-s1', start: at(24, '08:00'), end: at(25, '22:00'), pax: 60 },
      { id: 'hold-2', spaceId: 'spc-1', groupId: 'grp-s3', start: at(-1, '08:00'), end: at(1, '16:00'), pax: 40 },
      { id: 'hold-3', spaceId: 'spc-3', groupId: 'grp-s4', start: at(13, '14:00'), end: at(17, '11:00'), pax: 8 },
      { id: 'hold-4', spaceId: 'spc-5', groupId: 'grp-s5', start: at(38, '15:00'), end: at(38, '23:30'), pax: 45 },
    ],
    contracts, campaigns, reviews,
    actionPlans: [
      { id: 'plan-1', meeting: 'weekly_sales', date: monday, notes: 'Java Holidays sent nothing for three months.', action: 'Visit Java Holidays with the Seminyak offer', picId: 'seat-maya', priority: 'high', villaId: 'vil-lumbung', reference: 'ACC-009', due: d(3), done: null },
      { id: 'plan-2', meeting: 'weekly_revenue', date: addDays(monday, -7), notes: 'Mid-week pick-up at Saka is low.', action: 'Open a mid-week rate for corporate accounts', picId: 'seat-satria', priority: 'normal', villaId: 'vil-saka', reference: '', due: d(-1), done: null },
      { id: 'plan-3', meeting: 'monthly', date: d(-18), notes: 'Reviews mention the dark path in Ubud.', action: 'Add lamps along the garden path', picId: 'seat-kadek', priority: 'normal', villaId: 'vil-tirta', reference: 'REV-005', due: d(-6), done: { note: 'Six lamps installed', on: d(-7) } },
    ],
    schedules: [
      { id: 'sch-1', report: 'Target against actual', frequency: 'weekly', time: '08:00', recipients: 'sales@example.com', villaId: null, format: 'pdf', active: true, runs: [{ at: `${at(-6, '08:00')}:00`, by: 'Daily check', rows: 8, status: 'delivered', note: 'Simulated' }] },
      { id: 'sch-2', report: 'Production', frequency: 'monthly', time: '07:30', recipients: 'gm@example.com, owner@example.com', villaId: 'vil-saka', format: 'csv', active: true, runs: [] },
    ],
    targets,
    alertActions: [],
    master, market, runs, mappings,
    templates,
    mergeRequests: [{ id: 'mrg-1', accountId: 'sac-6', otherId: 'sac-1', reason: 'Same NPWP as PT Bank Sentosa', by: 'Maya Anggraini', at: `${at(-1, '15:20')}:00` }],
    checkedOn: null,
    next: { account: accounts.length + 1, activity: activities.length + 1, opportunity: opportunities.length + 1, group: groups.length + 1, contract: contracts.length + 1, contractId: contracts.length + 1, campaign: campaigns.length + 1, review: reviews.length + 1, hold: 5, plan: 4, schedule: 3, space: 6, seat: 20, rooming: 100, contact: 50, payment: 20, run: 40, mapping: 8, master: 1, merge: 2 },
  }
}
