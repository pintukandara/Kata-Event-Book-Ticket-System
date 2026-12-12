import pytest 
from rest_framework.test import APIClient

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

    assert response.status_code == 201