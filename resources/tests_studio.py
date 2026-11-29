import io
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse

from . import ai_service
from .ai_service import AIProcessingError, _validate_studio
from .models import Resource

User = get_user_model()


class StudioValidationTests(TestCase):
    def test_mindmap_keeps_valid_shape_and_trims(self):
        data = _validate_studio('mindmap', {'center': 'Calculus', 'branches': [
            {'title': 'Limits', 'children': ['a', 'b']}, {'title': ''}, 'junk']})
        self.assertEqual(data['center'], 'Calculus')
        self.assertEqual([b['title'] for b in data['branches']], ['Limits'])

    def test_empty_results_are_rejected(self):
        for kind, bad in [('mindmap', {'branches': []}), ('report', {'sections': []}),
                          ('infographic', {}), ('audio', {'script': [{'speaker': 'Ada', 'line': 'one'}]}),
                          ('video', {'slides': []})]:
            with self.assertRaises(ValueError):
                _validate_studio(kind, bad)

    def test_audio_speakers_are_normalised(self):
        data = _validate_studio('audio', {'script': [{'speaker': 'tunde (host)', 'line': 'Hi'}, {'speaker': 'x', 'line': 'Yo'}]})
        self.assertEqual([l['speaker'] for l in data['script']], ['Tunde', 'Ada'])

    def test_html_is_not_interpreted_server_side(self):
        data = _validate_studio('report', {'title': '<b>x</b>', 'sections': [{'heading': 'h', 'body': 'b'}]})
        self.assertEqual(data['title'], '<b>x</b>')   # escaped later by the page's esc()

    def test_unknown_kind(self):
        with self.assertRaises(AIProcessingError):
            ai_service.generate_study_asset('nope', 'text')


class StudioViewTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user('stud', 's@example.com', 'pass12345!')
        self.client.force_login(self.user)
        from reportlab.pdfgen import canvas
        buf = io.BytesIO()
        c = canvas.Canvas(buf)
        c.drawString(100, 700, "Calculus differentiation formulas and practice questions for engineering students.")
        c.showPage()
        c.save()
        self.resource = Resource.objects.create(
            title='Calculus Notes', course_code='MTH101', resource_type='notes', uploaded_by=self.user,
            file=SimpleUploadedFile('calc.pdf', buf.getvalue(), content_type='application/pdf'))
        self.url = lambda kind: reverse('resource_ai_studio', args=[self.resource.pk, kind])

    def test_studio_page_and_link_from_resource(self):
        self.assertContains(self.client.get(reverse('resource_studio', args=[self.resource.pk])), 'Mind map')
        self.assertContains(self.client.get(reverse('resource_detail', args=[self.resource.pk])), 'Study Studio')

    def test_generates_and_caches(self):
        with patch('resources.ai_service.generate_study_asset', return_value={'center': 'C', 'branches': [{'title': 'T', 'children': []}]}) as gen:
            first = self.client.post(self.url('mindmap'))
            second = self.client.post(self.url('mindmap'))
        self.assertEqual(first.status_code, 200)
        self.assertTrue(second.json()['cached'])
        self.assertEqual(gen.call_count, 1)

    def test_busy_ai_gives_503_with_friendly_message(self):
        with patch('resources.ai_service.generate_study_asset', side_effect=AIProcessingError(ai_service.FRIENDLY_BUSY)):
            resp = self.client.post(self.url('report'))
        self.assertEqual(resp.status_code, 503)
        self.assertIn('busy', resp.json()['error'])

    def test_unknown_kind_404_and_get_not_allowed_and_login_required(self):
        self.assertEqual(self.client.post(self.url('hologram')).status_code, 404)
        self.assertEqual(self.client.get(self.url('mindmap')).status_code, 405)
        self.client.logout()
        self.assertEqual(self.client.post(self.url('mindmap')).status_code, 302)


class StudioGenerationTests(TestCase):
    """generate_study_asset with the model call mocked, for every kind."""
    SAMPLES = {
        'mindmap': '{"center":"C","branches":[{"title":"B","children":["x"]}]}',
        'report': '{"title":"T","sections":[{"heading":"H","body":"B"}]}',
        'infographic': '{"title":"T","stats":[{"value":"3","label":"l"}]}',
        'audio': '{"script":[{"speaker":"Ada","line":"Hi"},{"speaker":"Tunde","line":"Hello"}]}',
        'video': '{"slides":[{"title":"S","bullets":["b"],"narration":"n"}]}',
    }

    @patch('resources.ai_service.get_groq_client')
    def test_every_kind_parses(self, _client):
        for kind, raw in self.SAMPLES.items():
            with patch('resources.ai_service._chat', return_value=raw):
                self.assertTrue(ai_service.generate_study_asset(kind, 'some text', 'Title'), kind)

    @patch('resources.ai_service.get_groq_client')
    def test_broken_json_retries_once_then_friendly_error(self, _client):
        with patch('resources.ai_service._chat', side_effect=['not json', 'still not json']) as chat:
            with self.assertRaises(AIProcessingError):
                ai_service.generate_study_asset('report', 'text')
        self.assertEqual(chat.call_count, 2)
