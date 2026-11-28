# -*- coding: utf-8 -*-
"""生成路演 PPT（6 页，16:9），沿用产品视觉规范。"""
import os
from PIL import Image
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

BASE = r'C:\Users\彭佳韵\Doubao\chats\2026-11-27\new-chat-1\专注陪伴型学习机器人'
TR = os.path.join(BASE, 'traces')
OUT = os.path.join(BASE, 'docs', '路演PPT_专注陪伴型学习机器人.pptx')

BG = RGBColor(0xF7, 0xF5, 0xF0)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
INK = RGBColor(0x24, 0x31, 0x2E)
BODY = RGBColor(0x3C, 0x4A, 0x46)
MUTED = RGBColor(0x7C, 0x8A, 0x85)
ACCENT = RGBColor(0x58, 0x85, 0x7E)
ACCENT_D = RGBColor(0x3F, 0x6F, 0x68)
SOFT = RGBColor(0xE6, 0xEF, 0xEC)
SAND = RGBColor(0xD9, 0xBF, 0xA6)
SAND_L = RGBColor(0xFB, 0xF8, 0xF1)
LINE = RGBColor(0xE4, 0xDE, 0xD2)

FONT = '微软雅黑'


def crop(src, box, name):
    im = Image.open(os.path.join(TR, src)).convert('RGB')
    im.crop(box).save(os.path.join(TR, name))
    return os.path.join(TR, name)


def txt(slide, x, y, w, h, text, size=14, color=BODY, bold=False,
        align=PP_ALIGN.LEFT, spacing=1.4, anchor=MSO_ANCHOR.TOP, space_after=0):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = anchor
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    lines = text.split('\n')
    for i, ln in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = spacing
        p.space_after = Pt(space_after)
        r = p.add_run()
        r.text = ln
        r.font.size = Pt(size)
        r.font.bold = bold
        r.font.color.rgb = color
        r.font.name = FONT
        rPr = r._r.get_or_add_rPr()
        ea = rPr.find(qn('a:ea'))
        if ea is None:
            ea = rPr.makeelement(qn('a:ea'), {})
            rPr.append(ea)
        ea.set('typeface', FONT)
    return tb


def rect(slide, x, y, w, h, fill=WHITE, line=None, radius=0.06, shadow=False,
         shape=MSO_SHAPE.ROUNDED_RECTANGLE):
    sp = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        try:
            sp.adjustments[0] = radius
        except Exception:
            pass
    if fill is None:
        sp.fill.background()
    else:
        sp.fill.solid()
        sp.fill.fore_color.rgb = fill
    if line is None:
        sp.line.fill.background()
    else:
        sp.line.color.rgb = line
        sp.line.width = Pt(1)
    sp.shadow.inherit = False
    if sp.has_text_frame:
        sp.text_frame.word_wrap = True
    return sp


def slide_new(prs, bg=BG):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    bgr = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, prs.slide_height)
    bgr.fill.solid()
    bgr.fill.fore_color.rgb = bg
    bgr.line.fill.background()
    bgr.shadow.inherit = False
    return s


def header(slide, kicker, title, sub=None):
    txt(slide, 0.9, 0.62, 8.0, 0.3, kicker, 11, ACCENT, True, spacing=1.0)
    txt(slide, 0.9, 0.95, 11.6, 0.7, title, 30, INK, True, spacing=1.15)
    if sub:
        txt(slide, 0.9, 1.68, 10.6, 0.4, sub, 13.5, MUTED, spacing=1.3)


def pagenum(slide, n):
    txt(slide, 12.0, 6.86, 0.5, 0.3, f'{n:02d}', 10, MUTED, False, PP_ALIGN.RIGHT)


def build():
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    # ---------- 1 封面 ----------
    s = slide_new(prs)
    hero = crop('ui_03_结束后状态.png', (245, 96, 1662, 1010), 'deck_hero.png')

    rect(s, 6.35, 1.2, 6.25, 4.05, WHITE, LINE, 0.03)
    s.shapes.add_picture(hero, Inches(6.55), Inches(1.34), width=Inches(5.85))
    txt(s, 6.55, 5.4, 5.85, 0.3, '↑ 实际运行界面（本地 Edge 打开，非设计稿）', 9.5, MUTED, spacing=1.2)

    txt(s, 0.95, 1.35, 5.2, 0.3, 'AI + 教育赛道 ｜ 创熠 AI 聚变黑客松', 11.5, ACCENT, True, spacing=1.0)
    txt(s, 0.95, 1.95, 5.3, 1.9, '专注陪伴型\n学习机器人', 46, INK, True, spacing=1.25)
    r = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.98), Inches(3.5), Inches(0.62), Pt(3))
    r.fill.solid(); r.fill.fore_color.rgb = ACCENT; r.line.fill.background(); r.shadow.inherit = False

    txt(s, 0.95, 3.78, 5.1, 0.4, '每日专注 · 稳步前行', 19, ACCENT_D, True, spacing=1.2)
    txt(s, 0.95, 4.35, 5.35, 1.3,
        '把「守不住的自习」变成一段被温和陪伴的专注。\n写下任务、开始计时、走神被接住、结束有复盘、每天能打卡。',
        13, BODY, spacing=1.7)
    txt(s, 0.95, 6.15, 5.2, 0.9,
        '队伍名称：tfboys　｜　2026 年 11 月 27 日\n队长：张力元　队员：彭佳韵　张企乐', 10.5, MUTED, spacing=1.6)

    # ---------- 2 痛点 ----------
    s = slide_new(prs)
    header(s, 'WHY ／ 问题', '学生不是不想学，是开始了守不住',
           '我们访谈的起点不是「怎么学得更好」，而是「为什么坐下去十分钟就开始摸手机」。')
    items = [
        ('01', '守不住', '手机消息、短视频随时打断，单靠意志力两三天就耗尽。'),
        ('02', '坚持不了', '番茄钟只有倒计时，没有陪伴也没有反馈，用两次就卸载。'),
        ('03', '看不到改进', '一段学完没有记录，说不出今天分心几次，明天重复同样的低效。'),
    ]
    x = 0.9
    for num, title, body in items:
        rect(s, x, 2.45, 3.72, 2.55, WHITE, LINE, 0.05)
        txt(s, x + 0.42, 2.72, 1.0, 0.5, num, 22, SAND, True, spacing=1.0)
        txt(s, x + 0.42, 3.28, 2.9, 0.4, title, 18, INK, True, spacing=1.1)
        txt(s, x + 0.42, 3.78, 2.95, 1.0, body, 12, BODY, spacing=1.55)
        x += 3.97

    rect(s, 0.9, 5.35, 11.55, 0.95, SOFT, None, 0.08)
    txt(s, 1.25, 5.55, 10.9, 0.6,
        '所以我们要做的不是一个更严格的计时器，而是一个不指责、会复盘、愿意每天打开的陪伴者。',
        15, ACCENT_D, True, spacing=1.2)
    pagenum(s, 2)

    # ---------- 3 方案 ----------
    s = slide_new(prs)
    header(s, 'HOW ／ 方案', '一条闭环，48 小时做透',
           '不做功能堆叠：只把「开始—坚持—复盘—再来一次」跑通，每一环都能现场演示。')
    steps = ['写下任务', '选择时长', '开始专注', '生成复盘', '打卡累计']
    x = 0.9
    for i, st in enumerate(steps):
        fill = ACCENT if i in (2,) else WHITE
        rect(s, x, 2.4, 2.05, 1.05, fill, LINE, 0.12)
        txt(s, x, 2.62, 2.05, 0.4, st, 13.5, WHITE if i == 2 else INK, True, PP_ALIGN.CENTER, 1.1)
        txt(s, x, 3.02, 2.05, 0.3, f'0{i+1}', 9, WHITE if i == 2 else SAND,
            False, PP_ALIGN.CENTER, 1.0)
        if i < 4:
            arrow = s.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(x + 2.12), Inches(2.83),
                                       Inches(0.24), Inches(0.18))
            arrow.fill.solid(); arrow.fill.fore_color.rgb = SAND
            arrow.line.fill.background(); arrow.shadow.inherit = False
        x += 2.36

    feats = [
        ('不打扰的陪伴', '开始后安静待着，只有你主动说「走神了」才轻轻接一句，不刷屏。'),
        ('可执行的复盘', '每段结束给「一个问题 + 一条今天就能用的建议」，不说空话。'),
        ('真实的记录', '连续天数、今日分钟、近 7 天柱状图，数据只存在你自己的浏览器里。'),
        ('零安装门槛', '纯前端单页，双击 HTML 就能跑，评委现场点开就能用。'),
    ]
    pos = [(0.9, 3.85), (6.55, 3.85), (0.9, 5.15), (6.55, 5.15)]
    for (px, py), (t, b) in zip(pos, feats):
        rect(s, px + 0.02, py + 0.16, 0.09, 0.28, ACCENT, None, 0.3)
        txt(s, px + 0.3, py + 0.1, 2.6, 0.32, t, 14, INK, True, spacing=1.1)
        txt(s, px + 0.3, py + 0.48, 5.15, 0.6, b, 11, MUTED, spacing=1.5)
    pagenum(s, 3)

    # ---------- 4 Demo ----------
    s = slide_new(prs)
    header(s, 'DEMO ／ 现场可跑', '能跑起来的 Demo，不是概念稿',
           '双击 index.html 即可运行　·　无账号　·　数据不出本机　·　想让机器人真在线聊就 node server.js')
    rect(s, 0.95, 2.15, 7.25, 4.75, WHITE, LINE, 0.03)
    s.shapes.add_picture(hero, Inches(1.1), Inches(2.28), width=Inches(6.95))

    notes = [
        ('环形计时', '按时间戳计算，切到后台回来也不会算错分钟数。'),
        ('切屏即记走神', '切走页面自动计时，回来说一句「你刚刚离开了 N 秒，不扣分」。不装摄像头、不锁机。'),
        ('真模型对话 + 今日报告', '接 GLM-4-Flash 可自由多轮聊；结束后出四格指标、按小时的专注分布与一句建议。'),
    ]
    y = 2.12
    for t, b in notes:
        rect(s, 8.6, y, 3.9, 1.3, WHITE, LINE, 0.06)
        txt(s, 8.9, y + 0.24, 3.3, 0.3, t, 13, ACCENT_D, True, spacing=1.1)
        txt(s, 8.9, y + 0.62, 3.3, 0.65, b, 10.5, MUTED, spacing=1.45)
        y += 1.5
    pagenum(s, 4)

    # ---------- 5 技术 ----------
    s = slide_new(prs)
    header(s, 'TECH ／ 实现', '技术实现：轻到能现场跑，稳到能讲清楚')
    rows = [
        ('页面', '原生 HTML + CSS，自定义视觉规范，桌面双列 / 手机单列'),
        ('逻辑', '原生 JavaScript，无框架、无构建，函数职责单一'),
        ('存储', 'localStorage（focus_companion_v1），刷新不丢，可导出 JSON'),
        ('AI', 'server.js 本地代理调 GLM-4-Flash，Key 只在服务端；也可页面内直连任意 OpenAI 兼容接口；未配置时内置话术兜底'),
    ]
    y = 2.15
    for k, v in rows:
        rect(s, 0.9, y, 6.55, 0.86, WHITE, LINE, 0.07)
        txt(s, 1.15, y + 0.26, 0.75, 0.35, k, 12, ACCENT_D, True, spacing=1.0)
        txt(s, 1.95, y + 0.2, 5.3, 0.5, v, 10.5, BODY, spacing=1.35)
        y += 0.98

    rect(s, 0.9, 6.05, 6.55, 0.62, SAND_L, RGBColor(0xE4, 0xD8, 0xC6), 0.1)
    txt(s, 1.15, 6.2, 6.1, 0.34,
        '第三方前端库：无　｜　模型接口：可选，不内置密钥', 10, RGBColor(0x8A, 0x74, 0x58), spacing=1.1)

    rect(s, 7.78, 2.15, 4.75, 4.52, ACCENT, None, 0.04)
    txt(s, 8.12, 2.42, 4.1, 0.35, 'TRAE 内的真实开发', 15, WHITE, True, spacing=1.1)
    lines = [
        '① 先只审查：通读三个文件，列出 5 项最值得改的问题',
        '② 再改码：落地 4 项修复，node --check 通过',
        '③ 关键修复：后台节流导致计时偏差 → 改为时间戳计算',
        '④ 联调：状态缓存漏刷 → 缓存加状态维度后回归通过',
    ]
    yy = 2.92
    for ln in lines:
        txt(s, 8.12, yy, 4.05, 0.5, ln, 10.5, WHITE, spacing=1.5)
        yy += 0.6
    txt(s, 8.12, 5.52, 4.05, 0.7,
        '开发全程留痕：5 张过程截图 + 提示词全文\n（见项目说明文档附录）', 9.5,
        RGBColor(0xD8, 0xE6, 0xE2), spacing=1.4)
    pagenum(s, 5)

    # ---------- 6 收尾 ----------
    s = slide_new(prs)
    header(s, 'WHY US ／ 下一步', '为什么是我们，以及明天做什么')
    blocks = [
        ('陪伴优先，不做管控', '不锁机、不封应用、不指责。走神被记录，不被审判——这是我们和番茄钟类产品的分野。'),
        ('复盘是核心能力', '真正帮到学生的是「这次为什么没守住」，所以每段结束都给一条建议。'),
        ('48 小时真跑通', '没有一页是概念稿：Demo 现场可点、代码在 TRAE 里改过，每一步都能查。'),
    ]
    x = 0.9
    for i, (t, b) in enumerate(blocks):
        rect(s, x, 2.15, 3.72, 1.78, WHITE, LINE, 0.05)
        txt(s, x + 0.4, 2.38, 2.4, 0.3, f'0{i+1}', 12, SAND, True, spacing=1.0)
        txt(s, x + 0.4, 2.68, 3.0, 0.4, t, 14.5, INK, True, spacing=1.2)
        txt(s, x + 0.4, 3.14, 2.95, 0.9, b, 10.5, MUTED, spacing=1.5)
        x += 3.97

    txt(s, 0.9, 4.62, 5.0, 0.3, '接下来 3 个月', 12, ACCENT, True, spacing=1.0)
    roadmap = ['线上自习室：多人同屏专注状态', 'AI 任务拆解：把大任务切成 25 分钟单元', '周报与 PWA 安装、本地通知']
    yy = 5.05
    for i, r in enumerate(roadmap):
        txt(s, 0.9, yy, 7.4, 0.35, f'{i+1}.  {r}', 11.5, BODY, spacing=1.3)
        yy += 0.44

    rect(s, 8.3, 4.62, 4.2, 1.62, SOFT, None, 0.06)
    txt(s, 8.65, 4.86, 3.6, 0.4, '谢谢，欢迎现场体验', 15, ACCENT_D, True, spacing=1.2)
    txt(s, 8.65, 5.30, 3.6, 0.5, '队伍名称：tfboys\n张力元（队长）· 彭佳韵 · 张企乐', 10.5, ACCENT_D, spacing=1.6)
    txt(s, 8.65, 5.92, 3.6, 0.3, '在线 Demo：focus-companion-robot.pages.dev', 9, ACCENT_D, spacing=1.2)
    pagenum(s, 6)

    prs.save(OUT)
    print('saved:', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    build()



