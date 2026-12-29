"""Date limits. A typo such as the year 9999 once saved fine and then crashed the task pages with a 500."""
from datetime import date, timedelta

from django import forms

EARLIEST_YEAR, LATEST_YEAR = 2000, 2100


def next_day(day):
    """The following day, or the same day at the very end of the calendar, where Python has no next day."""
    return day if day == date.max else day + timedelta(days=1)


def year_ok(day):
    return EARLIEST_YEAR <= day.year <= LATEST_YEAR


def check_year(day):
    """Form check: accept a date only in years a student could mean."""
    if day and not year_ok(day):
        raise forms.ValidationError(f'Check the year. It should be between {EARLIEST_YEAR} and {LATEST_YEAR}.')
    return day
