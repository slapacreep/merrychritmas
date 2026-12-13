# Builds the pages search engines and answer engines read: one per occasion in every language, the English guides,
# and sitemap.xml, robots.txt and llms.txt. Everything is plain HTML, written into the site's public folder.
import sys, os, json, html, shutil
sys.path.insert(0, '/home/claude/i18n'); sys.path.insert(0, os.path.dirname(__file__))
import table as t, words, content as c, faq as F
from strings import LANGS, HREF, NAMES, S
OUT = '/home/claude/nice-list/public'
SITE = 'https://alwaysyours.io'
import datetime
PUBLISHED = '2026-12-07'
TODAY = datetime.date.today().isoformat()
e = html.escape
def tr(key, lang):
    if lang == 'en': return key.split('#')[0]
    return t.R[key][t.ORDER.index(lang)]
BRAND = lambda l: tr('Always Yours,', l)
def home(l): return '/' if l == 'en' else '/%s/' % l
def kurl(l, slug): return home(l) + 'keepsake/%s/' % slug
def iurl(l, slug): return home(l) + 'invitation/%s/' % slug
def app(l, q=''): return '/?' + '&'.join(([] if l == 'en' else ['lg=' + l]) + ([q] if q else [])) if (l != 'en' or q) else '/'
CSS = """*{box-sizing:border-box}body{margin:0;background:#0b0b0d;color:#f4ecd8;font:18px/1.65 Georgia,'Times New Roman','Noto Serif',serif}
.plain{font-family:system-ui,-apple-system,'Segoe UI','Noto Sans',sans-serif}.tall{line-height:2.2}
a{color:#dcc04e}main,header,footer{max-width:680px;margin:0 auto;padding:0 22px}header{padding-top:22px}
.brand{font-style:italic;font-size:1.3rem;text-decoration:none;color:#f4ecd8}h1{font-weight:500;font-size:2.3rem;line-height:1.15;margin:44px 0 6px}
.sub{color:#dcc04e;letter-spacing:.04em;margin:0 0 26px}h2{font-weight:500;font-size:1.35rem;margin:38px 0 8px;color:#dcc04e}
p{margin:0 0 14px}ul,ol{margin:0 0 14px;padding-inline-start:22px}li{margin:0 0 6px}.lines{list-style:none;padding:0}.lines li{font-style:italic;padding:7px 0;border-bottom:1px solid rgba(220,184,114,.18)}
.cta{display:inline-block;margin:26px 0 8px;padding:13px 34px;border:1px solid #dcc04e;border-radius:999px;text-decoration:none;color:#0b0b0d;background:#dcc04e;font-family:system-ui,sans-serif;font-weight:600;font-size:1rem}
.grid{display:flex;flex-wrap:wrap;gap:8px;list-style:none;padding:0}.grid a{display:block;padding:7px 15px;border:1px solid rgba(220,184,114,.4);border-radius:999px;text-decoration:none;font-size:.95rem}
footer{margin-top:60px;padding-bottom:50px;border-top:1px solid rgba(220,184,114,.18);font-size:.9rem;color:#b9b09c}footer p{margin:16px 0 8px}
.answer{font-size:1.15rem}nav.top{display:flex;flex-wrap:wrap;gap:6px 18px;margin-top:10px;font:600 .85rem system-ui,sans-serif}nav.top a{text-decoration:none}nav.crumbs{font:.8rem system-ui,sans-serif;color:#b9b09c;margin-top:14px}nav.crumbs a{color:#b9b09c}table{border-collapse:collapse;width:100%;font:.92rem/1.5 system-ui,sans-serif;margin:0 0 18px}th,td{border:1px solid rgba(220,184,114,.25);padding:8px 10px;text-align:start;vertical-align:top}th{color:#dcc04e;font-weight:600}.answer{font-size:1.15rem}dt{font-weight:600;margin-top:16px}dd{margin:4px 0 0}"""
ICON = '<link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'
def trim(d, n=158):
    d = ' '.join(d.split())
    if len(d) <= n: return d
    cut = d[:n]; k = max(cut.rfind('. '), cut.rfind('。'), cut.rfind('! '))
    if k > 60: return cut[:k + 1]
    return cut[:cut.rfind(' ')].rstrip(',;:') + '…'
def page(path, lang, title, desc, body, alts, ld, crumbs):
    desc = trim(desc)
    """alts: {lang: path} of the same page in other languages (empty for English-only pages)."""
    rtl = lang in ('ar', 'ur'); cls = ('plain ' if lang not in ('en', 'es', 'fr', 'pt', 'id', 'tr') else '') + ('tall' if lang == 'ur' else '')
    links = ''.join('<link rel="alternate" hreflang="%s" href="%s%s">' % (HREF.get(l, l), SITE, p) for l, p in alts.items())
    if alts: links += '<link rel="alternate" hreflang="x-default" href="%s%s">' % (SITE, alts['en'])
    bc = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + p} for i, (n, p) in enumerate(crumbs)]}
    wp = {'@context': 'https://schema.org', '@type': 'WebPage', '@id': SITE + path + '#page', 'url': SITE + path, 'name': title, 'description': desc, 'inLanguage': HREF.get(lang, lang),
          'isPartOf': {'@id': SITE + '/#site'}, 'publisher': {'@id': SITE + '/#org'}, 'datePublished': PUBLISHED, 'dateModified': TODAY, 'primaryImageOfPage': SITE + '/star-black.png',
          'speakable': {'@type': 'SpeakableSpecification', 'cssSelector': ['h1', '.answer']}}
    ld = [wp] + ld
    lds = ''.join('<script type="application/ld+json">%s</script>' % json.dumps(x, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') for x in [bc] + ld)
    foot = '<p>' + ' · '.join('<a href="%s" hreflang="%s" lang="%s">%s</a>' % (alts.get(l, home(l)), HREF.get(l, l), l, NAMES[l]) for l in LANGS) + '</p>'
    if lang == 'en': foot += '<p><a href="/guides/">Guides</a> · <a href="/pricing/">Pricing</a> · <a href="/faq/">FAQ</a> · <a href="/never-forget-a-birthday/">Birthday reminders</a> · <a href="/compare/">Compare</a> · <a href="/">Make a keepsake or an invitation</a></p>'
    foot += '<p>&copy; %s</p>' % e(BRAND(lang))
    doc = ('<!DOCTYPE html>\n<html lang="%s"%s>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>%s</title>\n'
           '<meta name="description" content="%s">\n<link rel="canonical" href="%s%s">\n%s\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="Always Yours,">\n'
           '<meta property="og:title" content="%s">\n<meta property="og:description" content="%s">\n<meta property="og:url" content="%s%s">\n<meta property="og:image" content="%s/star-black.png">\n'
           '<meta property="og:locale" content="%s">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="A black sky with a single gold star: Always Yours,">\n'
           '<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="%s">\n<meta name="twitter:description" content="%s">\n<meta name="twitter:image" content="%s/star-black.png">\n'
           '<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1">\n<meta name="theme-color" content="#0b0b0d">\n%s\n%s\n<style>%s</style>\n</head>\n<body class="%s">\n'
           '<header><a class="brand" href="%s">%s</a>%s%s</header>\n<main>\n%s\n</main>\n<footer>%s</footer>\n</body>\n</html>\n') % (
        HREF.get(lang, lang), ' dir="rtl"' if rtl else '', e(title), e(desc), SITE, path, links, e(title), e(desc), SITE, path, SITE, HREF.get(lang, lang).replace('-', '_'), e(title), e(desc), SITE, ICON, lds, CSS, cls.strip(),
        home(lang), e(BRAND(lang)), NAV if lang == 'en' else '', crumbhtml(crumbs), body, foot)
    d = OUT + path; os.makedirs(d, exist_ok=True); open(d + 'index.html', 'w').write(doc)
    PAGES.append((path, alts))
PAGES = []
def faqhtml(items): return '<h2>Questions people ask</h2><dl>%s</dl>' % ''.join('<dt>%s</dt><dd>%s</dd>' % (e(a), e(b)) for a, b in items)
def faqld(items): return {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': a, 'acceptedAnswer': {'@type': 'Answer', 'text': b}} for a, b in items]}
NAV = '<nav class="top" aria-label="Main"><a href="/guides/">Guides</a><a href="/pricing/">Pricing</a><a href="/faq/">FAQ</a><a href="/never-forget-a-birthday/">Birthday reminders</a><a href="/compare/">Compare</a></nav>'
def crumbhtml(crumbs):
    if len(crumbs) < 2: return ''
    return '<nav class="crumbs" aria-label="Breadcrumb">' + ' › '.join('<a href="%s">%s</a>' % (p, e(n)) if i < len(crumbs) - 1 else e(n) for i, (n, p) in enumerate(crumbs)) + '</nav>'
def howto(l, name):
    return {'@context': 'https://schema.org', '@type': 'HowTo', 'name': name, 'inLanguage': HREF.get(l, l), 'step': [{'@type': 'HowToStep', 'position': i + 1, 'text': S[k][l]} for i, k in enumerate(['S1', 'S2', 'S3'])]}
def steps(l): return '<h2>%s</h2><ol>%s</ol>' % (e(S['H_HOW'][l]), ''.join('<li>%s</li>' % e(S[k][l]) for k in ['S1', 'S2', 'S3']))
def grid(l, skipk='', skipi=''):
    ks = ''.join('<li><a href="%s">%s</a></li>' % (kurl(l, s), e(tr(n, l))) for s, k, n, g in c.KEEP if s != skipk)
    iv = ''.join('<li><a href="%s">%s</a></li>' % (iurl(l, s), e(tr(n, l))) for s, k, n in c.INV if s != skipi)
    return '<h2>%s</h2><p>%s</p><ul class="grid">%s</ul><p>%s</p><ul class="grid">%s</ul>' % (e(S['H_ALL'][l]), e(tr('Keepsake', l)), ks, e(tr('Invitation', l)), iv)
for old in ['keepsake', 'invitation', 'guides'] + [l for l in LANGS if l != 'en']:
    shutil.rmtree(OUT + '/' + old, ignore_errors=True)
for l in LANGS:
    sep = ' · '
    # each keepsake
    for slug, key, name, greet in c.KEEP:
        occ = tr(name, l); h1 = tr(greet, l); kw = tr('Keepsake', l)
        title = '%s%s%s | %s' % (occ, sep, kw, 'Always Yours,' if l == 'en' else BRAND(l))
        if l == 'en': title = '%s keepsake: a gift they can open for years | Always Yours,' % occ if len(occ) < 12 else '%s keepsake | Always Yours,' % occ
        lines = words.W[key][:8] if l == 'en' else t.WORDS[l][:6]
        desc = (c.WHY_K[slug] if l == 'en' else h1.rstrip('.。') + ('。' if l == 'zh' else '. ') + S['D_K'][l])
        body = '<h1>%s</h1><p class="sub">%s%s%s</p>' % (e(h1), e(occ), sep, e(kw))
        if l == 'en': body += '<p class="answer">%s</p>' % e(c.WHY_K[slug])
        body += '<h2>%s</h2><p>%s</p><a class="cta" href="%s">%s</a>' % (e(S['H_WHAT'][l]), e(S['B_K'][l]), app(l, 'o=' + key), e(S['CTA'][l]))
        body += '<h2>%s</h2><ul class="lines">%s</ul>' % (e(S['H_WORDS'][l]), ''.join('<li>%s</li>' % e(x) for x in lines))
        body += steps(l) + '<a class="cta" href="%s">%s</a>' % (app(l, 'o=' + key), e(S['CTA'][l])) + grid(l, skipk=slug)
        alts = {x: kurl(x, slug) for x in LANGS}
        xf = F.kfaq(occ) if l == 'en' else []
        if xf: body += faqhtml(xf)
        page(kurl(l, slug), l, title, desc[:300], body, alts, [howto(l, title)] + ([faqld(xf)] if xf else []), [(BRAND(l), home(l)), (occ + sep + kw, kurl(l, slug))])
    # each invitation
    for slug, key, name in c.INV:
        kind = tr(name, l); iw = tr('Invitation', l)
        title = ('%s invitation with RSVP | Always Yours,' % kind) if l == 'en' else '%s%s%s | %s' % (kind, sep, iw, BRAND(l))
        desc = (c.WHY_I[slug] + ' ' + S['D_I'][l]) if l == 'en' else kind + ('。' if l == 'zh' else '. ') + S['D_I'][l]
        body = '<h1>%s%s%s</h1><p class="sub">%s</p>' % (e(kind), sep, e(iw), e(tr('An invitation they will never forget.', l)))
        if l == 'en': body += '<p class="answer">%s</p>' % e(c.WHY_I[slug])
        body += '<h2>%s</h2><p>%s</p><a class="cta" href="%s">%s</a>' % (e(S['H_WHAT'][l]), e(S['B_I'][l]), app(l, 'k=' + key), e(S['CTA'][l])) + steps(l) + grid(l, skipi=slug)
        alts = {x: iurl(x, slug) for x in LANGS}
        xf = F.ifaq(kind) if l == 'en' else []
        if xf: body += faqhtml(xf)
        page(iurl(l, slug), l, title, desc[:300], body, alts, [howto(l, title)] + ([faqld(xf)] if xf else []), [(BRAND(l), home(l)), (kind + sep + iw, iurl(l, slug))])
    # the language's own front page (English's is the maker itself, at /)
    if l != 'en':
        tag = tr('A keepsake they can open for years.', l)
        body = '<h1>%s</h1><p class="sub">%s</p><p class="answer">%s</p><p>%s</p><a class="cta" href="%s">%s</a>' % (e(BRAND(l)), e(tag), e(S['B_K'][l]), e(S['B_I'][l]), app(l), e(S['CTA'][l])) + steps(l) + grid(l)
        page(home(l), l, '%s | %s' % (BRAND(l), tag.rstrip('.。')), S['D_K'][l], body, {x: home(x) for x in LANGS}, [], [(BRAND(l), home(l))])
# the English guides: a question, the answer first, lines to borrow, and where to go next
for slug, q, desc, ans, src, tips, faq, (kind, kslug) in c.G:
    lines = words.W[src][:10] if isinstance(src, str) else src
    to = kurl('en', kslug) if kind == 'keepsake' else iurl('en', kslug)
    body = '<h1>%s</h1><p class="answer">%s</p><h2>%s</h2><ul class="lines">%s</ul><h2>Three things that help</h2><ul>%s</ul>' % (
        e(q), e(ans), 'Lines you can use' if isinstance(src, str) else 'An example', ''.join('<li>%s</li>' % e(x) for x in lines), ''.join('<li>%s</li>' % e(x) for x in tips))
    body += '<h2>Questions people ask</h2><dl>%s</dl>' % ''.join('<dt>%s</dt><dd>%s</dd>' % (e(a), e(b)) for a, b in faq)
    body += '<h2>Say it in a way they can keep</h2><p>%s</p><a class="cta" href="%s">See how it works</a>' % (e(S['B_K' if kind == 'keepsake' else 'B_I']['en']), to)
    ld = [{'@context': 'https://schema.org', '@type': 'Article', 'headline': q, 'description': desc, 'inLanguage': 'en', 'datePublished': TODAY, 'dateModified': TODAY, 'mainEntityOfPage': SITE + '/guides/%s/' % slug,
           'author': {'@type': 'Organization', 'name': 'Always Yours,', 'url': SITE + '/'}, 'publisher': {'@type': 'Organization', 'name': 'Always Yours,', 'logo': {'@type': 'ImageObject', 'url': SITE + '/icon-512.png'}}},
          {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': a, 'acceptedAnswer': {'@type': 'Answer', 'text': b}} for a, b in faq]}]
    page('/guides/%s/' % slug, 'en', q + ' | Always Yours,', desc, body, {}, ld, [('Always Yours,', '/'), ('Guides', '/guides/'), (q, '/guides/%s/' % slug)])
body = '<h1>Guides</h1><p class="answer">Short, honest answers on what to write and what to give, for every occasion.</p><ul>%s</ul>' % ''.join('<li><a href="/guides/%s/">%s</a></li>' % (g[0], e(g[1])) for g in c.G) + grid('en')
page('/guides/', 'en', 'Guides: what to write and what to give | Always Yours,', 'Short, honest answers on what to write and what to give, for birthdays, Eid, Diwali, Christmas, apologies, thank-yous and invitations.', body, {}, [], [('Always Yours,', '/'), ('Guides', '/guides/')])

# ---- the pages people ask about directly: price, questions, reminders, and the others ----
def soft(name, offers=None):
    d = {'@context': 'https://schema.org', '@type': 'WebApplication', 'name': 'Always Yours,', 'url': SITE + '/', 'applicationCategory': 'LifestyleApplication', 'operatingSystem': 'Any', 'browserRequirements': 'Requires JavaScript'}
    if offers: d['offers'] = offers
    return d
def offer(n, price, desc): return {'@type': 'Offer', 'name': n, 'price': price, 'priceCurrency': 'GBP', 'description': desc, 'url': SITE + '/pricing/', 'availability': 'https://schema.org/InStock'}
CTA = '<a class="cta" href="/">Make a keepsake</a>'
TOP = [('Always Yours,', '/')]
pricing = ('<h1>Pricing</h1><p class="answer">Always Yours, is free to start. A single card with music, a photo and your voice is £3.99, and the plan for sending all year is £7.99 a month.</p>'
  '<table><tr><th>Option</th><th>Price</th><th>What you get</th></tr>'
  '<tr><td>Free keepsake</td><td>£0</td><td>Your own words behind stars, colours, a link to share. Nothing is stored.</td></tr>'
  '<tr><td>One card</td><td>£3.99, once</td><td>One keepsake with music, a photo and your voice, kept online for the person you send it to.</td></tr>'
  '<tr><td>Plan</td><td>£7.99 a month</td><td>100 sends a year, unlimited updates to what you have sent, My people reminders, invitations with replies.</td></tr>'
  '<tr><td>Larger plans</td><td>From £14.99 a month</td><td>More sends a year for families, teachers and small businesses.</td></tr></table>'
  '<h2>Good to know</h2><ul><li>Opening a keepsake or invitation is always free for the person who receives it, and never limited.</li><li>Updates to a keepsake you have sent are unlimited on a plan.</li>'
  '<li>If a plan ends, the cards already sent keep working.</li><li>What you write is locked, so we cannot read it.</li></ul>' + CTA)
page('/pricing/', 'en', 'Pricing: free to start, £3.99 a card, £7.99 a month | Always Yours,', 'Always Yours, is free to start. One card with music, a photo and your voice is £3.99. The plan is £7.99 a month for 100 sends a year and unlimited updates.', pricing, {}, 
     [soft('Always Yours,', [offer('Free keepsake', '0', 'Your own words behind stars, colours, a link to share.'), offer('One card', '3.99', 'One keepsake with music, a photo and your voice.'), offer('Plan', '7.99', '100 sends a year, unlimited updates, My people reminders and invitations.')]), faqld(F.FAQ[1:2] + F.FAQ[5:7])], TOP + [('Pricing', '/pricing/')])
faqp = '<h1>Frequently asked questions</h1><p class="answer">Short, true answers about making and sending keepsakes and invitations with Always Yours,.</p><dl>%s</dl>' % ''.join('<dt>%s</dt><dd>%s</dd>' % (e(a), e(b)) for a, b in F.FAQ) + CTA
page('/faq/', 'en', 'FAQ: free, private, no app needed | Always Yours,', 'Is it free? Can you read my message? Does the other person need an app? Answers about Always Yours, keepsakes, invitations, reminders and updates.', faqp, {}, [faqld(F.FAQ)], TOP + [('FAQ', '/faq/')])
bd = ('<h1>Never forget a birthday again</h1><p class="answer">Always Yours, keeps your people\'s special dates and reminds you on your phone, so each one has a ready-made greeting waiting. It is part of the £7.99 a month plan.</p>'
  '<h2>How it works</h2><ol><li>Add a person and their date: a birthday, an anniversary, Eid, Diwali, Christmas or anything of your own.</li><li>Set when you want the reminder.</li>'
  '<li>When it arrives, open a greeting that is already written for them, change a line if you like, and send it.</li><li>Next year, update the same keepsake with new stars instead of starting again.</li></ol>'
  '<h2>Good to know</h2><ul><li>Reminders arrive on your phone. On an iPhone, add the site to your Home Screen first.</li><li>Nothing is sent without you: a reminder opens the greeting and you choose to send it.</li>'
  '<li>Ages show on birthdays, so you know which one it is.</li></ul>' + faqhtml(F.FAQ[10:11] + F.FAQ[4:5]) + CTA)
page('/never-forget-a-birthday/', 'en', 'Never forget a birthday: reminders and ready cards | Always Yours,', 'Keep your people\'s birthdays and special dates, get a reminder on your phone, and send a ready-made keepsake. Part of the £7.99 a month plan.', bd, {}, [soft('Always Yours,'), faqld(F.FAQ[10:11] + F.FAQ[4:5])], TOP + [('Birthday reminders', '/never-forget-a-birthday/')])
cp = ('<h1>Always Yours, compared with other card and invitation sites</h1><p class="answer">Paperless Post, Evite and Partiful are known for invitations, and apps like Moonpig and BirthdayAlarm for cards and reminders. Always Yours, puts a keepsake, birthday reminders and invitations in one place, with no app or account for the person receiving them.</p>'
  '<table><tr><th></th><th>Always Yours,</th><th>Paperless Post</th><th>Evite</th><th>Partiful</th></tr>'
  '<tr><th>Known for</th><td>Keepsakes made of stars, plus invitations and birthday reminders</td><td>Designer invitations and cards</td><td>Free invitations with RSVP tracking</td><td>Casual party invitations, no app needed for guests</td></tr>'
  '<tr><th>Pricing</th><td>Free to start, £3.99 a card, £7.99 a month</td><td>Free designs, premium designs paid in coins</td><td>Free basic invitations</td><td>Free</td></tr>'
  '<tr><th>Keeps your people\'s dates and reminds you</th><td>Yes</td><td>Not its focus</td><td>Not its focus</td><td>Not its focus</td></tr></table>'
  '<p>This is based on each service\'s public description in December 2026. Features and prices change, so check each site before you decide.</p>'
  '<h2>When another one fits better</h2><ul><li>You want printed, posted cards: Moonpig and Funky Pigeon.</li><li>You want a hand-designed stationery look for a formal event: Paperless Post.</li><li>You want a big casual party with photo albums: Partiful.</li></ul>'
  '<h2>When Always Yours, fits</h2><ul><li>You want a message they can keep and open again, not one that scrolls away.</li><li>You want to remember everyone\'s dates and have a greeting ready.</li><li>The other person speaks Arabic, Hindi, Urdu, Bengali or another of our languages.</li></ul>' + CTA)
page('/compare/', 'en', 'Always Yours, compared with Paperless Post, Evite and Partiful', 'How Always Yours, compares with Paperless Post, Evite and Partiful for keepsakes, invitations and birthday reminders: price, apps, languages and updates.', cp, {}, [], TOP + [('Compare', '/compare/')])
# sitemap.xml: every page, each with its other languages
sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
def entry(path, alts):
    x = '<url><loc>%s%s</loc><lastmod>%s</lastmod>' % (SITE, path, TODAY)
    for l, p in alts.items(): x += '<xhtml:link rel="alternate" hreflang="%s" href="%s%s"/>' % (HREF.get(l, l), SITE, p)
    if alts: x += '<xhtml:link rel="alternate" hreflang="x-default" href="%s%s"/>' % (SITE, alts['en'])
    return x + '</url>'
sm.append(entry('/', {x: home(x) for x in LANGS}))
sm += [entry(p, a) for p, a in PAGES]
open(OUT + '/sitemap.xml', 'w').write('\n'.join(sm) + '\n</urlset>\n')
BOTS = ['Googlebot', 'Bingbot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot', 'Applebot-Extended', 'DuckDuckBot', 'Amazonbot', 'CCBot', 'Meta-ExternalAgent', 'YouBot', 'cohere-ai']
open(OUT + '/robots.txt', 'w').write('# Everyone is welcome to read the public pages, search engines and AI assistants alike.\n# Private keepsakes (/k/) and the API are never indexed.\n\n' + ''.join('User-agent: %s\nAllow: /\nDisallow: /api/\nDisallow: /k/\nDisallow: /studio/\n\n' % b for b in BOTS) + 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /k/\nDisallow: /studio/\n\nSitemap: %s/sitemap.xml\n' % SITE)
# llms.txt: a plain summary for AI assistants that answer questions
ll = ['# Always Yours,', '', '> Always Yours, (alwaysyours.io) makes digital keepsakes and invitations. A keepsake is a sky of stars made for one person: each star holds a line the sender wrote, music plays, and the recipient can open it again for years. An invitation holds the date, place, map, music and reminders in one link; guests reply with a tap and can ask to be reminded until they do.',
      '', 'Made in minutes in the browser and sent as a link by text, WhatsApp or email. No app or account is needed to open one. Available in English, Arabic, Bengali, Spanish, French, Hindi, Indonesian, Portuguese, Russian, Turkish, Urdu and Chinese.', '',
      '## Keepsakes', ''] + ['- [%s keepsake](%s%s): %s' % (n.split('#')[0], SITE, kurl('en', s), c.WHY_K[s]) for s, k, n, g in c.KEEP] + ['', '## Invitations', ''] + \
     ['- [%s invitation](%s%s): %s' % (n.split('#')[0], SITE, iurl('en', s), c.WHY_I[s]) for s, k, n in c.INV] + ['', '## Guides', ''] + ['- [%s](%s/guides/%s/): %s' % (g[1], SITE, g[0], g[2]) for g in c.G] + \
     ['', '## About', '', '- [Pricing](%s/pricing/): free to start, £3.99 a card, £7.99 a month for 100 sends a year and unlimited updates.' % SITE, '- [FAQ](%s/faq/): privacy, apps, languages, updates and limits.' % SITE, '- [Never forget a birthday](%s/never-forget-a-birthday/): reminders with a ready-made greeting.' % SITE, '- [Compared with other sites](%s/compare/): Paperless Post, Evite and Partiful.' % SITE, '', '## Contact', '', '- WhatsApp or phone: +44 7759 437091', '']
open(OUT + '/llms.txt', 'w').write('\n'.join(ll))
# llms-full.txt: the same, with every answer written out, for assistants that read one file
full = ll + ['', '## Questions and answers', ''] + sum([['### ' + a, b, ''] for a, b in F.FAQ], []) + ['## Pricing', '', 'Free to start. One card with music, a photo and your voice is £3.99. The plan is £7.99 a month for 100 sends a year and unlimited updates. Larger plans from £9.99 a month. Cards already sent keep working if a plan ends.', '']
open(OUT + '/llms-full.txt', 'w').write('\n'.join(full))
print('pages', len(PAGES), 'sitemap entries', len(PAGES) + 1)
