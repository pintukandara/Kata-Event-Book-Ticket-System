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
