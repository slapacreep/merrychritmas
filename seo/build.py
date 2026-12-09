# Builds the pages search engines and answer engines read: one per occasion in every language, the English guides,
# and sitemap.xml, robots.txt and llms.txt. Everything is plain HTML, written into the site's public folder.
import sys, os, json, html, shutil
sys.path.insert(0, '/home/claude/i18n'); sys.path.insert(0, os.path.dirname(__file__))
import table as t, words, content as c
from strings import LANGS, HREF, NAMES, S
OUT = '/home/claude/nice-list/public'
SITE = 'https://alwaysyours.io'
TODAY = '2026-12-07'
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
.answer{font-size:1.15rem}dt{font-weight:600;margin-top:16px}dd{margin:4px 0 0}"""
ICON = '<link rel="icon" href="/icon-192.png"><link rel="apple-touch-icon" href="/apple-touch-icon.png">'
def page(path, lang, title, desc, body, alts, ld, crumbs):
    """alts: {lang: path} of the same page in other languages (empty for English-only pages)."""
    rtl = lang in ('ar', 'ur'); cls = ('plain ' if lang not in ('en', 'es', 'fr', 'pt', 'id', 'tr') else '') + ('tall' if lang == 'ur' else '')
    links = ''.join('<link rel="alternate" hreflang="%s" href="%s%s">' % (HREF.get(l, l), SITE, p) for l, p in alts.items())
    if alts: links += '<link rel="alternate" hreflang="x-default" href="%s%s">' % (SITE, alts['en'])
    bc = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': SITE + p} for i, (n, p) in enumerate(crumbs)]}
    lds = ''.join('<script type="application/ld+json">%s</script>' % json.dumps(x, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/') for x in [bc] + ld)
    foot = '<p>' + ' · '.join('<a href="%s" hreflang="%s" lang="%s">%s</a>' % (alts.get(l, home(l)), HREF.get(l, l), l, NAMES[l]) for l in LANGS) + '</p>'
    if lang == 'en': foot += '<p><a href="/guides/">Guides</a> · <a href="/">Make a keepsake or an invitation</a></p>'
    foot += '<p>&copy; %s</p>' % e(BRAND(lang))
    doc = ('<!DOCTYPE html>\n<html lang="%s"%s>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>%s</title>\n'
           '<meta name="description" content="%s">\n<link rel="canonical" href="%s%s">\n%s\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="Always Yours,">\n'
           '<meta property="og:title" content="%s">\n<meta property="og:description" content="%s">\n<meta property="og:url" content="%s%s">\n<meta property="og:image" content="%s/star-black.png">\n'
           '<meta property="og:locale" content="%s">\n<meta name="twitter:card" content="summary_large_image">\n%s\n%s\n<style>%s</style>\n</head>\n<body class="%s">\n'
           '<header><a class="brand" href="%s">%s</a></header>\n<main>\n%s\n</main>\n<footer>%s</footer>\n</body>\n</html>\n') % (
        HREF.get(lang, lang), ' dir="rtl"' if rtl else '', e(title), e(desc), SITE, path, links, e(title), e(desc), SITE, path, SITE, HREF.get(lang, lang).replace('-', '_'), ICON, lds, CSS, cls.strip(),
        home(lang), e(BRAND(lang)), body, foot)
    d = OUT + path; os.makedirs(d, exist_ok=True); open(d + 'index.html', 'w').write(doc)
    PAGES.append((path, alts))
PAGES = []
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
        page(kurl(l, slug), l, title, desc[:300], body, alts, [howto(l, title)], [(BRAND(l), home(l)), (occ + sep + kw, kurl(l, slug))])
    # each invitation
    for slug, key, name in c.INV:
        kind = tr(name, l); iw = tr('Invitation', l)
        title = ('%s invitation with RSVP | Always Yours,' % kind) if l == 'en' else '%s%s%s | %s' % (kind, sep, iw, BRAND(l))
        desc = (c.WHY_I[slug] + ' ' + S['D_I'][l]) if l == 'en' else kind + ('。' if l == 'zh' else '. ') + S['D_I'][l]
        body = '<h1>%s%s%s</h1><p class="sub">%s</p>' % (e(kind), sep, e(iw), e(tr('An invitation they will never forget.', l)))
        if l == 'en': body += '<p class="answer">%s</p>' % e(c.WHY_I[slug])
        body += '<h2>%s</h2><p>%s</p><a class="cta" href="%s">%s</a>' % (e(S['H_WHAT'][l]), e(S['B_I'][l]), app(l, 'k=' + key), e(S['CTA'][l])) + steps(l) + grid(l, skipi=slug)
        alts = {x: iurl(x, slug) for x in LANGS}
        page(iurl(l, slug), l, title, desc[:300], body, alts, [howto(l, title)], [(BRAND(l), home(l)), (kind + sep + iw, iurl(l, slug))])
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
open(OUT + '/robots.txt', 'w').write('# Everyone is welcome to read the public pages, search engines and AI assistants alike.\nUser-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /k/\nDisallow: /studio/\n\nSitemap: %s/sitemap.xml\n' % SITE)
# llms.txt: a plain summary for AI assistants that answer questions
ll = ['# Always Yours,', '', '> Always Yours, (alwaysyours.io) makes digital keepsakes and invitations. A keepsake is a sky of stars made for one person: each star holds a line the sender wrote, music plays, and the recipient can open it again for years. An invitation holds the date, place, map, music and reminders in one link; guests reply with a tap and can ask to be reminded until they do.',
      '', 'Made in minutes in the browser and sent as a link by text, WhatsApp or email. No app or account is needed to open one. Available in English, Arabic, Bengali, Spanish, French, Hindi, Indonesian, Portuguese, Russian, Turkish, Urdu and Chinese.', '',
      '## Keepsakes', ''] + ['- [%s keepsake](%s%s): %s' % (n.split('#')[0], SITE, kurl('en', s), c.WHY_K[s]) for s, k, n, g in c.KEEP] + ['', '## Invitations', ''] + \
     ['- [%s invitation](%s%s): %s' % (n.split('#')[0], SITE, iurl('en', s), c.WHY_I[s]) for s, k, n in c.INV] + ['', '## Guides', ''] + ['- [%s](%s/guides/%s/): %s' % (g[1], SITE, g[0], g[2]) for g in c.G] + \
     ['', '## Contact', '', '- WhatsApp or phone: +44 7759 437091', '']
open(OUT + '/llms.txt', 'w').write('\n'.join(ll))
print('pages', len(PAGES), 'sitemap entries', len(PAGES) + 1)
