import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  BusinessSettings,
  CommentRule,
  Conversation,
  KnowledgeItem,
  Message,
  PlatformId,
  PlatformIntegration,
} from './types.js';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'mujeeb.db');
export const db = new DatabaseSync(DB_PATH);

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS knowledge_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      content TEXT NOT NULL,
      keywords TEXT NOT NULL DEFAULT '',
      price TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_integrations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 0,
      connected INTEGER NOT NULL DEFAULT 0,
      supports_comments INTEGER NOT NULL DEFAULT 0,
      verify_token TEXT NOT NULL DEFAULT '',
      access_token TEXT NOT NULL DEFAULT '',
      account_id TEXT NOT NULL DEFAULT '',
      webhook_secret TEXT NOT NULL DEFAULT '',
      last_webhook_at TEXT,
      messages_received INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS comment_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'all',
      keywords TEXT NOT NULL DEFAULT '',
      public_reply_template TEXT NOT NULL,
      send_private_dm INTEGER NOT NULL DEFAULT 1,
      ai_private_dm INTEGER NOT NULL DEFAULT 1,
      private_dm_template TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      triggers_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      channel_type TEXT NOT NULL DEFAULT 'dm',
      external_user_id TEXT NOT NULL,
      external_thread_id TEXT,
      customer_name TEXT NOT NULL,
      customer_handle TEXT,
      customer_avatar TEXT,
      status TEXT NOT NULL DEFAULT 'ai_active',
      ai_enabled INTEGER NOT NULL DEFAULT 1,
      handoff_reason TEXT,
      intent TEXT,
      sentiment TEXT DEFAULT 'neutral',
      unread_count INTEGER NOT NULL DEFAULT 0,
      last_message_preview TEXT NOT NULL DEFAULT '',
      last_message_at TEXT NOT NULL,
      post_title TEXT,
      comment_public_reply TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      direction TEXT NOT NULL,
      sender TEXT NOT NULL,
      content TEXT NOT NULL,
      media_type TEXT NOT NULL DEFAULT 'text',
      media_url TEXT,
      media_transcript TEXT,
      is_public_comment_reply INTEGER NOT NULL DEFAULT 0,
      ai_provider TEXT,
      ai_intent TEXT,
      ai_confidence REAL,
      matched_knowledge_ids TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS daily_metrics (
      date TEXT PRIMARY KEY,
      total_messages INTEGER NOT NULL DEFAULT 0,
      ai_replies INTEGER NOT NULL DEFAULT 0,
      human_handoffs INTEGER NOT NULL DEFAULT 0,
      comments_processed INTEGER NOT NULL DEFAULT 0,
      dms_from_comments INTEGER NOT NULL DEFAULT 0,
      avg_response_seconds REAL NOT NULL DEFAULT 2.1
    );

    CREATE TABLE IF NOT EXISTS webhook_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL,
      summary TEXT NOT NULL,
      payload_preview TEXT,
      created_at TEXT NOT NULL
    );
  `);

  seedIfEmpty();
}

const DEFAULT_SETTINGS: BusinessSettings = {
  business_name: 'متجر النور للخدمات والمنتجات',
  business_type: 'نشاط تجاري قابل للتخصيص (نموذج تجريبي)',
  business_description:
    'هذا ملف تعريفي تجريبي يوضح كيف يجاوب مُجيب على الزبائن باللهجة العراقية. تگدر تغيّر الاسم والوصف والمنتجات من الإعدادات والقاعدة المعرفية ليناسب متجرك أو عيادتك أو مطعمك أو شركتك.',
  working_hours: 'يومياً من الساعة 10 صباحاً إلى 11 ليلاً (بتوقيت بغداد)',
  phone: '0770 000 1234',
  location: 'بغداد - الكرادة، قرب ساحة كهرمانة (مع توفر توصيل لجميع المحافظات)',
  ai_provider: 'auto',
  gemini_api_key: '',
  gemini_model: 'gemini-2.5-flash',
  openai_api_key: '',
  openai_model: 'gpt-4o-mini',
  dialect_level: 'warm_iraqi',
  welcome_message:
    'هلا بيك عيوني! نورتنا ✨ شلون أگدر أساعدك اليوم؟ اسألني عن أي منتج أو خدمة أو سعر أو توصيل واني بخدمتك.',
  fallback_message:
    'أكيد عيوني، خليني أحوّل رسالتك للموظف المختص حتى يخدمك بأدق تفاصيل وبأسرع وقت 🤍',
  custom_instructions:
    'تكلم بلهجة عراقية ودودة ومحترمة ومختصرة وواضحة (استخدم كلمات طبيعية مثل: هلا بيك، تدلل، عيوني، أگدر أساعدك، تفضل). لا تبالغ بالمصطلحات الشعبية، وخليك احترافي وتجاري. اعتمد فقط على المعلومات الموجودة في القاعدة المعرفية، ولا تخترع أسعاراً غير مذكورة.',
  handoff_keywords: 'موظف, بشري, مدير, شكوى, تأخير, غلط, مشكلة, مستعجل, إلغاء الطلب, استرجاع فلوس',
  auto_handoff_negative_sentiment: true,
  comment_auto_reply_enabled: true,
  comment_send_dm_enabled: true,
  voice_transcription_enabled: true,
  image_analysis_enabled: true,
};

function isoMinutesAgo(mins: number): string {
  return new Date(Date.now() - mins * 60 * 1000).toISOString();
}

function dateDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function seedIfEmpty(): void {
  const settingsCount = (db.prepare('SELECT COUNT(*) AS count FROM settings').get() as { count: number }).count;
  if (settingsCount === 0) {
    const insertSetting = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
      insertSetting.run(k, JSON.stringify(v));
    }
  }

  const now = new Date().toISOString();

  const integrationsCount = (db.prepare('SELECT COUNT(*) AS count FROM platform_integrations').get() as { count: number }).count;
  if (integrationsCount === 0) {
    const insertPlatform = db.prepare(`
      INSERT INTO platform_integrations
        (id, name, enabled, connected, supports_comments, verify_token, access_token, account_id, webhook_secret, last_webhook_at, messages_received, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const platforms: Array<{
      id: PlatformId;
      name: string;
      enabled: number;
      connected: number;
      comments: number;
      msgs: number;
      lastAt: string | null;
    }> = [
      { id: 'whatsapp', name: 'واتساب للأعمال (WhatsApp)', enabled: 1, connected: 1, comments: 0, msgs: 342, lastAt: isoMinutesAgo(4) },
      { id: 'instagram', name: 'إنستغرام (DM + التعليقات)', enabled: 1, connected: 1, comments: 1, msgs: 518, lastAt: isoMinutesAgo(2) },
      { id: 'facebook', name: 'فيسبوك ماسنجر والتعليقات', enabled: 1, connected: 1, comments: 1, msgs: 289, lastAt: isoMinutesAgo(18) },
      { id: 'telegram', name: 'تيليجرام بوت (Telegram)', enabled: 1, connected: 1, comments: 0, msgs: 164, lastAt: isoMinutesAgo(35) },
      { id: 'tiktok', name: 'تيك توك (رسائل وتعليقات)', enabled: 1, connected: 0, comments: 1, msgs: 93, lastAt: isoMinutesAgo(74) },
    ];

    for (const p of platforms) {
      insertPlatform.run(
        p.id,
        p.name,
        p.enabled,
        p.connected,
        p.comments,
        `mujeeb_${p.id}_verify`,
        '',
        '',
        '',
        p.lastAt,
        p.msgs,
        now
      );
    }
  }

  const kbCount = (db.prepare('SELECT COUNT(*) AS count FROM knowledge_items').get() as { count: number }).count;
  if (kbCount === 0) {
    const insertKb = db.prepare(`
      INSERT INTO knowledge_items (title, category, content, keywords, price, active, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?)
    `);

    const seedKnowledge: Array<[string, string, string, string, string | null]> = [
      [
        'سياسة التوصيل داخل بغداد والمحافظات',
        'delivery',
        'نوفر توصيل سريع لجميع مناطق بغداد خلال 24 ساعة بسعر 5,000 دينار عراقي، ولكل المحافظات خلال 2 إلى 3 أيام عمل بسعر 7,000 دينار عراقي. الدفع عند الاستلام متاح، ويوجد توصيل مجاني للطلبات فوق 75,000 دينار.',
        'توصيل, شحن, دليفري, بغداد, محافظات, البصرة, أربيل, الموصل, النجف, كربلاء, مندوب, يوصل, مجاني',
        '5,000 - 7,000 د.ع',
      ],
      [
        'طرق الدفع المتاحة وتأكيد التحويل',
        'policy',
        'نقبل الدفع عند الاستلام (كاش) وكذلك التحويل الإلكتروني عبر زين كاش (ZainCash) وكي كارد (QiCard) وماستر كارد الرافدين. عند إرسال وصل التحويل عبر المحادثة يتم تحويله لموظف الحسابات لتأكيده فوراً.',
        'دفع, زين كاش, كي كارد, ماستر كارد, تحويل, وصل, كاش, عند الاستلام, دفع الكتروني',
        null,
      ],
      [
        'سياسة الاستبدال والاسترجاع والضمان',
        'policy',
        'الاستبدال متاح خلال 7 أيام من تاريخ الاستلام بشرط أن يكون المنتج بحالته الأصلية ومع التغليف. يوجد ضمان استبدال فوري في حال وجود أي خلل مصنعي أو تلف أثناء التوصيل. فقط أرسل صورة واضحة للمنتج مع رقم الطلب.',
        'استبدال, استرجاع, تبديل, ضمان, كفالة, تالف, خلل, عيب, مرجوع',
        null,
      ],
      [
        'ساعات العمل والعنوان',
        'hours',
        'دوامنا يومياً من الساعة 10 صباحاً حتى 11 ليلاً بما في ذلك أيام العطل. عنواننا: بغداد - الكرادة، قرب ساحة كهرمانة. للتواصل المباشر: 07700001234.',
        'دوام, وقت, ساعات, مفتوح, عنوان, موقع, فرع, وين, الكرادة, بغداد, رقم',
        null,
      ],
      [
        'الباقة الذهبية الشاملة (نموذج منتج/خدمة)',
        'product',
        'الباقة الذهبية تشمل المنتج الأساسي مع ملحقاته الكاملة وضمان سنة كاملة. متوفرة بالألوان: الأسود، الفضي، والزيتوني. سعرها 45,000 دينار عراقي مع عرض خاص عند طلب قطعتين (خصم 10%).',
        'الباقة الذهبية, الذهبية, باقة, عرض, خصم, الوان, اسود, فضي, زيتوني, سعر, بيش',
        '45,000 د.ع',
      ],
      [
        'خدمة الاستشارة والحجز المسبق (نموذج خدمة)',
        'service',
        'يمكنك حجز موعد للاستشارة أو الخدمة يومياً حسب الأوقات المتاحة (صباحي 10-2، مسائي 4-9). رسم الحجز الرمزي 10,000 دينار ويُخصم من قيمة الخدمة عند الحضور. لتثبيت الحجز أرسل الاسم الثلاثي ورقم الهاتف واليوم المناسب.',
        'حجز, موعد, استشارة, تثبيت, صباحي, مسائي, احجز',
        '10,000 د.ع',
      ],
      [
        'السؤال المتكرر: شلون أثبّت طلب؟',
        'faq',
        'لتثبيت طلبك بكل سهولة دز النا: 1) اسم المنتج أو صورته والعدد/اللون، 2) الاسم الكامل، 3) رقم الموبايل، 4) المحافظة والمنطقة وأقرب نقطة دالة. وراح نثبتلك الطلب فوراً ونرسلك رقم المتابعة.',
        'اطلب, تثبيت طلب, اوردر, شراء, اشتري, معلومات الطلب',
        null,
      ],
      [
        'السؤال المتكرر: هل الطلب يتفحّص قبل الاستلام؟',
        'faq',
        'أكيد عيوني! حقك الكامل تفحص الطلب وتطابقه گدام المندوب قبل لا تدفع أي مبلغ، وإذا ما عجبك أو اكو أي ملاحظة تگدر تتواصل ويانا مباشرة.',
        'فحص, افتح, المندوب, معاينة, تجربة, مضمون',
        null,
      ],
    ];

    for (const [title, category, content, keywords, price] of seedKnowledge) {
      insertKb.run(title, category, content, keywords, price, now);
    }
  }

  const rulesCount = (db.prepare('SELECT COUNT(*) AS count FROM comment_rules').get() as { count: number }).count;
  if (rulesCount === 0) {
    const insertRule = db.prepare(`
      INSERT INTO comment_rules
        (name, platform, keywords, public_reply_template, send_private_dm, ai_private_dm, private_dm_template, active, triggers_count, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    insertRule.run(
      'استفسارات السعر (بيش / شكد)',
      'all',
      'سعر, بيش, شكد, بكم, السعر, كم',
      'تدلل عيوني 🤍 دزينالك السعر وكل التفاصيل بالخاص، جيك الرسائل!',
      1,
      1,
      'هلا بيك عيوني بخصوص سؤالك بالتعليقات، هذه كل تفاصيل السعر والتوصيل:',
      148,
      now
    );
    insertRule.run(
      'استفسارات التوفر والتفاصيل',
      'instagram',
      'تفاصيل, متوفر, موجود, الوان, قياسات, طلب',
      'موجود وتدلل ✨ راسلناك بالخاص حتى نوضحلك كل التفاصيل والألوان المتوفرة.',
      1,
      1,
      'نورتنا على إنستغرام! بخصوص استفسارك بالتعليق، المنتج متوفر ونكدر نرتبلك الطلب فوراً.',
      96,
      now
    );
    insertRule.run(
      'أسئلة التوصيل للمحافظات',
      'facebook',
      'توصيل, محافظات, البصرة, أربيل, الموصل, النجف, بغداد',
      'أكيد عدنا توصيل لباب البيت 🚚 دزينالك كلفة ومدة التوصيل بالخاص!',
      1,
      0,
      'هلا بيك عيوني! التوصيل داخل بغداد 5,000 د.ع (خلال 24 ساعة) ولجميع المحافظات 7,000 د.ع (2-3 أيام عمل)، والدفع عند الاستلام وفحص الطلب متاح.',
      64,
      now
    );
    insertRule.run(
      'الرد الذكي العام للتعليقات (تيك توك)',
      'tiktok',
      '',
      'نورتنا يا غالي 🤍 دز النا رسالة عالخاص أو واتساب ونخدمك بكل التفاصيل!',
      1,
      1,
      null,
      41,
      now
    );
  }

  const convCount = (db.prepare('SELECT COUNT(*) AS count FROM conversations').get() as { count: number }).count;
  if (convCount === 0) {
    const insertConv = db.prepare(`
      INSERT INTO conversations
        (platform, channel_type, external_user_id, external_thread_id, customer_name, customer_handle, customer_avatar, status, ai_enabled, handoff_reason, intent, sentiment, unread_count, last_message_preview, last_message_at, post_title, comment_public_reply, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertMsg = db.prepare(`
      INSERT INTO messages
        (conversation_id, direction, sender, content, media_type, media_url, media_transcript, is_public_comment_reply, ai_provider, ai_intent, ai_confidence, matched_knowledge_ids, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // 1. WhatsApp AI Active (Voice note + text)
    const c1 = Number(
      insertConv.run(
        'whatsapp', 'dm', '9647712345678', null, 'أحمد الكعبي', '0771 234 5678', null,
        'ai_active', 1, null, 'استفسار توصيل وسعر', 'positive', 0,
        'أكيد عيوني، التوصيل للبصرة 7,000 دينار ويوصل خلال 2 إلى 3 أيام...', isoMinutesAgo(4), null, null, isoMinutesAgo(25)
      ).lastInsertRowid
    );
    insertMsg.run(c1, 'inbound', 'customer', 'السلام عليكم، شلونكم؟', 'text', null, null, 0, null, null, null, null, isoMinutesAgo(25));
    insertMsg.run(c1, 'outbound', 'ai', 'وعليكم السلام والرحمة! هلا بيك عيوني نورتنا ✨ شلون أگدر أساعدك اليوم؟', 'text', null, null, 0, 'simulator', 'ترحيب', 0.98, '[]', isoMinutesAgo(24));
    insertMsg.run(c1, 'inbound', 'customer', 'رسالة صوتية (0:09)', 'audio', null, 'بلا زحمة اريد اسأل الباقة الذهبية بيش واذا اريد توصيل للبصرة شكد ياخذ وقت؟', 0, null, null, null, null, isoMinutesAgo(5));
    insertMsg.run(
      c1, 'outbound', 'ai',
      'أكيد عيوني! الباقة الذهبية سعرها 45,000 دينار عراقي مع ضمان سنة كاملة (وإذا تطلب قطعتين يصيرلك خصم 10%). بالنسبة للتوصيل للبصرة تكلفته 7,000 دينار ويوصل لباب البيت خلال 2 إلى 3 أيام عمل، وتگدر تفحص الطلب گدام المندوب قبل الدفع. تحب أثبتلك طلب؟',
      'text', null, null, 0, 'simulator', 'استفسار توصيل وسعر', 0.95, '[1,5]', isoMinutesAgo(4)
    );

    // 2. Instagram Comment -> Public reply + Private DM
    const c2 = Number(
      insertConv.run(
        'instagram', 'comment', 'ig_sara_99', 'post_golden_pack', 'سارة العبيدي', '@sara.alobaidi', null,
        'ai_active', 1, null, 'استفسار سعر', 'positive', 1,
        'هلا سارة عيوني! سعر الباقة الذهبية 45,000 د.ع ومتوفرة بالأسود والفضي والزيتوني...', isoMinutesAgo(2),
        'منشور: الباقة الذهبية الشاملة مع ضمان سنة',
        'تدللين عيوني 🤍 دزينالج السعر وكل التفاصيل بالخاص، جيكي الرسائل!',
        isoMinutesAgo(3)
      ).lastInsertRowid
    );
    insertMsg.run(c2, 'inbound', 'customer', 'بيش السعر وأكو توصيل للكرادة؟', 'text', null, null, 0, null, null, null, null, isoMinutesAgo(3));
    insertMsg.run(c2, 'outbound', 'ai', 'تدللين عيوني 🤍 دزينالج السعر وكل التفاصيل بالخاص، جيكي الرسائل!', 'text', null, null, 1, 'simulator', 'استفسار سعر', 0.96, '[1,5]', isoMinutesAgo(2));
    insertMsg.run(
      c2, 'outbound', 'ai',
      'هلا سارة عيوني! سعر الباقة الذهبية 45,000 د.ع ومتوفرة بالأسود والفضي والزيتوني. والتوصيل داخل بغداد (ومن ضمنها الكرادة) 5,000 د.ع ويوصل خلال 24 ساعة. إذا تحبين تثبتين الطلب دزي الاسم والرقم والعنوان وتدللين ✨',
      'text', null, null, 0, 'simulator', 'استفسار سعر', 0.96, '[1,5]', isoMinutesAgo(2)
    );

    // 3. WhatsApp Human Handoff (Payment Receipt Image!)
    const c3 = Number(
      insertConv.run(
        'whatsapp', 'dm', '9647809876543', null, 'مصطفى الجنابي', '0780 987 6543', null,
        'human_handoff', 0, 'تم رصد وصل تحويل مالي (زين كاش) يحتاج تأكيد الموظف', 'تأكيد دفع', 'neutral', 2,
        'وصلتني صورة وصل التحويل عيوني! حوّلت محادثتك فوراً لموظف الحسابات...', isoMinutesAgo(8), null, null, isoMinutesAgo(40)
      ).lastInsertRowid
    );
    insertMsg.run(c3, 'inbound', 'customer', 'أخوية حولت المبلغ على زين كاش وهذا الوصل، ياريت تأكدولي الطلب', 'image', 'demo://receipt-zaincash', 'وصل تحويل زين كاش بقيمة 50,000 دينار عراقي - رقم العملية ZC-88412', 0, null, null, null, null, isoMinutesAgo(9));
    insertMsg.run(
      c3, 'outbound', 'ai',
      'وصلتني صورة وصل التحويل عيوني! مشكور على التزامك 🙏 حوّلت محادثتك فوراً لموظف الحسابات حتى يطابق العملية ويثبتلك الطلب بأسرع وقت.',
      'text', null, null, 0, 'simulator', 'تأكيد دفع', 0.94, '[2]', isoMinutesAgo(8)
    );

    // 4. Facebook Messenger Human Handoff (Complaint / Negative sentiment)
    const c4 = Number(
      insertConv.run(
        'facebook', 'dm', 'fb_ali_hassan', null, 'علي حسن', 'Ali Hassan', null,
        'human_handoff', 0, 'رصد شكوى / تأخير طلب ومشاعر سلبية - يتطلب متابعة بشرية', 'شكوى وتأخير', 'negative', 1,
        'أعتذر منك كلش يا غالي على هذا التأخير! حقك علينا، هسه حوّلت موضوعك للموظف المختص...', isoMinutesAgo(18), null, null, isoMinutesAgo(30)
      ).lastInsertRowid
    );
    insertMsg.run(c4, 'inbound', 'customer', 'صار 4 أيام طالب والأوردر لحد هسه ما وصل والمندوب ما يرد! أريد أحجي ويا موظف', 'text', null, null, 0, null, null, null, null, isoMinutesAgo(19));
    insertMsg.run(
      c4, 'outbound', 'ai',
      'أعتذر منك كلش يا غالي على هذا التأخير! حقك علينا، هسه حوّلت محادثتك فوراً للموظف المختص وراح يتابعلك المندوب ويرجعلك برد سريع. ممكن تدزلنا رقم الطلب أو رقم الموبايل إذا مو مثبت؟',
      'text', null, null, 0, 'simulator', 'شكوى وتأخير', 0.97, '[1]', isoMinutesAgo(18)
    );

    // 5. Telegram AI Active (Booking / Working hours)
    const c5 = Number(
      insertConv.run(
        'telegram', 'dm', 'tg_noor_84', null, 'نور الهدى', '@noor_alhuda', null,
        'ai_active', 1, null, 'حجز موعد', 'positive', 0,
        'هلا نور عيوني! دوامنا يومياً من 10 الصبح لحد 11 بالليل...', isoMinutesAgo(35), null, null, isoMinutesAgo(48)
      ).lastInsertRowid
    );
    insertMsg.run(c5, 'inbound', 'customer', 'السلام عليكم، وين مكانكم وشلون احجز موعد مسائي؟', 'text', null, null, 0, null, null, null, null, isoMinutesAgo(36));
    insertMsg.run(
      c5, 'outbound', 'ai',
      'هلا نور عيوني! دوامنا يومياً من 10 الصبح لحد 11 بالليل ومكاننا: بغداد - الكرادة، قرب ساحة كهرمانة. بالنسبة للحجز المسائي متاح من الساعة 4 لحد 9، ورسم الحجز الرمزي 10,000 د.ع يُخصم من قيمة الخدمة. لتثبيت الحجز دزيلنا الاسم الثلاثي ورقم الموبايل واليوم المناسب وتدللين 🤍',
      'text', null, null, 0, 'simulator', 'حجز موعد', 0.93, '[4,6]', isoMinutesAgo(35)
    );

    // 6. TikTok Comment -> Public reply + DM
    const c6 = Number(
      insertConv.run(
        'tiktok', 'comment', 'tt_hussain_iq', 'video_unboxing_01', 'حسين العراقي', '@hussain.iq9', null,
        'ai_active', 1, null, 'استفسار فحص', 'neutral', 0,
        'أكيد يا غالي! حقك الكامل تفحص الطلب وتطابقه گدام المندوب...', isoMinutesAgo(74),
        'فيديو: تجربة فتح صندوق الباقة الذهبية',
        'نورتنا يا غالي 🤍 دز النا رسالة عالخاص أو واتساب ونخدمك بكل التفاصيل!',
        isoMinutesAgo(76)
      ).lastInsertRowid
    );
    insertMsg.run(c6, 'inbound', 'customer', 'مضمون؟ أگدر أفحص قبل لا أدفع؟', 'text', null, null, 0, null, null, null, null, isoMinutesAgo(76));
    insertMsg.run(c6, 'outbound', 'ai', 'نورتنا يا غالي 🤍 دز النا رسالة عالخاص أو واتساب ونخدمك بكل التفاصيل!', 'text', null, null, 1, 'simulator', 'استفسار فحص', 0.91, '[8]', isoMinutesAgo(75));
    insertMsg.run(
      c6, 'outbound', 'ai',
      'أكيد يا غالي! حقك الكامل تفحص الطلب وتطابقه گدام المندوب قبل لا تدفع أي مبلغ، وعدنا ضمان استبدال فوري لأي خلل مصنعي خلال 7 أيام.',
      'text', null, null, 0, 'simulator', 'استفسار فحص', 0.91, '[3,8]', isoMinutesAgo(74)
    );

    // 7. Instagram DM Product Image Inquiry (Resolved)
    const c7 = Number(
      insertConv.run(
        'instagram', 'dm', 'ig_zainab_art', null, 'زينب جاسم', '@zainab.jasim', null,
        'resolved', 1, null, 'استفسار منتج بالصورة', 'positive', 0,
        'مشكورين كلش خوش تعامل سريع ❤️', isoMinutesAgo(140), null, null, isoMinutesAgo(190)
      ).lastInsertRowid
    );
    insertMsg.run(c7, 'inbound', 'customer', 'هذا الموديل متوفر باللون الزيتوني؟', 'image', 'demo://product-olive', 'صورة منتج: الباقة الذهبية - اللون الزيتوني', 0, null, null, null, null, isoMinutesAgo(180));
    insertMsg.run(c7, 'outbound', 'ai', 'هلا زينب عيوني! إي نعم متوفر اللون الزيتوني والأسود والفضي بسعر 45,000 د.ع مع ضمان سنة كاملة ✨', 'text', null, null, 0, 'simulator', 'استفسار منتج بالصورة', 0.92, '[5]', isoMinutesAgo(179));
    insertMsg.run(c7, 'inbound', 'customer', 'مشكورين كلش خوش تعامل سريع ❤️', 'text', null, null, 0, null, null, null, null, isoMinutesAgo(140));
  }

  const metricsCount = (db.prepare('SELECT COUNT(*) AS count FROM daily_metrics').get() as { count: number }).count;
  if (metricsCount === 0) {
    const insertMetric = db.prepare(`
      INSERT INTO daily_metrics
        (date, total_messages, ai_replies, human_handoffs, comments_processed, dms_from_comments, avg_response_seconds)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const seedDays = [
      { ago: 6, total: 142, ai: 126, handoff: 16, comments: 34, dms: 31, avg: 2.4 },
      { ago: 5, total: 168, ai: 149, handoff: 19, comments: 41, dms: 38, avg: 2.1 },
      { ago: 4, total: 195, ai: 175, handoff: 20, comments: 52, dms: 48, avg: 1.9 },
      { ago: 3, total: 224, ai: 201, handoff: 23, comments: 63, dms: 59, avg: 1.8 },
      { ago: 2, total: 186, ai: 169, handoff: 17, comments: 47, dms: 44, avg: 1.7 },
      { ago: 1, total: 248, ai: 225, handoff: 23, comments: 71, dms: 66, avg: 1.6 },
      { ago: 0, total: 243, ai: 220, handoff: 23, comments: 68, dms: 63, avg: 1.5 },
    ];

    for (const d of seedDays) {
      insertMetric.run(dateDaysAgo(d.ago), d.total, d.ai, d.handoff, d.comments, d.dms, d.avg);
    }
  }

  const logsCount = (db.prepare('SELECT COUNT(*) AS count FROM webhook_logs').get() as { count: number }).count;
  if (logsCount === 0) {
    const insertLog = db.prepare(`
      INSERT INTO webhook_logs (platform, event_type, status, summary, payload_preview, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertLog.run('instagram', 'comment', 'processed', 'تعليق جديد من @sara.alobaidi → رد عام + رسالة خاصة', '{"field":"comments","text":"بيش السعر وأكو توصيل للكرادة؟"}', isoMinutesAgo(2));
    insertLog.run('whatsapp', 'audio_message', 'processed', 'رسالة صوتية من أحمد الكعبي → تفريغ صوتي + رد ذكي', '{"type":"audio","duration":9}', isoMinutesAgo(4));
    insertLog.run('whatsapp', 'image_message', 'handoff', 'صورة وصل تحويل من مصطفى الجنابي → تحويل لموظف الحسابات', '{"type":"image","caption":"وصل زين كاش"}', isoMinutesAgo(8));
    insertLog.run('facebook', 'message', 'handoff', 'شكوى تأخير طلب من Ali Hassan → إيقاف الرد الآلي وتنبيه الموظف', '{"sender":"fb_ali_hassan","intent":"complaint"}', isoMinutesAgo(18));
    insertLog.run('telegram', 'message', 'processed', 'استفسار حجز موعد من @noor_alhuda → رد تلقائي', '{"chat":{"username":"noor_alhuda"}}', isoMinutesAgo(35));
  }
}

// Helper getters / setters
export function getSettings(): BusinessSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
  const result = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
  for (const row of rows) {
    try {
      result[row.key] = JSON.parse(row.value);
    } catch {
      result[row.key] = row.value;
    }
  }
  return result as unknown as BusinessSettings;
}

export function updateSettings(partial: Partial<BusinessSettings>): BusinessSettings {
  const upsert = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  for (const [k, v] of Object.entries(partial)) {
    if (k in DEFAULT_SETTINGS && v !== undefined) {
      upsert.run(k, JSON.stringify(v));
    }
  }
  return getSettings();
}

export function listKnowledge(): KnowledgeItem[] {
  const rows = db.prepare('SELECT * FROM knowledge_items ORDER BY updated_at DESC, id DESC').all();
  return rows.map((r) => ({
    ...(r as unknown as KnowledgeItem),
    active: Boolean(r.active),
  }));
}

export function listIntegrations(): PlatformIntegration[] {
  const rows = db.prepare('SELECT * FROM platform_integrations ORDER BY rowid ASC').all();
  return rows.map((r) => ({
    ...(r as unknown as PlatformIntegration),
    enabled: Boolean(r.enabled),
    connected: Boolean(r.connected),
    supports_comments: Boolean(r.supports_comments),
  }));
}

export function listCommentRules(): CommentRule[] {
  const rows = db.prepare('SELECT * FROM comment_rules ORDER BY id DESC').all();
  return rows.map((r) => ({
    ...(r as unknown as CommentRule),
    send_private_dm: Boolean(r.send_private_dm),
    ai_private_dm: Boolean(r.ai_private_dm),
    active: Boolean(r.active),
  }));
}

export function listConversations(): Conversation[] {
  const rows = db.prepare('SELECT * FROM conversations ORDER BY last_message_at DESC, id DESC').all();
  return rows.map((r) => ({
    ...(r as unknown as Conversation),
    ai_enabled: Boolean(r.ai_enabled),
  }));
}

export function getMessages(conversationId: number): Message[] {
  const rows = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC').all(conversationId);
  return rows.map((r) => ({
    ...(r as unknown as Message),
    is_public_comment_reply: Boolean(r.is_public_comment_reply),
  }));
}

export function bumpDailyMetric(fields: {
  total?: number;
  ai?: number;
  handoff?: number;
  comments?: number;
  dmsFromComments?: number;
}): void {
  const today = new Date().toISOString().slice(0, 10);
  const existing = db.prepare('SELECT date FROM daily_metrics WHERE date = ?').get(today);
  if (!existing) {
    db.prepare(`
      INSERT INTO daily_metrics (date, total_messages, ai_replies, human_handoffs, comments_processed, dms_from_comments, avg_response_seconds)
      VALUES (?, 0, 0, 0, 0, 0, 1.6)
    `).run(today);
  }
  db.prepare(`
    UPDATE daily_metrics
    SET total_messages = total_messages + ?,
        ai_replies = ai_replies + ?,
        human_handoffs = human_handoffs + ?,
        comments_processed = comments_processed + ?,
        dms_from_comments = dms_from_comments + ?
    WHERE date = ?
  `).run(
    fields.total ?? 0,
    fields.ai ?? 0,
    fields.handoff ?? 0,
    fields.comments ?? 0,
    fields.dmsFromComments ?? 0,
    today
  );
}

export function addWebhookLog(
  platform: string,
  eventType: string,
  status: string,
  summary: string,
  payloadPreview?: string
): void {
  db.prepare(`
    INSERT INTO webhook_logs (platform, event_type, status, summary, payload_preview, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(platform, eventType, status, summary, payloadPreview ? payloadPreview.slice(0, 400) : null, new Date().toISOString());
}
