from django.utils import timezone
from .models import Event
from .serializers import EventSerializer,BookingSerializer
from rest_framework.views import APIView
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status
from rest_framework.generics import ListAPIView
from django_filters.rest_framework import DjangoFilterBackend
from .filters import EventFilter
from django.shortcuts import get_object_or_404
# Create your views here.


class EventView(APIView):
    permission_classes = [IsAdminUser]

    def get_permissions(self):
        if self.request.method in ("GET", "HEAD", "OPTIONS"):
            return [IsAuthenticated()]
        return super().get_permissions()

    def post(self,request):
        serializer = EventSerializer(data=request.data)

        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data,status=status.HTTP_201_CREATED)
        return Response(serializer.errors,status=status.HTTP_400_BAD_REQUEST)

    def get(self, request):
        events = Event.objects.filter(event_date__gt=timezone.now()).order_by("event_date")
        serializer = EventSerializer(events, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class EventDetailView(APIView):
    permission_classes = [IsAdminUser]

    def put(self, request, pk):
        event = get_object_or_404(Event, pk=pk)
        serializer = EventSerializer(
            data=request.data,
            instance=event,
        )
        serializer.is_valid(raise_exception=True)

        serializer.save()

        return Response(
            serializer.data,
            status=status.HTTP_200_OK
        )


class EventSearchView(ListAPIView):

    queryset = Event.objects.all()
    serializer_class = EventSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_class = EventFilter

class BookingView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self,request,pk):
        serializer = BookingSerializer(data=request.data)
        event = Event.objects.get(pk=pk)
        if serializer.is_valid() and event.is_sold_out == False and event.has_started == False :

            serializer.save()
            event.event_available_seats -= request.data['tickets']
            return Response(serializer.data,status=status.HTTP_201_CREATED)

        return Response(serializer.errors,status=status.HTTP_400_BAD_REQUEST)

