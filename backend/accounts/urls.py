from django.urls import path
from .views import RegisterView
from rest_framework_simplejwt.views import TokenObtainPairView
from .serializers import LoginSerializer

urlpatterns = [
    path("register", RegisterView.as_view()),
    path("login", TokenObtainPairView.as_view(serializer_class=LoginSerializer), name="login"),
]
