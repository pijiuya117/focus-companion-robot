# -*- coding: utf-8 -*-
"""把 docs/项目说明文档.md 生成规范的 Word 文档（A4，中文排版）。"""
import os, re
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

BASE = r'C:\Users\彭佳韵\Doubao\chats\2026-11-27\new-chat-1\专注陪伴型学习机器人'
SRC = os.path.join(BASE, 'docs', '项目说明文档.md')
OUT = os.path.join(BASE, 'docs', '项目说明文档_专注陪伴型学习机器人.docx')

INK = RGBColor(0x2E, 0x3A, 0x37)
ACCENT = RGBColor(0x3F, 0x6F, 0x68)
MUTED = RGBColor(0x7C, 0x8A, 0x85)


def set_run(run, size=10.5, bold=False, color=INK, font='微软雅黑'):
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = font
    run._element.rPr.rFonts.set(qn('w:eastAsia'), font)


def clear_inline(text):
    return re.sub(r'\*\*(.+?)\*\*', r'\1', text)


def add_rich(par, text, size=10.5, color=INK):
    """支持 **加粗** 的行内解析（去掉 Markdown 反引号）。"""
    text = text.replace('`', '')
    pos = 0
    for m in re.finditer(r'\*\*(.+?)\*\*', text):
        if m.start() > pos:
            set_run(par.add_run(text[pos:m.start()]), size, False, color)
        set_run(par.add_run(m.group(1)), size, True, color)
        pos = m.end()
    if pos < len(text):
        set_run(par.add_run(text[pos:]), size, False, color)


def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hexcolor)
    tcPr.append(shd)


def build():
    with open(SRC, encoding='utf-8') as f:
        lines = f.read().splitlines()

    doc = Document()
    sec = doc.sections[0]
    sec.page_height, sec.page_width = Cm(29.7), Cm(21.0)
    sec.top_margin = sec.bottom_margin = Cm(2.2)
    sec.left_margin = sec.right_margin = Cm(2.4)

    normal = doc.styles['Normal']
    normal.font.name = '微软雅黑'
    normal.font.size = Pt(10.5)
    normal.element.rPr.rFonts.set(qn('w:eastAsia'), '微软雅黑')

    i = 0
    while i < len(lines):
        raw = lines[i]
        line = raw.strip()

        if not line:
            i += 1
            continue

        if line == '---':
            i += 1
            continue

        # 表格
        if line.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                cells = [c.strip() for c in lines[i].strip().strip('|').split('|')]
                if not re.match(r'^[-: ]+$', cells[0] or 'x'):
                    rows.append(cells)
                i += 1
            if rows:
                n = len(rows[0])
                table = doc.add_table(rows=0, cols=n)
                table.style = 'Table Grid'
                table.alignment = WD_TABLE_ALIGNMENT.CENTER
                table.autofit = False
                layout = OxmlElement('w:tblLayout')
                layout.set(qn('w:type'), 'fixed')
                table._tbl.tblPr.append(layout)
                widths = {2: [Cm(3.8), Cm(12.4)],
                          3: [Cm(3.2), Cm(8.2), Cm(4.8)],
                          4: [Cm(2.8), Cm(4.6), Cm(4.4), Cm(4.4)]}.get(
                    n, [Cm(16.2 / n)] * n)
                for j, w in enumerate(widths):
                    table.columns[j].width = w
                for r_idx, cells in enumerate(rows):
                    cells = (cells + [''] * n)[:n]
                    row = table.add_row()
                    trPr = row._tr.get_or_add_trPr()
                    cant = OxmlElement('w:cantSplit')
                    trPr.append(cant)
                    if r_idx == 0:
                        th = OxmlElement('w:tblHeader')
                        trPr.append(th)
                    for c_idx, val in enumerate(cells):
                        cell = row.cells[c_idx]
                        cell.width = widths[c_idx]
                        cell.text = ''
                        p = cell.paragraphs[0]
                        p.paragraph_format.space_before = Pt(3)
                        p.paragraph_format.space_after = Pt(3)
                        p.paragraph_format.line_spacing = 1.25
                        add_rich(p, clear_inline(val), 9.5,
                                 RGBColor(0xFF, 0xFF, 0xFF) if r_idx == 0 else INK)
                        if r_idx == 0:
                            for run in p.runs:
                                run.font.bold = True
                            shade(cell, '58857E')
                        elif r_idx % 2 == 0:
                            shade(cell, 'F5F3ED')
                doc.add_paragraph()
            continue

        # 标题
        if line.startswith('# '):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(14)
            set_run(p.add_run(line[2:].strip()), 20, True, INK)
            i += 1
            continue

        if line.startswith('## '):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(16)
            p.paragraph_format.space_after = Pt(8)
            set_run(p.add_run(line[3:].strip()), 13.5, True, ACCENT)
            i += 1
            continue

        if line.startswith('### '):
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(10)
            p.paragraph_format.space_after = Pt(6)
            set_run(p.add_run(line[4:].strip()), 11.5, True, INK)
            i += 1
            continue

        # 引用
        if line.startswith('> '):
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.6)
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(8)
            add_rich(p, line[2:].strip(), 10.5, ACCENT)
            i += 1
            continue

        # 列表
        m = re.match(r'^(\s*)([-*]|\d+\.)\s+(.*)$', raw)
        if m:
            indent = len(m.group(1)) // 2
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Cm(0.6 + 0.5 * indent)
            p.paragraph_format.first_line_indent = Cm(-0.4)
            p.paragraph_format.space_before = Pt(2)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.45
            bullet = '· ' if m.group(2) in ('-', '*') else m.group(2) + ' '
            set_run(p.add_run(bullet), 10.5, False, MUTED)
            add_rich(p, m.group(3).strip())
            i += 1
            continue

        # 正文
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.line_spacing = 1.5
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        add_rich(p, line)
        i += 1

    # 页脚
    footer = sec.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(footer.add_run('专注陪伴型学习机器人 · AI+教育赛道 · 创熠 AI 聚变黑客松'),
            8.5, False, MUTED)

    doc.save(OUT)
    print('saved:', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    build()
