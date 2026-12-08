"""'Share my week': a picture card students can post to a WhatsApp status or Instagram story.

It only shows numbers the student already sees on their own dashboard, and it is
generated on demand for the logged-in student, so nothing is stored or public.
"""
import io
from urllib.parse import quote

from django.contrib.auth.decorators import login_required
from django.http import HttpResponse
from django.shortcuts import render
from PIL import Image, ImageDraw, ImageFont

from .referrals import invite_url

W, H = 1080, 1350
TOP, BOTTOM = (76, 29, 149), (17, 24, 39)   # violet -> near-black


def _font(size):
    return ImageFont.load_default(size=size)


def _centered(draw, y, text, font, fill):
    box = draw.textbbox((0, 0), text, font=font)
    draw.text(((W - (box[2] - box[0])) / 2, y), text, font=font, fill=fill)


def render_week_card(name, week, domain):
    img = Image.new('RGB', (W, H), BOTTOM)
    draw = ImageDraw.Draw(img)
    for y in range(H):  # vertical gradient
        t = y / (H - 1)
        draw.line([(0, y), (W, y)], fill=tuple(int(TOP[i] + (BOTTOM[i] - TOP[i]) * t) for i in range(3)))

    _centered(draw, 90, 'StudyFlow', _font(64), (216, 180, 254))
    _centered(draw, 200, f"{name[:22]}'s week", _font(84), (255, 255, 255))

    stats = [
        (f"{week['hours']:g}", 'hours studied', f"goal {week['goal_hours']}h"),
        (str(week['tasks_done']), 'tasks finished', ''),
        (str(week['streak']), 'day streak', ''),
    ]
    # Translucent panels need an RGBA overlay; plain RGB drawing ignores alpha and paints solid white.
    overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)
    for i in range(3):
        top = 400 + 250 * i
        odraw.rounded_rectangle([110, top, W - 110, top + 220], radius=40, fill=(255, 255, 255, 36),
                                outline=(167, 139, 250, 255), width=3)
    pct = week['percent']
    odraw.rounded_rectangle([110, 1180, W - 110, 1210], radius=15, fill=(255, 255, 255, 50))
    if pct:
        odraw.rounded_rectangle([110, 1180, 110 + max(30, int((W - 220) * pct / 100)), 1210], radius=15,
                                fill=(167, 139, 250, 255))
    img = Image.alpha_composite(img.convert('RGBA'), overlay).convert('RGB')
    draw = ImageDraw.Draw(img)

    y = 400
    for big, label, sub in stats:
        draw.text((170, y + 30), big, font=_font(140), fill=(255, 255, 255))
        box = draw.textbbox((0, 0), big, font=_font(140))
        x = 170 + (box[2] - box[0]) + 40
        draw.text((x, y + 70), label, font=_font(54), fill=(233, 213, 255))
        if sub:
            draw.text((x, y + 140), sub, font=_font(40), fill=(196, 181, 253))
        y += 250

    _centered(draw, 1240, f'Join me on {domain}', _font(46), (255, 255, 255))
    _centered(draw, 1300, 'Free study app for university students', _font(32), (196, 181, 253))
    out = io.BytesIO()
    img.save(out, 'PNG', optimize=True)
    return out.getvalue()


def _name(user):
    return (user.first_name or user.get_username()).strip() or 'My'


@login_required
def week_card_png(request):
    from planner.today import week_summary
    domain = request.get_host()
    resp = HttpResponse(render_week_card(_name(request.user), week_summary(request.user), domain), content_type='image/png')
    resp['Cache-Control'] = 'private, no-store'
    resp['Content-Disposition'] = 'inline; filename="my-studyflow-week.png"'
    return resp


@login_required
def share_week(request):
    from planner.today import week_summary
    week = week_summary(request.user)
    link = invite_url(request, request.user.profile)
    text = (f"My study week on StudyFlow: {week['hours']:g}h studied, {week['tasks_done']} tasks done"
            + (f", {week['streak']}-day streak" if week['streak'] else '') + f". Join me, it's free: {link}")
    return render(request, 'accounts/share_week.html', {
        'week': week, 'whatsapp_url': 'https://wa.me/?text=' + quote(text), 'share_text': text,
    })
