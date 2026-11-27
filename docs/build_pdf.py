# -*- coding: utf-8 -*-
"""生成「开发提示词记录」打印版 HTML，并用 Edge 无头模式导出 PDF。"""
import os, re, subprocess, shutil, html as htmlmod

BASE = r'C:\Users\彭佳韵\Doubao\chats\2026-11-27\new-chat-1\专注陪伴型学习机器人'
MD = os.path.join(BASE, 'docs', '开发提示词记录.md')
HTML = os.path.join(BASE, 'docs', '_prompts_print.html')
PDF = os.path.join(BASE, 'docs', '开发提示词记录.pdf')
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'


def inline(t):
    t = htmlmod.escape(t)
    t = re.sub(r'`(.+?)`', r'<code>\1</code>', t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', t)
    return t


def md2html(lines):
    out, i, in_table = [], 0, False
    while i < len(lines):
        line = lines[i].rstrip()
        s = line.strip()
        if not s:
            i += 1
            continue
        if s == '---':
            out.append('<hr>')
            i += 1
            continue
        if s.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                cells = [c.strip() for c in lines[i].strip().strip('|').split('|')]
                if not re.match(r'^[-: ]+$', cells[0] or 'x'):
                    rows.append(cells)
                i += 1
            t = ['<table>']
            for r, cells in enumerate(rows):
                tag = 'th' if r == 0 else 'td'
                t.append('<tr>' + ''.join(f'<{tag}>{inline(c)}</{tag}>' for c in cells) + '</tr>')
            t.append('</table>')
            out.append('\n'.join(t))
            continue
        if s.startswith('### '):
            out.append(f'<h3>{inline(s[4:])}</h3>')
        elif s.startswith('## '):
            out.append(f'<h2>{inline(s[3:])}</h2>')
        elif s.startswith('# '):
            out.append(f'<h1>{inline(s[2:])}</h1>')
        elif s.startswith('> '):
            out.append(f'<blockquote>{inline(s[2:])}</blockquote>')
        elif re.match(r'^\s*([-*]|\d+\.)\s+', line):
            out.append(f'<p class="li">{inline(s)}</p>')
        else:
            out.append(f'<p>{inline(s)}</p>')
        i += 1
    return '\n'.join(out)


CSS = """
@page { size: A4; margin: 18mm 16mm 16mm 16mm; }
* { box-sizing: border-box; }
body { font-family: "Microsoft YaHei", "PingFang SC", sans-serif; color:#2E3A37;
       font-size:10.5pt; line-height:1.85; margin:0; }
h1 { font-size:19pt; margin:0 0 14pt; letter-spacing:.5px; }
h1::after { content:""; display:block; width:46px; height:3px; background:#58857E;
            margin-top:9pt; border-radius:2px; }
h2 { font-size:13pt; color:#3F6F68; margin:20pt 0 8pt; padding-left:9pt;
     border-left:3px solid #7FA6A0; }
h3 { font-size:11pt; margin:13pt 0 5pt; }
p { margin:4pt 0 8pt; text-align:justify; }
p.li { margin:3pt 0 3pt 14pt; }
blockquote { margin:8pt 0 10pt; padding:10pt 12pt; background:#FBF8F1;
             border-left:3px solid #D9BFA6; border-radius:3px; color:#3C4A46; }
blockquote::before { content:"原文"; display:block; font-size:8pt; color:#A08A6C;
             letter-spacing:1px; margin-bottom:3pt; }
strong { color:#24403A; }
code { font-family: Consolas, "Microsoft YaHei", monospace; color:#3F6F68;
       background:#F1EFE8; padding:0 2pt; border-radius:2pt; }
table { width:100%; border-collapse:collapse; margin:6pt 0 12pt; font-size:9.5pt; }
th { background:#58857E; color:#fff; font-weight:600; text-align:left;
     padding:6pt 7pt; }
td { padding:5pt 7pt; border-bottom:1px solid #E7E3D9; vertical-align:top; }
tr:nth-child(even) td { background:#F8F6F1; }
hr { border:0; border-top:1px solid #E7E3D9; margin:14pt 0; }
"""


def main():
    with open(MD, encoding='utf-8') as f:
        lines = f.read().splitlines()
    body = md2html(lines)
    doc = f'<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' \
          f'<title>开发提示词记录</title><style>{CSS}</style></head><body>{body}</body></html>'
    with open(HTML, 'w', encoding='utf-8') as f:
        f.write(doc)

    tmp = os.path.join(os.environ.get('TEMP', '.'), 'edge_pdf_profile')
    cmd = [EDGE, '--headless=new', '--disable-gpu', '--no-sandbox',
           f'--user-data-dir={tmp}', '--no-pdf-header-footer',
           f'--print-to-pdf={PDF}', 'file:///' + HTML.replace('\\', '/')]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    print('edge exit:', r.returncode)
    if r.stderr:
        print(r.stderr[-800:])
    if os.path.exists(PDF):
        print('pdf:', PDF, os.path.getsize(PDF))
    else:
        print('pdf missing')


if __name__ == '__main__':
    main()
