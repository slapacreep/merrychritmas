// When something is wrong: a black page that says so, quietly, in the visitor's own language.
// Shown if the site cannot answer a page request, or on purpose while work is done (MAINTENANCE = "1" in wrangler.toml).
const WORDS = { "en": "We’re working on a few things and will be up and running shortly.", "ar": "نعمل على بعض الأمور وسنعود للعمل قريبًا.", "bn": "আমরা কিছু বিষয়ে কাজ করছি, খুব শিগগিরই আবার চালু হবে।", "es": "Estamos trabajando en algunas cosas y volveremos muy pronto.", "fr": "Nous travaillons sur quelques points et serons de retour très bientôt.", "hi": "हम कुछ चीज़ों पर काम कर रहे हैं और जल्द ही वापस चालू होंगे।", "id": "Kami sedang mengerjakan beberapa hal dan akan segera kembali.", "pt": "Estamos a trabalhar em algumas coisas e voltaremos em breve.", "ru": "Мы кое-что улучшаем и скоро снова заработаем.", "tr": "Birkaç şey üzerinde çalışıyoruz ve çok yakında yeniden yayında olacağız.", "ur": "ہم چند چیزوں پر کام کر رہے ہیں اور جلد ہی دوبارہ دستیاب ہوں گے۔", "zh": "我们正在处理一些事项，很快就会恢复。", "de": "Wir arbeiten gerade an ein paar Dingen und sind in Kürze wieder da.", "fa": "در حال کار روی چند مورد هستیم و به‌زودی بازمی‌گردیم.", "he": "אנחנו עובדים על כמה דברים ונחזור לפעול בקרוב.", "it": "Stiamo lavorando ad alcune cose e torneremo presto.", "ja": "ただいま調整中です。まもなく再開いたします。", "ko": "몇 가지를 손보고 있으며 곧 다시 열겠습니다.", "nl": "We werken aan een paar dingen en zijn zo weer bereikbaar.", "pl": "Pracujemy nad kilkoma rzeczami i wkrótce wrócimy.", "sw": "Tunashughulikia mambo machache na tutarudi hivi punde.", "ta": "சில விஷயங்களைச் சரிசெய்து வருகிறோம்; விரைவில் மீண்டும் இயங்குவோம்.", "th": "เรากำลังปรับปรุงบางอย่าง และจะกลับมาให้บริการในไม่ช้า", "vi": "Chúng tôi đang hoàn thiện một vài điều và sẽ sớm hoạt động trở lại." };
const RTL = ['ar', 'fa', 'he', 'ur'];
export function downLang(request) {
  const want = String((request && request.headers.get('accept-language')) || '').toLowerCase().split(',').map(p => p.trim().split(';')[0].split('-')[0]);
  return want.find(l => WORDS[l]) || 'en';
}
export function downPage(request) {
  const l = downLang(request), dir = RTL.includes(l) ? 'rtl' : 'ltr';
  const body = '<!doctype html><html lang="' + l + '" dir="' + dir + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Always Yours,</title>' +
    '<style>html,body{height:100%;margin:0;background:#0b0b0d;color:#f4ecd8}body{display:flex;align-items:center;justify-content:center;font:500 1.25rem/1.5 Georgia,"Times New Roman",serif;text-align:center}p{max-width:22em;margin:0;padding:24px}</style></head>' +
    '<body><p>' + WORDS[l] + '</p></body></html>';
  return new Response(body, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'retry-after': '120', 'cache-control': 'no-store' } });
}
