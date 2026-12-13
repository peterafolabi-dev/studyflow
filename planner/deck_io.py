"""Flashcard deck CSV export and bulk import (paste from Quizlet/Anki or upload a CSV)."""
import csv
import io

from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect
from django.views.decorators.http import require_POST

from .models import Flashcard, FlashcardDeck
from .today import _csv_safe

MAX_IMPORT = 500
MAX_BYTES = 200_000


def parse_cards(text):
    """Accept tab-separated (Quizlet/Anki export) or comma-separated lines: front<sep>back."""
    text = text.replace('\r\n', '\n').replace('\r', '\n')
    first = next((ln for ln in text.split('\n') if ln.strip()), '')
    delimiter = '\t' if '\t' in first else ','
    cards = []
    for row in csv.reader(io.StringIO(text), delimiter=delimiter):
        if len(row) < 2:
            continue
        front, back = row[0].strip(), ','.join(row[1:]).strip() if delimiter == ',' else row[1].strip()
        if front and back:
            cards.append((front[:1000], back[:2000]))
    if cards and cards[0][0].lower() in ('front', 'question', 'term') and cards[0][1].lower() in ('back', 'answer', 'definition'):
        cards = cards[1:]
    return cards[:MAX_IMPORT]


@login_required
def deck_export(request, pk):
    deck = get_object_or_404(FlashcardDeck, pk=pk, course__user=request.user)
    resp = HttpResponse(content_type='text/csv; charset=utf-8')
    resp['Content-Disposition'] = f'attachment; filename="deck-{deck.pk}.csv"'
    w = csv.writer(resp)
    w.writerow(['front', 'back'])
    for c in deck.cards.all():
        w.writerow([_csv_safe(c.front), _csv_safe(c.back)])
    return resp


@login_required
@require_POST
def deck_import(request, pk):
    deck = get_object_or_404(FlashcardDeck, pk=pk, course__user=request.user)
    text = request.POST.get('cards', '')
    upload = request.FILES.get('file')
    if upload:
        if upload.size > MAX_BYTES:
            messages.error(request, 'That file is too large (max 200 KB).')
            return redirect('flashcards')
        text = upload.read().decode('utf-8-sig', errors='replace')
    cards = parse_cards(text[:MAX_BYTES])
    if not cards:
        messages.error(request, 'No cards found. Put one card per line as: question, answer (or tab separated).')
        return redirect('flashcards')
    Flashcard.objects.bulk_create([Flashcard(deck=deck, front=f, back=b) for f, b in cards])
    messages.success(request, f'Added {len(cards)} card{"s" if len(cards) != 1 else ""} to {deck.title}.')
    return redirect('flashcards')
