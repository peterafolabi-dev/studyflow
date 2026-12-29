"""Regression tests: a due date in the year 9999 used to save, then crash the task pages with a 500."""
from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from .coach.actions import create_task
from .ics import build_calendar
from .models import Course, Task


class DateLimitTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('ada', 'ada@example.com', 'pass-for-tests-1')
        self.course = Course.objects.create(user=self.user, name='Calculus I', code='MTH 101')
        self.client.force_login(self.user)

    def test_task_form_refuses_an_impossible_year(self):
        url = f'/courses/{self.course.pk}/tasks/new/'
        for bad in ('9999-12-31', '1900-01-01', '2101-01-01'):
            with self.subTest(due=bad):
                response = self.client.post(url, {'title': 'Essay', 'due_date': bad})
                self.assertContains(response, 'Check the year')
        self.assertFalse(Task.objects.filter(course=self.course).exists())

    def test_task_form_still_accepts_normal_dates(self):
        due = timezone.localdate() + timedelta(days=5)
        self.client.post(f'/courses/{self.course.pk}/tasks/new/', {'title': 'Essay', 'due_date': due.isoformat()})
        self.assertTrue(Task.objects.filter(course=self.course, due_date=due).exists())

    def test_exam_date_quick_add_and_coach_refuse_it_too(self):
        response = self.client.post('/courses/new/', {'name': 'Physics', 'exam_date': '9999-12-31'})
        self.assertContains(response, 'Check the year')
        self.client.post(reverse('quick_task'), {'title': 'Essay', 'course': self.course.pk, 'due_date': '9999-12-31'})
        with self.assertRaises(ValueError):
            create_task(self.user, 'MTH 101', 'Essay', '9999-12-31')
        self.assertFalse(Task.objects.filter(course=self.course).exists())

    def test_a_bad_date_already_saved_no_longer_breaks_the_pages(self):
        task = Task.objects.create(course=self.course, title='Old typo', due_date=date.max)
        for path in ('/', '/tasks/', '/today/', f'/courses/{self.course.pk}/'):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 200)
        self.assertIn('Old typo', build_calendar(self.user))
        self.client.post(reverse('task_snooze', args=[task.pk]), {'days': '7'})
        task.refresh_from_db()
        self.assertLess(task.due_date.year, 2101)
