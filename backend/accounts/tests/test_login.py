import pytest
from django.contrib.auth.models import User
from rest_framework.test import APIClient

client = APIClient()

data = {
        "username":"Roshni",
        "email":"bedprasai7@gmail.com",
        "password":"Leetcode2026"
    }

@pytest.mark.django_db
def test_successfull_user_login():
    User.objects.create_user(username=data['username'],email=data['email'],password=data['password'])
    login_credentials  = {
        "username":"Roshni",
        "password":"Leetcode2026"

    }
    
    response = client.post(
        '/api/auth/login/',
        login_credentials,
        format='json'
    )
    assert response.status_code == 200

    assert "access" in response.data
    assert "refresh" in response.data


@pytest.mark.django_db
@pytest.mark.parametrize("field, value, expected_status", [
    ("password", "WrongPassword", 401),
    ("username", "nonexistent_user", 401),
    ("username", "", 400),
    ("password", "", 400),
])
def test_invalid_login_credentials(field, value, expected_status):
    user = User.objects.create_user(username=data['username'],email=data['email'],password=data['password'])

    login_credentials  = {
        "username":"Roshni",
        "password":"Leetcode2026"

    }
    login_credentials[field] = value

    response = client.post(
        '/api/auth/login/',
        login_credentials,
        format='json'

    )
    assert response.status_code == expected_status

    assert "access" not in response.data
    assert "refresh" not in response.data
