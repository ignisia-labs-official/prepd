from pathlib import Path


def patch(path, pairs):
    p = Path(path)
    s = p.read_text(encoding='utf-8')
    for old, new, count in pairs:
        got = s.count(old)
        if got != count:
            raise SystemExit(f'{path}: expected {count} match(es), found {got} for {old[:80]!r}')
        s = s.replace(old, new)
    p.write_text(s, encoding='utf-8')


app_pairs = [
    ('fill="#ff4d3d"', 'fill="var(--acc)"', 2),
    ("cols = ['#ff4d3d', '#2fb36b', '#ff9f43', '#ffd23f', '#d6336c'];", "cols = ['var(--acc)'];", 1),
    ('background:${cols[i % 5]};', 'background:${cols[i % cols.length]};', 1),
    ("const THEME_COL = { peach: '#ff9f43', cream: '#fff3f0', ember: '#d6336c', sunset: '#ff8a5b', ocean: '#2f80ed', forest: '#3fae6b' };",
     "const THEME_COL = { peach: '#b83c0b', cream: '#855600', ember: '#ff8a4c', sunset: '#6d28d9', ocean: '#0369a1', forest: '#1b6f37' };", 1),
    ('padding:.6rem .75rem;background:#fff"><div style="font-size:.7rem;color:var(--mute);text-transform:uppercase;letter-spacing:.06em">Week plan</div><b style="font-size:.95rem;letter-spacing:-.02em">your week</b>',
     'padding:.6rem .75rem;background:var(--card)"><div style="font-size:.7rem;color:var(--mute);text-transform:uppercase;letter-spacing:.06em">Week plan</div><b style="font-size:.95rem;letter-spacing:-.02em">your week</b>', 1),
    ("color:${gold ? '#d9a400' : '#2f8f6b'}", "color:${gold ? '#d9a400' : 'var(--ok)'}", 1),
    ('style="display:block;background:#fff;margin-bottom:.6rem"', 'style="display:block;background:var(--card);margin-bottom:.6rem"', 1),
    ('style="display:block;background:#fff"><div style="font-size:.7rem;color:var(--mute);text-transform:uppercase;letter-spacing:.06em">Week plan</div><b style="font-size:1.05rem;letter-spacing:-.02em">make an account',
     'style="display:block;background:var(--card)"><div style="font-size:.7rem;color:var(--mute);text-transform:uppercase;letter-spacing:.06em">Week plan</div><b style="font-size:1.05rem;letter-spacing:-.02em">make an account', 1),
]

menu_pairs = [
    ('.ddm{position:fixed;z-index:90;background:#fff;border:2px solid var(--line);box-shadow:0 12px 32px rgba(120,20,15,.2);',
     '.ddm{position:fixed;z-index:90;background:var(--card);border:2px solid var(--line);box-shadow:0 12px 32px var(--sh);', 1),
]

help_pairs = [
    ('#hp{background:var(--acc);color:#fff;box-shadow:0 3px 0 rgba(160,30,20,.25)}', '#hp{background:var(--acc);color:var(--onAcc);box-shadow:0 3px 0 var(--sh)}', 1),
    ('.wd.t{border-color:#ffd0ca;box-shadow:0 3px 0 #ffd0ca}',
     '.wd.t{border-color:color-mix(in srgb,var(--acc) 45%,var(--line));box-shadow:0 3px 0 color-mix(in srgb,var(--acc) 45%,var(--line))}', 1),
    ('background:color-mix(in srgb,var(--c) 10%,white)', 'background:color-mix(in srgb,var(--c) 10%,var(--card))', 1),
]

ui_pairs = [
    ('.sk{border-radius:1.4rem;margin-bottom:.6rem;background:linear-gradient(90deg,#f6eceb,#fff4f2,#f6eceb);',
     '.sk{border-radius:1.4rem;margin-bottom:.6rem;background:linear-gradient(90deg,var(--line),color-mix(in srgb,var(--line) 40%,var(--card)),var(--line));', 1),
]

index_pairs = [
    ('html .ddm{background:var(--card)!important;box-shadow:0 12px 32px var(--sh)!important}\n', '', 1),
    ('html #hp{color:var(--onAcc)!important;box-shadow:0 3px 0 var(--sh)!important}\n', '', 1),
    ('html .wd.t{border-color:color-mix(in srgb,var(--acc) 45%,var(--line))!important;box-shadow:0 3px 0 color-mix(in srgb,var(--acc) 45%,var(--line))!important}\n', '', 1),
    ('html .wm{background:color-mix(in srgb,var(--c) 10%,var(--card))!important}\n', '', 1),
    ('html .sk{background:linear-gradient(90deg,var(--line),color-mix(in srgb,var(--line) 40%,var(--card)),var(--line))!important}\n', '', 1),
    ('[style*="background:#fff"]{background:var(--card)!important}\n', '', 1),
    ('.leaf:not(.gold){color:var(--ok)!important}\n', '', 1),
    ('.bp{background:var(--acc)!important}\n', '', 1),
    ('[data-invtheme="peach"] i{background:#b83c0b!important}\n[data-invtheme="cream"] i{background:#855600!important}\n[data-invtheme="ember"] i{background:#ff8a4c!important}\n[data-invtheme="sunset"] i{background:#6d28d9!important}\n[data-invtheme="ocean"] i{background:#0369a1!important}\n[data-invtheme="forest"] i{background:#1b6f37!important}\n', '', 1),
]

patch('app.js', app_pairs)
patch('menu.js', menu_pairs)
patch('help.js', help_pairs)
patch('ui.js', ui_pairs)
patch('index.html', index_pairs)
print('Theme JS cleanup applied to app.js, menu.js, help.js, ui.js and index.html.')
