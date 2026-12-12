from django.shortcuts import render
from .models import Event
from .serializers import EventSerializer
from rest_framework.views import APIView
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework import status
# Create your views here.


class EventView(APIView):
    permission_classes = [IsAdminUser]

    def post(self,request):
        serializer = EventSerializer(data=request.data)

        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data,status=status.HTTP_201_CREATED)
        return Response(serializer.errors,status=status.HTTP_400_BAD_REQUEST)

    def get(self,request):
        events = Event.objects.all()
        return Response(events,status=status.HTTP_200_OK)
