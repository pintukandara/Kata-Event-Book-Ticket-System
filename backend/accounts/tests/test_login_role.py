import pytest
from django.contrib.auth.models import User
from rest_framework.test import APIClient


@pytest.mark.django_db
@pytest.mark.parametrize('is_staff', [False, True], ids=['regular-user', 'staff-user'])
def test_login_reports_staff_status_from_the_account(is_staff):
    username = 'login-role-fixture'
    password = 'fixture-only-password'
    User.objects.create_user(username=username, password=password, is_staff=is_staff)

    response = APIClient().post(
        '/api/auth/login',
        {'username': username, 'password': password, 'is_staff': not is_staff},
        format='json',
    )

    assert response.status_code == 200
    assert response.data['is_staff'] is is_staff
