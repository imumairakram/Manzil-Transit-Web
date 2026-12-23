export type LandmarkCategory =
  | 'hospital'
  | 'university'
  | 'mall'
  | 'station'
  | 'other';

export interface Landmark {
  id: string;
  name: string;
  nameUr: string;
  aliases: string[];
  category: LandmarkCategory;
  /** Must contain only real stop slugs present in the Manzil stops collection. */
  stopSlugs: string[];
  /** Only entries with verified: true are shown to end users. */
  verified: boolean;
}

/**
 * Curated list of well-known Karachi landmarks mapped to existing DB stop slugs.
 * Every entry starts as `verified: false` until reviewed and approved.
 */
export const KARACHI_LANDMARKS: Landmark[] = [
  // ---- Hospitals (10) ----
  {
    id: 'jinnah-hospital',
    name: 'Jinnah Hospital (JPMC)',
    nameUr: 'جناح اسپتال',
    aliases: ['JPMC', 'Jinnah Hospital', 'Jinnah Postgraduate Medical Centre', 'Jinnah'],
    category: 'hospital',
    stopSlugs: ['jinnah-hospital'],
    verified: false
  },
  {
    id: 'aga-khan-hospital',
    name: 'Aga Khan University Hospital',
    nameUr: 'آغا خان اسپتال',
    aliases: ['AKU', 'AKUH', 'Aga Khan', 'Aga Khan Hospital'],
    category: 'hospital',
    stopSlugs: ['aga-khan-hospital'],
    verified: false
  },
  {
    id: 'liaquat-national-hospital',
    name: 'Liaquat National Hospital',
    nameUr: 'لیاقت نیشنل اسپتال',
    aliases: ['LNH', 'Liaquat National'],
    category: 'hospital',
    stopSlugs: ['liaquat-national-hospital'],
    verified: false
  },
  {
    id: 'indus-hospital',
    name: 'Indus Hospital',
    nameUr: 'انڈس اسپتال',
    aliases: ['Indus Hospital Korangi', 'Indus'],
    category: 'hospital',
    stopSlugs: ['indus-hospital'],
    verified: false
  },
  {
    id: 'civil-hospital',
    name: 'Civil Hospital Karachi',
    nameUr: 'سول اسپتال کراچی',
    aliases: ['CHK', 'Civil Hospital', 'Civil', 'Dr Ruth Pfau Hospital'],
    category: 'hospital',
    stopSlugs: ['civil-hospital'],
    verified: false
  },
  {
    id: 'ziauddin-hospital-north-nazimabad',
    name: 'Ziauddin Hospital (North Nazimabad)',
    nameUr: 'ضیاء الدین اسپتال (نارتھ ناظم آباد)',
    aliases: ['Ziauddin North Nazimabad', 'Ziauddin Hospital'],
    category: 'hospital',
    stopSlugs: ['ziauddin-hospital'],
    verified: false
  },
  {
    id: 'ziauddin-hospital-clifton',
    name: 'Ziauddin Hospital (Clifton)',
    nameUr: 'ضیاء الدین اسپتال (کلفٹن)',
    aliases: ['Ziauddin Clifton', 'Clifton Ziauddin Hospital'],
    category: 'hospital',
    stopSlugs: ['clifton-ziauddin-hospital'],
    verified: false
  },
  {
    id: 'south-city-hospital',
    name: 'South City Hospital',
    nameUr: 'ساؤتھ سٹی اسپتال',
    aliases: ['South City'],
    category: 'hospital',
    stopSlugs: ['south-city-hospital'],
    verified: false
  },
  {
    id: 'national-medical-center',
    name: 'National Medical Centre (NMC)',
    nameUr: 'نیشنل میڈیکل سینٹر',
    aliases: ['NMC', 'National Medical Center'],
    category: 'hospital',
    stopSlugs: ['national-medical-center'],
    verified: false
  },
  {
    id: 'darul-sehat-hospital',
    name: 'Darul Sehat Hospital',
    nameUr: 'دارالصحت اسپتال',
    aliases: ['Darul Sehat'],
    category: 'hospital',
    stopSlugs: ['darul-sehat-hospital'],
    verified: false
  },
  {
    id: 'cmh-malir-cantt',
    name: 'CMH Malir Cantt',
    nameUr: 'سی ایم ایچ ملیر کینٹ',
    aliases: ['CMH', 'Combined Military Hospital'],
    category: 'hospital',
    stopSlugs: ['cmh-malir-cantt'],
    verified: false
  },

  // ---- Universities (8) ----
  {
    id: 'karachi-university',
    name: 'University of Karachi',
    nameUr: 'جامعہ کراچی',
    aliases: ['KU', 'Karachi University', 'UoK', 'Jamia Karachi'],
    category: 'university',
    stopSlugs: ['karachi-university'],
    verified: false
  },
  {
    id: 'ned-university',
    name: 'NED University',
    nameUr: 'این ای ڈی یونیورسٹی',
    aliases: ['NED', 'NEDUET'],
    category: 'university',
    stopSlugs: ['ned-university'],
    verified: false
  },
  {
    id: 'fast-university',
    name: 'FAST-NUCES Karachi',
    nameUr: 'فاسٹ یونیورسٹی',
    aliases: ['FAST', 'FAST University', 'NUCES'],
    category: 'university',
    stopSlugs: ['fast-university'],
    verified: false
  },
  {
    id: 'bahria-university',
    name: 'Bahria University',
    nameUr: 'بحریہ یونیورسٹی',
    aliases: ['Bahria', 'BUKC'],
    category: 'university',
    stopSlugs: ['bahria-university'],
    verified: false
  },
  {
    id: 'dow-ojha-campus',
    name: 'Dow University Ojha Campus',
    nameUr: 'ڈاؤ یونیورسٹی اوجھا کیمپس',
    aliases: ['Ojha', 'Dow Ojha'],
    category: 'university',
    stopSlugs: ['dow-ojha-campus'],
    verified: false
  },
  {
    id: 'dawood-engineering-university',
    name: 'Dawood University (DUET)',
    nameUr: 'داؤد انجینئرنگ یونیورسٹی',
    aliases: ['DUET', 'Dawood Engineering', 'Dawood University'],
    category: 'university',
    stopSlugs: ['dawood-engineering-university'],
    verified: false
  },
  {
    id: 'urdu-college',
    name: 'Federal Urdu University (Abdul Haq Campus)',
    nameUr: 'وفاقی اردو یونیورسٹی (عبدالحق کیمپس)',
    aliases: ['Urdu College', 'Abdul Haq Campus'],
    category: 'university',
    stopSlugs: ['urdu-college'],
    verified: false
  },
  {
    id: 'jinnah-university-for-women',
    name: 'Jinnah University for Women',
    nameUr: 'جناح یونیورسٹی',
    aliases: ['JUW', 'Jinnah University'],
    category: 'university',
    stopSlugs: ['jinnah-university-station'],
    verified: false
  },

  // ---- Malls & Markets (5) ----
  {
    id: 'lucky-one-mall',
    name: 'Lucky One Mall',
    nameUr: 'لکی ون مال',
    aliases: ['Lucky One', 'LuckyOne', 'Lucky 1'],
    category: 'mall',
    stopSlugs: ['lucky-one-mall'],
    verified: false
  },
  {
    id: 'dolmen-mall-clifton',
    name: 'Dolmen Mall Clifton',
    nameUr: 'ڈولمن مال کلفٹن',
    aliases: ['Dolmen Mall', 'Dolmen Clifton', 'DMC'],
    category: 'mall',
    stopSlugs: ['dolmen-mall-clifton', 'dolmen-mall'],
    verified: false
  },
  {
    id: 'millennium-mall',
    name: 'Millennium Mall',
    nameUr: 'ملینیم مال',
    aliases: ['Millennium', 'Milenium Mall'],
    category: 'mall',
    stopSlugs: ['millennium-mall'],
    verified: false
  },
  {
    id: 'empress-market',
    name: 'Empress Market',
    nameUr: 'ایمپریس مارکیٹ',
    aliases: ['Empress'],
    category: 'other',
    stopSlugs: ['empress-market'],
    verified: false
  },
  {
    id: 'zainab-market',
    name: 'Zainab Market',
    nameUr: 'زینب مارکیٹ',
    aliases: ['Zainab'],
    category: 'other',
    stopSlugs: ['zainab-market'],
    verified: false
  },

  // ---- Stations & Transit Hubs (3) ----
  {
    id: 'cantt-station',
    name: 'Karachi Cantt Station',
    nameUr: 'کینٹ اسٹیشن',
    aliases: ['Cantt Station', 'Cantt Railway', 'Railway Cantt'],
    category: 'station',
    stopSlugs: ['railway-cantt-station'],
    verified: false
  },
  {
    id: 'jinnah-airport',
    name: 'Jinnah International Airport',
    nameUr: 'جناح انٹرنیشنل ایئرپورٹ',
    aliases: ['Airport', 'KHI', 'JIAP', 'Karachi Airport'],
    category: 'station',
    stopSlugs: ['airport'],
    verified: false
  },
  {
    id: 'board-office',
    name: 'Board Office (Matric Board)',
    nameUr: 'بورڈ آفس',
    aliases: ['Matric Board', 'BSEK', 'Board Office'],
    category: 'station',
    stopSlugs: ['board-office', 'board-office-station'],
    verified: false
  },

  // ---- Other Major Landmarks (6) ----
  {
    id: 'national-stadium',
    name: 'National Bank Stadium',
    nameUr: 'نیشنل اسٹیڈیم',
    aliases: ['National Stadium', 'NSK', 'National Cricket Stadium'],
    category: 'other',
    stopSlugs: ['national-stadium', 'national-cricket-stadium'],
    verified: false
  },
  {
    id: 'arts-council',
    name: 'Arts Council of Pakistan',
    nameUr: 'آرٹس کونسل',
    aliases: ['Arts Council', 'ACP'],
    category: 'other',
    stopSlugs: ['arts-council'],
    verified: false
  },
  {
    id: 'frere-hall',
    name: 'Frere Hall',
    nameUr: 'فریئر ہال',
    aliases: ['Frere Hall'],
    category: 'other',
    stopSlugs: ['frere-hall'],
    verified: false
  },
  {
    id: 'safari-park',
    name: 'Safari Park',
    nameUr: 'سفاری پارک',
    aliases: ['Safari'],
    category: 'other',
    stopSlugs: ['safari-park'],
    verified: false
  },
  {
    id: 'askari-park',
    name: 'Askari Park',
    nameUr: 'عسکری پارک',
    aliases: ['Askari'],
    category: 'other',
    stopSlugs: ['askari-park'],
    verified: false
  },
  {
    id: 'sea-view',
    name: 'Clifton Sea View',
    nameUr: 'سی ویو',
    aliases: ['Sea View', 'Seaview', 'Clifton Beach'],
    category: 'other',
    stopSlugs: ['sea-view'],
    verified: false
  }
];
