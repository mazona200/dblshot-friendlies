import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getSettings, lateBy } from "./data";
import { cairoDate, cairoHour, fmtDuration, toT } from "./time";

/** Short, original lines of encouragement. One per person per day, so it changes daily. */
const LINES = [
  "Small steps still move you forward. Today only needs your next one.",
  "You don't have to have it all figured out to make today a good day.",
  "Be kind to yourself today. You're doing better than you think.",
  "Hard days end too. Take it one task at a time.",
  "Your work matters here, and so do you.",
  "Progress over perfection. Just start, and the rest follows.",
  "A deep breath, a good coffee, and you've got this.",
  "If today feels heavy, ask for help. That's what a team is for.",
  "Every good thing you make today starts with showing up. You did.",
  "Focus on what you can control, and let the rest wait.",
  "Today is a fresh page. Write something you'll be proud of.",
  "You bring something to this team nobody else does.",
  "Slow progress is still progress.",
  "Celebrate the small wins today. They add up.",
  "Rough morning? It can still turn into a great day.",
  "Do your best, and let that be enough.",
  "Your ideas count. Share them today.",
  "One thing at a time. You'll get there.",
  "Mistakes mean you're trying. Keep going.",
  "Be the reason someone on the team smiles today.",
  "You don't need to feel ready to do something brave.",
  "You've handled hard days before, and you can handle this one.",
  "Take a short break when you need it. A clear head does better work.",
  "Great work is built from ordinary days like this one.",
  "Take a moment to notice how far you've come.",
  "Aim for done, not perfect.",
  "A little kindness today goes a long way, starting with yourself.",
  "Whatever today brings, you're not facing it alone.",
  "Your effort is seen, even on the quiet days.",
  "Today is a good day to learn one new thing.",
];

/** "45 دقيقة", "ساعة و10 دقايق", "ساعتين", "3 ساعات و5 دقايق" — for the Arabic roasts. */
export function arDuration(min: number) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  const hours = h === 0 ? "" : h === 1 ? "ساعة" : h === 2 ? "ساعتين" : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  const mins = m === 0 ? "" : m === 1 ? "دقيقة" : m === 2 ? "دقيقتين" : m <= 10 ? `${m} دقايق` : `${m} دقيقة`;
  return [hours, mins].filter(Boolean).join(" و") || "دقيقة";
}

/** Egyptian Arabic roasts for a late first punch, harder the later they are. {late} becomes how late they are. */
const ROASTS = {
  // under 30 minutes
  bit: [
    "متأخر {late}. المنبه عمل اللي عليه، إنت اللي عامل نفسك مش سامع 😴",
    "{late} تأخير؟ ده إنت لو رايح فرحك هتوصل بعد العروسة 💍",
    "متأخر {late}. حتى الزرعة اللي في المكتب وصلت قبلك، وهي مبتمشيش 🪴",
    "{late} تأخير. القهوة اتعملت وبردت وإنت لسه بتدور على الشراب التاني ☕",
    "متأخر {late}. السنوز كسبك تاني النهارده؟ النتيجة بقت 30 - صفر ⏰",
    "{late} تأخير. إيه يا باشا، إنت فاكر الشغل بيبدأ لما حضرتك توصل؟ 🙄",
    "متأخر {late}. قول إنها الزحمة، يلا قولها، إحنا مستنيين 🚗",
    "{late} تأخير. الأسانسير نفسه بيقولك يا ريت كنت طلعت على السلم 🛗",
    "متأخر {late}. مكنش فاضل غير إنك تيجي بالبيجامة 🩳",
    "{late} تأخير. إنت بتصحى ولا بتتفاوض مع السرير كل يوم؟ 🛏️",
    "متأخر {late}. مدير الوقت بتاعك محتاج يتنقل قسم تاني ⌛",
    "{late} تأخير. مش مشكلة، إحنا متعودين نبدأ من غيرك 🤷",
    "متأخر {late}. أوبر قالك 3 دقايق وإنت صدقته؟ 🚕",
    "{late} تأخير. التكييف اشتغل والنور اتفتح والواي فاي اتصل، فاضل إنت بس 💡",
    "متأخر {late}. الفطار في الطريق كان يستاهل؟ قول الحق 🥪",
    "{late} تأخير. لو كنت بتجري زي ما بتتأخر كنت كسبت ماراثون 🏃",
    "متأخر {late}. ساعتك ماشية بتوقيت جرينتش ولا إيه؟ 🌍",
    "{late} تأخير. اللي بيصحى بدري بياخد الكرسي اللي جنب الشباك، وإنت خدت اللي جنب الحمام 🚪",
    "متأخر {late}. حتى الواتساب كان عامل لك سين وإنت لسه نايم 📱",
    "{late} تأخير. صغيرة، بس هنفتكرهالك 📝",
    "متأخر {late}. لو الالتزام بيتباع في الصيدلية كنا جبنالك علبة 💊",
    "{late} تأخير. بتيجي متأخر كأنك نجم الشركة، وإنت آخرك كومبارس 🎭",
    "متأخر {late}. كل يوم نفس الحجة، غيّر السكريبت على الأقل 📄",
    "{late} تأخير. إحنا مش مستغربين، إحنا بس زهقنا 😮‍💨",
    "متأخر {late}. لو الشغل بيتقاس بالأعذار كنت بقيت مدير من زمان 📊",
    "{late} تأخير. المنبه بتاعك محتاج دعم نفسي من كتر ما بتطنشه 🧠",
    "متأخر {late}. إنت من النوع اللي بيقول «أنا تحت» وهو لسه بيستحمى 🚿",
    "{late} تأخير. لو التأخير رياضة كنت مثلت مصر في الأوليمبياد 🥇",
    "متأخر {late}. حلو إنك جيت، كنا لسه بنقول الشغل ماشي كويس من غيرك 👌",
    "{late} تأخير. الكلام ده هيتحسب من المرتب، بس كمل يا بطل 💸",
    "متأخر {late}. إنت كده بتقول للشركة «أنا مش فارق معايا» بس بأدب 🫡",
    "{late} تأخير. حتى أعذارك بقت متأخرة ومش مقنعة 🥱",
    "متأخر {late}. الناس بتبني مستقبلها وإنت لسه بتدور على مفاتيح البيت 🔑",
    "{late} تأخير. كان نفسنا نتفاجئ، بس إنت عمرك ما خيبت ظننا 😒",
    "متأخر {late}. إنت مش محتاج منبه، إنت محتاج معجزة 🙏",
    "{late} تأخير. صدقني محدش لاحظ غيابك، وده أسوأ من إنهم يلاحظوا 👻",
    "متأخر {late}. لو كان الحضور بالمزاج كنت أخدت إجازة مفتوحة 🗓️",
    "{late} تأخير. إنت آخر واحد بيوصل وأول واحد بيسأل الغدا إمتى 🍔",
    "متأخر {late}. كل يوم بتثبت إن الكسل موهبة مش عادة 🎖️",
    "{late} تأخير. البانش بتاعك بقى أشهر من شغلك 📸",
  ],
  // 30 to 90 minutes
  late: [
    "متأخر {late}!! الناس شربت القهوة واتكلمت على الكل وخلصت نص الشغل، وإنت لسه داخل 😤",
    "{late} تأخير. الزحمة مبتاخدش {late}، السرير هو اللي بياخدهم 🛌",
    "متأخر {late}. كنا خلاص هنعمل بلاغ تغيب ونعلق صورتك على باب المكتب 🚨",
    "{late} تأخير. لو التأخير وظيفة كنت أخدت موظف الشهر من زمان 🏆",
    "متأخر {late}. الكرسي بتاعك قدم شكوى إنه اتساب لوحده 🪑",
    "{late} تأخير. إنت جاي من الشيخ زايد ولا من أسوان بالحمار؟ 🫏",
    "متأخر {late}. الميتنج خلص وخدنا قرارات مصيرية من غيرك، وبصراحة كانت أحسن 😌",
    "{late} تأخير. ده مش تأخير، ده فيلم وثائقي عن رحلة الصحيان 🎥",
    "متأخر {late}. في الوقت ده كان ممكن تخلص حلقتين من مسلسل وتيجي برضه متأخر 📺",
    "{late} تأخير. الأمن سألنا إنت مين، قلناله كان بيشتغل هنا زمان 👮",
    "متأخر {late}. المترو بيتأخر آه، بس مش للدرجة دي يا حبيبي 🚇",
    "{late} تأخير. إحنا شكينا إنك اتخطفت، بس محدش هيدفع فيك فدية 💰",
    "متأخر {late}. الإيميلات اللي مستنياك بقت أكتر من متابعينك 📧",
    "{late} تأخير. لو بتشتغل في الإسعاف كان المريض خف لوحده 🚑",
    "متأخر {late}. إنت عارف إن البانش مبيتعملش بالتمني؟ 🤞",
    "{late} تأخير. نومك ده عايز يتدرس في الجامعات 🎓",
    "متأخر {late}. تقريبًا كده الشمس استأذنت منك قبل ما تطلع ☀️",
    "{late} تأخير. HR فتحت ملف باسمك وكاتبين عليه \"لغز\" 🗂️",
    "متأخر {late}. الدليفري بيوصل أسرع منك وهو بيوزع على المنطقة كلها 🛵",
    "{late} تأخير. لو جيت متأخر كمان شوية كنا هنقولك أهلًا بيك في الشركة 🤝",
    "متأخر {late}. إنت مش موظف، إنت زائر بيعدي يسلم وبس 🧳",
    "{late} تأخير. كنا محتاجينك في حاجة مهمة الصبح، بس خلاص اتحلت من غيرك زي العادة 🙃",
    "متأخر {late}. إنت بتيجي الشغل ولا الشغل اللي بيروحلك؟ 🏠",
    "{late} تأخير. الوقت ده كله ومش قادر تصحى؟ ده الدب في البيات الشتوي أنشط منك 🐻",
    "متأخر {late}. مرتبك بيوصل في ميعاده كل شهر، اتعلم منه شوية 🏦",
    "{late} تأخير. حضرتك بتشتغل هنا ولا بتعمل لنا زيارات مفاجئة؟ 🎁",
    "متأخر {late}. لو ده آخر يوم ليك في الشركة كان هيبقى منطقي أكتر 🗃️",
    "{late} تأخير. الكل كان بيشتغل وإنت كنت في حلم إنك بتشتغل 💭",
    "متأخر {late}. حتى الواي فاي زهق ونسي جهازك 📶",
    "{late} تأخير. التأخير ده محتاج يتشال من الإجازات السنوية على طول 📆",
    "متأخر {late}. إنت مش بتيجي الشغل، إنت بتعمل حضور رمزي عشان المرتب 🪪",
    "{late} تأخير. الشركة بتدفعلك على 8 ساعات وإنت بتسلم 6 وبتطلب تقييم ممتاز 🤡",
    "متأخر {late}. لو الكسل له نقابة كنت إنت النقيب 🏛️",
    "{late} تأخير. إحنا بقينا نحسب الشغل بالأيام اللي إنت مش فيها، وطلع إنتاجنا أعلى 📊",
    "متأخر {late}. حتى البوت اللي بيبعتلك الرسالة دي زهق منك 🤖",
    "{late} تأخير. لو كنت سهم في البورصة كان زمانا بعناك من بدري 📉",
    "متأخر {late}. إنت مش متأخر عن الشغل بس، إنت متأخر في حياتك كلها 🐢",
    "{late} تأخير. فيه ناس بتحلم بوظيفتك وإنت مش قادر تصحالها ⏰",
    "متأخر {late}. الإنتاجية بتاعتك عاملة زي الواي فاي في المترو، بتيجي وتروح 📶",
    "{late} تأخير. احنا مش بنستناك، احنا بنستنى اليوم اللي هتبطل فيه تتأخر، وشكله مش جاي 🙂",
  ],
  // over 90 minutes
  very: [
    "متأخر {late}. صباح الخير يا ريس، ولا نقول مساء الخير خلاص؟ 👑",
    "{late} تأخير. فيه ناس سافرت دبي ورجعت في الوقت ده ✈️",
    "متأخر {late}. إحنا كنا بدأنا نلم فلوس لحفلة الوداع بتاعتك 🎂",
    "{late} تأخير. ده بانش إن ولا ظهور شرف؟ 🎬",
    "متأخر {late}. الشمس طلعت واشتغلت وبدأت تفكر تروح، وبعدين حضرتك شرفت 🌇",
    "{late} تأخير. طب ما كنت كملت نوم، ولا افتكرت المرتب؟ 💸",
    "متأخر {late}. إنت جاي تشتغل ولا جاي تتغدى معانا؟ 🍽️",
    "{late} تأخير. إحنا قربنا نعمل بانش أوت وإنت لسه بتعمل بانش إن 🔁",
    "متأخر {late}. ده مش تأخير، ده شيفت تاني خالص 🌙",
    "{late} تأخير. المكتب كان بيفكر يأجر كرسيك لحد تاني 🪑",
    "متأخر {late}. تاريخ الشركة هيكتب إن في اليوم ده حضرتك شرفت المكتب متأخر {late} بس 📜",
    "{late} تأخير. اللي دخل معاك الشغل امبارح خد ترقية النهارده 📈",
    "متأخر {late}. حتى عم الأمن خلص شيفته وروح وإنت لسه جاي 🔑",
    "{late} تأخير. إحنا كنا هنبلغ إنك مفقود بس قلنا نستنى أسبوع الأول 🔎",
    "متأخر {late}. لو الشركة دي مسلسل، إنت الضيف اللي بيظهر في الحلقة الأخيرة 📺",
    "{late} تأخير. صحيت إمتى بالظبط؟ ولا لسه صاحي دلوقتي؟ 🥱",
    "متأخر {late}. حضرتك عامل الدوام بتاعك على توقيت أمريكا 🇺🇸",
    "{late} تأخير. كان ممكن تبعت رسالة صوتية بدل ما تيجي، كانت هتوصل أسرع 🎤",
    "متأخر {late}. ده لو كنت ماشي من البيت كنت وصلت من بدري 🚶",
    "{late} تأخير. يا ترى جاي تشتغل ولا جاي تقول باي؟ 👋",
    "متأخر {late}. إنت مش متأخر، إنت قررت تشتغل نص يوم ومقلتش لحد 🫠",
    "{late} تأخير. الشركة دي مش فندق، تيجي وقت ما تحب وتمشي وقت ما تحب 🏨",
    "متأخر {late}. لو كل الموظفين زيك كانت الشركة قفلت من سنة 🔒",
    "{late} تأخير. جاي تاخد المرتب ولا جاي تشتغل عشانه؟ 💰",
    "متأخر {late}. الحاجة الوحيدة اللي بتيجي في ميعادها عندك هي الإجازة 🏖️",
    "{late} تأخير. إحنا كنا هنعلن عن وظيفتك على لينكدإن 💼",
    "متأخر {late}. ده مش تأخير، ده استقالة بالتقسيط 📉",
    "{late} تأخير. يومك بدأ لما يوم الناس قرب يخلص، مبروك يا عبقري 🧠",
    "متأخر {late}. لو الشغل كان بيحاسب بالساعة كنت إنت اللي دافع للشركة 🧾",
    "{late} تأخير. HR مش هتزعقلك، HR هتبعتلك إيميل، وده أوحش 📩",
    "متأخر {late}. إنت محتاج تقرر: يا تشتغل هنا، يا تبقى ضيف شرف بمرتب 🎟️",
    "{late} تأخير. لو التأخير بيتخصم بجد كان زمانك بتدفع للشركة بدل ما تقبض 💳",
    "متأخر {late}. حتى اللي اتطرد الشهر اللي فات كان بيجي بدري عنك 🚪",
    "{late} تأخير. الشركة مش جمعية خيرية، إحنا بنشغل ناس مش بنكفلهم 🏢",
    "متأخر {late}. إنت الإثبات العلمي إن الواحد ممكن ياخد مرتب من غير ما يكون موجود 🧪",
    "{late} تأخير. الناس عملت شغل يوم كامل، وإنت عملت بانش. برافو 👏",
    "متأخر {late}. لو الشركة دي فريق كورة، إنت الاحتياطي اللي محدش بيفتكر إنه موجود ⚽",
    "{late} تأخير. إنت مش متأخر عن ميعادك، إنت متأخر عن السنة كلها 📅",
    "متأخر {late}. ده مش دوام، ده تمثيل على الدوام 🎭",
    "{late} تأخير. احتمال كبير المرة الجاية تلاقي الكارت بتاعك مبيفتحش الباب 🚫",
  ],
};

const pick = (userId: number, day: string) => {
  let h = userId * 2654435761;
  for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return Math.abs(h);
};

/** The punch-in message: a warm hello, a gentle word if they're late, and the line of the day. */
export async function punchInMessage(userId: number, name: string | null | undefined, opts: { home?: boolean } = {}): Promise<string> {
  const now = new Date();
  const today = cairoDate(now);
  const hour = cairoHour(now);
  const first = (name ?? "").trim().split(/\s+/)[0];
  const you = first ? `, ${first[0].toUpperCase()}${first.slice(1)}` : "";
  const hello = hour < 12 ? `Good morning${you} ☀️` : hour < 17 ? `Good afternoon${you} 👋` : `Good evening${you} 🌙`;

  // Only the first punch of the day counts as arriving.
  const db = await getDb();
  const todays = await db.select({ id: schema.punches.id }).from(schema.punches).where(and(eq(schema.punches.userId, userId), eq(schema.punches.workDate, today)));
  const firstOfDay = todays.length <= 1;
  const s = await getSettings();
  const [me] = await db.select({ schedule: schema.users.schedule }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  const lateMin = firstOfDay ? lateBy(now, s, me) : 0;
  const sunday = new Date(toT(today)).getUTCDay() === 0;

  const where = opts.home ? "You're in from home." : "You're in.";
  const h = pick(userId, today);
  if (lateMin > 0) {
    const set = lateMin < 30 ? ROASTS.bit : lateMin <= 90 ? ROASTS.late : ROASTS.very;
    // Rotates daily, and people late on the same day get different roasts (7 and 40 share no factor).
    const dayNum = Math.floor(toT(today) / 86_400_000);
    const roast = set[(dayNum + userId * 7) % set.length].replaceAll("{late}", arDuration(lateMin));
    return `${hello} ${where}\n${roast}`;
  }
  const start = !firstOfDay ? "Welcome back." : sunday ? "Welcome to a new week." : "";
  return [hello, where, start, LINES[h % LINES.length]].filter(Boolean).join(" ");
}
