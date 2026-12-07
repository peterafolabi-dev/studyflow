from .page_help import PAGE_HELP, FEEDBACK_NOTE


def page_help(request):
    match = getattr(request, 'resolver_match', None)
    name = getattr(match, 'url_name', None)
    entry = PAGE_HELP.get(name)
    if not entry:
        return {}
    return {'page_help': {'key': name, 'title': entry[0], 'text': entry[1], 'feedback': FEEDBACK_NOTE}}
