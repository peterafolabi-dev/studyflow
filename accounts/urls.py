from django.conf import settings
from django.contrib.auth import views as auth_views
from django.urls import path, reverse_lazy

from . import views
from .forms import StudyFlowPasswordResetForm

from . import connected as connected_views

from . import share as share_views
from . import wrapped as wrapped_views

urlpatterns = [
    path('share/week/', share_views.share_week, name='share_week'),
    path('wrapped/', wrapped_views.wrapped, name='wrapped'),
    path('wrapped.png', wrapped_views.wrapped_png, name='wrapped_png'),
    path('share/week.png', share_views.week_card_png, name='week_card_png'),
    path('cron/weekly-summary/', connected_views.cron_weekly_summary, name='cron_weekly_summary'),
    path('connected/', connected_views.connected, name='connected'),
    path('connected/calendar/reset/', connected_views.calendar_reset, name='calendar_reset'),
    path('calendar/<str:token>.ics', connected_views.calendar_feed, name='calendar_feed'),
    path('help/', connected_views.help_center, name='help_center'),
    path('signup/', views.signup, name='signup'),
    path('invite/', views.invite, name='invite'),
    path('verify-email/', views.verify_email_sent, name='verify_email_sent'),
    path('verify-email/resend/', views.resend_verification, name='resend_verification'),
    path('verify-email/code/', views.verify_code, name='verify_code'),
    path('verify-email/<str:uidb64>/<str:token>/', views.verify_email, name='verify_email'),
    path('emails/daily/stop/<str:token>/', views.digest_unsubscribe, name='digest_unsubscribe'),
    path('cron/daily-digest/', views.cron_daily_digest, name='cron_daily_digest'),
    path('login/', views.login_view, name='login'),
    path('password-reset/', auth_views.PasswordResetView.as_view(
        template_name='accounts/password_reset.html',
        email_template_name='accounts/password_reset_email.html',  # plain-text part
        html_email_template_name='accounts/password_reset_email_html.html',
        form_class=StudyFlowPasswordResetForm,
        subject_template_name='accounts/password_reset_subject.txt',
        extra_email_context={'expiry_days': settings.PASSWORD_RESET_TIMEOUT // 86400},
        success_url=reverse_lazy('password_reset_done'),
    ), name='password_reset'),
    path('password-reset/done/', auth_views.PasswordResetDoneView.as_view(
        template_name='accounts/password_reset_done.html'
    ), name='password_reset_done'),
    path('reset/<uidb64>/<token>/', auth_views.PasswordResetConfirmView.as_view(
        template_name='accounts/password_reset_confirm.html',
        success_url=reverse_lazy('password_reset_complete'),
    ), name='password_reset_confirm'),
    path('reset/done/', auth_views.PasswordResetCompleteView.as_view(
        template_name='accounts/password_reset_complete.html'
    ), name='password_reset_complete'),
    path('profile/', views.profile, name='profile'),
    path('profile/edit/', views.edit_profile, name='edit_profile'),
    path('user/<str:username>/', views.public_profile, name='public_profile'),
    path('notifications/', views.notifications_view, name='notifications'),
    path('presence/ping/', views.presence_ping, name='presence_ping'),
    path('profile/delete/', views.delete_account, name='delete_account'),
    path('profile/export/', views.export_my_data, name='export_my_data'),
    # Logout only accepts POST, so the navbar uses a small form, not a link.
    path('logout/', views.logout_view, name='logout'),
    # Password change views (for logged-in users)
    path('password-change/', auth_views.PasswordChangeView.as_view(template_name='accounts/password_change.html'), name='password_change'),
    path('password-change/done/', auth_views.PasswordChangeDoneView.as_view(template_name='accounts/password_change_done.html'), name='password_change_done'),
]
