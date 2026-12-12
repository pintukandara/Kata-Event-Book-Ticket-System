import pytest 
from rest_framework.test import APIClient
from django.contrib.auth.models import User
client = APIClient()


@pytest.mark.django_db
def test_successful_user_registration():
    data = {
        "username":"Roshni",
        "email":"bedprasai7@gmail.com",
        "password":"Leetcode2026"
    }
    response = client.post(
        "/api/auth/register/",
        data,
        format="json"
    )

    user = User.objects.get(username=data['username'])
    assert user.email == data["email"]
    assert user.check_password(data["password"])
    assert user.is_staff is False
    assert user.is_superuser is False
    assert "password" not in response.data

    assert response.status_code == 201


@pytest.mark.django_db
def test_duplicate_user_registration():
    data = {
        "username":"Roshni",
        "email":"bedprasai7@gmail.com",
        "password":"Leetcode2026"
    }
    User.objects.create(username=data['username'],email=data['email'],password=data['password'])
    response = client.post(
        "/api/auth/register/",
        data,
        format="json"
    )

    assert response.status_code == 400

    user = User.objects.filter(username=data['username'])
    assert user.count() == 1

@pytest.mark.django_db
@pytest.mark.parametrize("field, value", [
    ("username", ""),
    ("password", ""),
    ("email", "invalid-email"),
])
def test_invalid_registration_data(field, value):
    data = {
        "username": "testuser",
        "email": "test@example.com",
        "password": "ExamplePassword123"
    }

    # Step 1: Replace the field with the invalid value
    data['username'] = field
    data['email'] = field
    data['password'] = field


    # Step 2: Send the POST request
    response = client.post(
        "/api/auth/register/",
        data,
        format="json"
    )

    # Step 3: Assert status code is 400
    assert response.status_code == 400

    # Step 4: Assert that no user was created
    assert not User.objects.filter(username="testuser").exists()