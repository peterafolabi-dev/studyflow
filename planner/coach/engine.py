"""Put it together: context + memory + library + playbook -> model -> reply + buttons."""
import logging
import os
import re
import time
from datetime import timedelta

from .actions import extract_cards, save_memory, split_reply
from .campus import campus_news
from .context import memory_notes, student_context
from .prompt import PLAYBOOK_VERSION, build_system_prompt
from .retrieval import search_library

logger = logging.getLogger(__name__)

MAX_HISTORY = 20
MAX_CHARS = 12000
# Groq's free tier allows about 8000 tokens per minute per model, and a request is counted as
# (input tokens + max_tokens). Keep both parts inside that so a long PDF doesn't get a 413.
MAX_OUTPUT_TOKENS = 1500            # reserved when sizing the input
MIN_OUTPUT_TOKENS = 800
MAX_OUTPUT_TOKENS_CEILING = 3000    # never ask for more than this
TPM_LIMIT = 8000
INPUT_TOKEN_BUDGET = TPM_LIMIT - MAX_OUTPUT_TOKENS - 400   # 400 = safety margin for estimate error
CHARS_PER_TOKEN = 3                                        # pessimistic: maths/LaTeX uses more tokens per character
INPUT_CHAR_BUDGET = INPUT_TOKEN_BUDGET * CHARS_PER_TOKEN
HISTORY_ITEM_CHARS = 2000
TRUNCATION_MARK = "\n\n[... the rest of this text was cut to fit the AI's size limit ...]"
TRUNCATION_NOTE = "\n\n_Note: your text was long, so I only read the first part of it. Send the next section to continue._"
# Tried in order if the configured model is missing or overloaded.
DEFAULT_MODEL = 'openai/gpt-oss-120b'
# Each model has its own free limit, so the next one helps when the first is full.
FALLBACK_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'qwen/qwen3.8-27b', 'llama-3.3-70b-versatile']


def model_candidates():
    configured = os.environ.get('MODEL_NAME') or os.environ.get('GROQ_MODEL_NAME') or DEFAULT_MODEL
    out = [configured]
    for m in FALLBACK_MODELS:
        if m not in out:
            out.append(m)
    return out


def _clean_history(history):
    out = []
    for item in (history or [])[-MAX_HISTORY:]:
        if not isinstance(item, dict):
            continue
        role = item.get('role')
        content = str(item.get('content', '')).strip()[:MAX_CHARS]
        if role in ('user', 'assistant') and content:
            out.append({'role': role, 'content': content})
    return out


def _safe_campus_news():
    try:
        return campus_news()
    except Exception:  # live campus items must never break the chat
        logger.exception('Campus news failed')
        return ''


def _build(user, message, history, mode=''):
    """Returns (messages, links, truncated), sized to fit INPUT_CHAR_BUDGET."""
    try:
        library_block, links = search_library(user, message[:MAX_CHARS])
    except Exception:  # retrieval must never break the chat
        logger.exception('Coach library search failed')
        library_block, links = '', []
    truncated = len(message) > MAX_CHARS
    message = message[:MAX_CHARS]
    past = _clean_history(history)

    def size(system, hist):
        return len(system) + sum(len(m['content']) for m in hist) + len(message)

    system = build_system_prompt(
        student_context=student_context(user),
        memory_notes=memory_notes(user),
        library_hits=library_block,
        campus_news=_safe_campus_news(),
        mode=mode,
    )
    # 1. Too big? Drop the oldest history first.
    while past and size(system, past) > INPUT_CHAR_BUDGET:
        past.pop(0)
    # 2. Still too big (a long attached file)? Use the short system prompt and cap each remaining turn.
    if size(system, past) > INPUT_CHAR_BUDGET:
        system = build_system_prompt(mode=mode, compact=True)
        past = [{'role': m['role'], 'content': m['content'][:HISTORY_ITEM_CHARS]} for m in past]
        while past and size(system, past) > INPUT_CHAR_BUDGET:
            past.pop(0)
    # 3. Still too big? Cut the message itself, and tell the student.
    room = INPUT_CHAR_BUDGET - len(system) - sum(len(m['content']) for m in past)
    if len(message) > room:
        keep = max(room - len(TRUNCATION_MARK), 1000)
        message = message[:keep] + TRUNCATION_MARK
        truncated = True
    return [{'role': 'system', 'content': system}] + past + [{'role': 'user', 'content': message}], links, truncated


def build_messages(user, message, history, mode=''):
    messages, links, _truncated = _build(user, message, history, mode)
    return messages, links


def _is_model_problem(exc):
    text = str(exc).lower()
    status = getattr(exc, 'status_code', None)
    return status in (404, 413, 429, 503) or 'rate_limit' in text or 'request too large' in text or 'model_not_found' in text or 'does not exist' in text or 'decommissioned' in text or 'over capacity' in text


def reply_token_cap(messages):
    """Longest reply we can ask for while (input + reply) stays under the per-minute limit.
    Short chats get long room for worked solutions; a big file gets a shorter reply."""
    est_input = sum(len(m['content']) for m in messages) // CHARS_PER_TOKEN
    return max(MIN_OUTPUT_TOKENS, min(MAX_OUTPUT_TOKENS_CEILING, TPM_LIMIT - 400 - est_input))


CUT_NOTE = "\n\n_That is as much as fits in one answer. Say \"continue\" for the rest._"
HARD = re.compile(r'[=^∫√]|\d\s*[-+*/×÷]\s*\d|\b(solve|prove|derive|calculate|integrat\w*|differentiat\w*|code|debug|function|equation|working)\b', re.I)


def thinking(model, messages):
    """How hard the model thinks before it writes. Its thinking uses the same token room as the answer,
    so it thinks longer only for working-out questions."""
    if 'gpt-oss' in model:
        return {'reasoning_effort': 'medium' if HARD.search(messages[-1]['content'][:3000]) else 'low'}
    if model.startswith('qwen/'):
        return {'reasoning_effort': 'none'}
    return {}


BIG, QUICK = 'openai/gpt-oss-120b', 'openai/gpt-oss-20b'
TRY_AGAIN = re.compile(r'try again in (?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)s)?', re.I)
REFUSED = re.compile(r"^\W*(i[’']?m\s+)?(very\s+)?sorry,?\s+(but\s+)?i\s+can(no|[’'])t\s+(help|assist|comply)[^.\n]{0,40}\.?\s*$", re.I)
KIND_NO = ("I can't help with that one, but I'm glad to talk through anything else. "
           "If something is bothering you, tell me what happened. Or we can get back to studying: which course is next?")
_resting = {}  # model -> time it is free again


def pick_models(messages):
    """The free plan gives the big model only about 100 questions a day, shared with other apps on the same key.
    Working-out questions get it first; the rest start with the quick model. Models that said they are full are skipped."""
    models = model_candidates()
    if BIG in models and QUICK in models and not HARD.search(messages[-1]['content'][:3000]):
        models.remove(BIG)
        models.insert(models.index(QUICK) + 1, BIG)
    now = time.monotonic()
    return [m for m in models if _resting.get(m, 0) <= now] or models


def rest(model, exc):
    """Remember for how long a full model asked us to wait."""
    m = TRY_AGAIN.search(str(exc))
    if m and any(m.groups()):
        _resting[model] = time.monotonic() + int(m[1] or 0) * 3600 + int(m[2] or 0) * 60 + float(m[3] or 0)


def complete(client, messages):
    """Call the first model that works. Returns (text, model_name)."""
    last, refused, models = None, None, pick_models(messages)
    for model in models:
        try:
            resp = client.chat.completions.create(
                model=model, messages=messages, temperature=0.4, max_tokens=reply_token_cap(messages), **thinking(model, messages))
            text = (resp.choices[0].message.content or '').strip()
            if text and getattr(resp.choices[0], 'finish_reason', '') == 'length':
                text += CUT_NOTE
            if REFUSED.match(text):  # a cold one-line refusal: another model may see that the question is fine
                refused = model
                continue
            if text or (model == models[-1] and not refused):
                return text, model
            logger.warning('Coach model %s sent an empty answer; trying next', model)
        except Exception as exc:  # noqa: BLE001 - we decide below whether to try the next model
            last = exc
            if not _is_model_problem(exc):
                raise
            rest(model, exc)
            logger.warning('Coach model %s unavailable (%s); trying next', model, exc)
    if refused:
        return KIND_NO, refused
    if last is None:
        return '', model
    raise last


GREETING = re.compile(
    r"^\s*(hi+|hello+|hey+|heya|yo|sup|hola|good\s*(morning|afternoon|evening|day)|morning|evening|"
    r"how\s*far|how\s*you\s*dey|how\s*body|wetin\s*dey|what'?s\s*up|wassup|howdy)[\s!.?,\U0001F44B]*"
    r"(coach|studyflow|bro|sis|boss|oga|there|please)?[\s!.?,]*$", re.I)
PIDGIN_GREETING = re.compile(r"how\s*far|how\s*you\s*dey|how\s*body|wetin\s*dey|wassup", re.I)


def quick_greeting(user, message, mode=''):
    """A bare 'hi' needs a warm, correct, instant reply, not a model call that may ramble.
    Returns the same dict shape as coach_reply, or None when the message is more than a greeting."""
    if mode or not GREETING.match(message or ''):
        return None
    from django.utils import timezone
    from planner.models import Course, Flashcard, Task
    now = timezone.localtime()
    name = (user.first_name or user.username or '').strip().split(' ')[0]
    hello = ("How far" if PIDGIN_GREETING.search(message) else
             "Good morning" if now.hour < 12 else "Good afternoon" if now.hour < 17 else "Good evening")
    first = f"{hello}, {name}!" if name else f"{hello}!"
    today = now.date()
    soon = (Task.objects.filter(course__user=user, is_done=False, due_date__gte=today,
                                due_date__lte=today + timedelta(days=7)).select_related('course').order_by('due_date').first())
    due_cards = Flashcard.objects.filter(deck__course__user=user, next_review_date__lte=today).count()
    lines = [first]
    if soon:
        days = (soon.due_date - today).days
        when = 'today' if days == 0 else 'tomorrow' if days == 1 else f'in {days} days'
        lines.append(f"Heads up: **{soon.title}** ({soon.course.code or soon.course.name}) is due {when}.")
    elif due_cards:
        lines.append(f"You have **{due_cards}** flashcard{'s' if due_cards != 1 else ''} ready for review today.")
    elif not Course.objects.filter(user=user).exists():
        lines.append("Add your courses and I can plan your week around your real deadlines.")
    lines.append("What are we working on? I can explain a topic, quiz you, check your working, or build an exam plan.")
    return {'reply': '\n\n'.join(lines), 'tasks': [], 'cards': [], 'remembered': [], 'sources': [],
            'model': 'instant', 'playbook': PLAYBOOK_VERSION}


def coach_reply(client, user, message, history=None, mode=''):
    """Returns a dict the chat widget renders."""
    quick = quick_greeting(user, message, mode)
    if quick:
        return quick
    messages, links, truncated = _build(user, message, history, mode)
    raw, model = complete(client, messages)
    clean, tasks, notes = split_reply(raw)
    if truncated and clean:
        clean += TRUNCATION_NOTE
    remembered = save_memory(user, notes) if notes else []
    return {
        'reply': clean or "Sorry, I lost my train of thought. Could you ask that again?",
        'tasks': tasks,
        'cards': extract_cards(clean),
        'remembered': remembered,
        'sources': links,
        'model': model,
        'playbook': PLAYBOOK_VERSION,
    }
