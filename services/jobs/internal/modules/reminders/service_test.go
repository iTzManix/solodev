package reminders

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"testing"

	"github.com/aws/aws-lambda-go/events"
	"github.com/solodev/jobs/internal/platform/webpush"
)

type fakeRepo struct {
	items map[string]PushSubscription
}

func newFakeRepo() *fakeRepo {
	return &fakeRepo{items: map[string]PushSubscription{}}
}

func (f *fakeRepo) key(ownerID, deviceID string) string { return ownerID + "|" + deviceID }

func (f *fakeRepo) Put(_ context.Context, sub PushSubscription) error {
	f.items[f.key(sub.OwnerID, sub.DeviceID)] = sub
	return nil
}

func (f *fakeRepo) Delete(_ context.Context, ownerID, deviceID string) error {
	delete(f.items, f.key(ownerID, deviceID))
	return nil
}

func (f *fakeRepo) ListByOwner(_ context.Context, ownerID string) ([]PushSubscription, error) {
	out := []PushSubscription{}
	for _, sub := range f.items {
		if sub.OwnerID == ownerID && sub.Enabled {
			out = append(out, sub)
		}
	}
	return out, nil
}

type fakeScheduler struct {
	schedules map[string]ScheduleRequest
}

func newFakeScheduler() *fakeScheduler {
	return &fakeScheduler{schedules: map[string]ScheduleRequest{}}
}

func (f *fakeScheduler) Upsert(_ context.Context, req ScheduleRequest) error {
	f.schedules[req.Name] = req
	return nil
}

func (f *fakeScheduler) Delete(_ context.Context, name string) error {
	delete(f.schedules, name)
	return nil
}

type fakeSender struct {
	results map[string]webpush.SendResult
	errs    map[string]error
	sentTo  []string
}

func (f *fakeSender) Send(_ context.Context, target webpush.Target, _ []byte) (webpush.SendResult, error) {
	f.sentTo = append(f.sentTo, target.Endpoint)
	if err, ok := f.errs[target.Endpoint]; ok {
		return webpush.SendResult{}, err
	}
	if res, ok := f.results[target.Endpoint]; ok {
		return res, nil
	}
	return webpush.SendResult{StatusCode: http.StatusCreated}, nil
}

func TestHTTPHandlerRequiresSecret(t *testing.T) {
	svc := NewService(newFakeRepo(), newFakeScheduler(), &fakeSender{}, "America/La_Paz", nil)
	handler := NewHTTPHandler(svc, "super-secret-token-123456")

	healthResp, err := handler.Handle(context.Background(), events.APIGatewayV2HTTPRequest{
		RawPath:        "/health",
		RequestContext: events.APIGatewayV2HTTPRequestContext{HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{Method: http.MethodGet}},
	})
	if err != nil || healthResp.StatusCode != http.StatusOK {
		t.Fatalf("expected /health 200, got %d err=%v", healthResp.StatusCode, err)
	}

	resp, err := handler.Handle(context.Background(), events.APIGatewayV2HTTPRequest{
		RawPath:        "/v1/push/test",
		Headers:        map[string]string{"x-jobs-secret": "wrong-secret"},
		Body:           `{"owner_id":"user-1"}`,
		RequestContext: events.APIGatewayV2HTTPRequestContext{HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{Method: http.MethodPost}},
	})
	if err != nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d err=%v", resp.StatusCode, err)
	}
}

func TestSubscriptionLifecycleAndValidation(t *testing.T) {
	repo := newFakeRepo()
	sched := newFakeScheduler()
	svc := NewService(repo, sched, &fakeSender{}, "America/La_Paz", nil)
	handler := NewHTTPHandler(svc, "super-secret-token-123456")

	badBody, _ := json.Marshal(PushSubscription{
		OwnerID:  "user-1",
		DeviceID: "device-12345678",
		Endpoint: "http://insecure.example.com/push",
		P256dh:   "abcdefghijklmnop",
		Auth:     "12345678",
	})
	badResp, _ := handler.Handle(context.Background(), events.APIGatewayV2HTTPRequest{
		RawPath:        "/v1/push/subscriptions",
		Headers:        map[string]string{"X-Jobs-Secret": "super-secret-token-123456"},
		Body:           string(badBody),
		RequestContext: events.APIGatewayV2HTTPRequestContext{HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{Method: http.MethodPost}},
	})
	if badResp.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for http endpoint, got %d", badResp.StatusCode)
	}

	goodBody, _ := json.Marshal(PushSubscription{
		OwnerID:  "user-1",
		DeviceID: "device-android-01",
		Endpoint: "https://fcm.googleapis.com/fcm/send/abc",
		P256dh:   "abcdefghijklmnop",
		Auth:     "12345678",
		Label:    "Pixel",
		Platform: "android",
	})
	okResp, _ := handler.Handle(context.Background(), events.APIGatewayV2HTTPRequest{
		RawPath:        "/v1/push/subscriptions",
		Headers:        map[string]string{"X-Jobs-Secret": "super-secret-token-123456"},
		Body:           string(goodBody),
		RequestContext: events.APIGatewayV2HTTPRequestContext{HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{Method: http.MethodPost}},
	})
	if okResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 for valid subscription, got %d body=%s", okResp.StatusCode, okResp.Body)
	}

	delResp, _ := handler.Handle(context.Background(), events.APIGatewayV2HTTPRequest{
		RawPath:               "/v1/push/subscriptions/device-android-01",
		Headers:               map[string]string{"X-Jobs-Secret": "super-secret-token-123456"},
		QueryStringParameters: map[string]string{"owner_id": "user-1"},
		RequestContext:        events.APIGatewayV2HTTPRequestContext{HTTP: events.APIGatewayV2HTTPRequestContextHTTPDescription{Method: http.MethodDelete}},
	})
	if delResp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 on delete, got %d", delResp.StatusCode)
	}
	if len(repo.items) != 0 {
		t.Fatalf("expected repo empty after delete, got %d", len(repo.items))
	}
}

func TestDispatchFanOutAndPrunesGoneEndpoints(t *testing.T) {
	repo := newFakeRepo()
	_ = repo.Put(context.Background(), PushSubscription{
		OwnerID:  "user-1",
		DeviceID: "device-active-01",
		Endpoint: "https://push.example/active",
		P256dh:   "abcdefghijklmnop",
		Auth:     "12345678",
		Enabled:  true,
	})
	_ = repo.Put(context.Background(), PushSubscription{
		OwnerID:  "user-1",
		DeviceID: "device-stale-02",
		Endpoint: "https://push.example/stale",
		P256dh:   "abcdefghijklmnop",
		Auth:     "12345678",
		Enabled:  true,
	})
	_ = repo.Put(context.Background(), PushSubscription{
		OwnerID:  "user-1",
		DeviceID: "device-error-03",
		Endpoint: "https://push.example/error",
		P256dh:   "abcdefghijklmnop",
		Auth:     "12345678",
		Enabled:  true,
	})

	sender := &fakeSender{
		results: map[string]webpush.SendResult{
			"https://push.example/active": {StatusCode: http.StatusCreated},
			"https://push.example/stale":  {StatusCode: http.StatusGone, Gone: true},
		},
		errs: map[string]error{
			"https://push.example/error": errors.New("temporary timeout"),
		},
	}

	svc := NewService(repo, newFakeScheduler(), sender, "America/La_Paz", nil)
	summary, err := svc.DispatchNotification(context.Background(), DispatchPayload{
		OwnerID: "user-1",
		Title:   "Check-in",
		Body:    "Hora de cerrar el día",
		URL:     "/hoy?checkin=1",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if summary.Attempted != 3 || summary.Sent != 1 || summary.Pruned != 1 || summary.Failed != 1 {
		t.Fatalf("unexpected summary: %+v", summary)
	}
	if _, exists := repo.items["user-1|device-stale-02"]; exists {
		t.Fatalf("expected stale subscription to be pruned")
	}
}

func TestScheduleUpsertAndValidation(t *testing.T) {
	sched := newFakeScheduler()
	svc := NewService(newFakeRepo(), sched, &fakeSender{}, "America/La_Paz", nil)

	err := svc.UpsertReminderSchedule(context.Background(), ScheduleRequest{
		Name:       "rem-abc12345",
		Expression: "cron(45 20 * * ? *)",
		Payload: DispatchPayload{
			OwnerID: "user-1",
			Title:   "Check-in nocturno",
			Body:    "Cierra tu día",
			URL:     "/hoy?checkin=1",
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got := sched.schedules["rem-abc12345"].Timezone; got != "America/La_Paz" {
		t.Fatalf("expected default timezone America/La_Paz, got %s", got)
	}

	if err := svc.UpsertReminderSchedule(context.Background(), ScheduleRequest{
		Name:       "bad",
		Expression: "rate(5 minutes)",
		Payload: DispatchPayload{
			OwnerID: "user-1",
			Title:   "Bad",
			URL:     "https://evil.example",
		},
	}); !errors.Is(err, ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput, got %v", err)
	}

	if err := svc.DeleteReminderSchedule(context.Background(), "rem-abc12345"); err != nil {
		t.Fatalf("unexpected delete error: %v", err)
	}
	if len(sched.schedules) != 0 {
		t.Fatalf("expected schedules empty after delete")
	}
}
