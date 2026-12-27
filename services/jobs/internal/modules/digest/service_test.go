package digest

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/solodev/jobs/internal/modules/reminders"
)

type fakeDataClient struct {
	snapshot SnapshotResponse
	err      error
	drafts   []JournalDraftInsert
}

func (f *fakeDataClient) FetchDigestSnapshot(_ context.Context, _, _ string) (SnapshotResponse, error) {
	if f.err != nil {
		return SnapshotResponse{}, f.err
	}
	return f.snapshot, nil
}

func (f *fakeDataClient) CreateWeeklyJournalDraft(_ context.Context, draft JournalDraftInsert) error {
	f.drafts = append(f.drafts, draft)
	return nil
}

type fakeNotifier struct {
	payloads []reminders.DispatchPayload
}

func (f *fakeNotifier) DispatchNotification(_ context.Context, p reminders.DispatchPayload) (reminders.DispatchSummary, error) {
	f.payloads = append(f.payloads, p)
	return reminders.DispatchSummary{Attempted: 1, Sent: 1}, nil
}

func floatPtr(v float64) *float64 { return &v }

func TestDailyCheckinSkipsCompletedAndSendsPending(t *testing.T) {
	data := &fakeDataClient{
		snapshot: SnapshotResponse{
			Kind: KindDailyCheckin,
			Users: []UserDigestRow{
				{OwnerID: "u1", LocalDate: "2026-12-27", CheckinDone: true},
				{OwnerID: "u2", LocalDate: "2026-12-27", CheckinTime: "20:45", CheckinDone: false, HabitsDone: 4, HabitsTotal: 7, AvoidPending: 2},
			},
		},
	}
	notifier := &fakeNotifier{}
	svc := NewService(data, notifier, nil)

	summary, err := svc.Run(context.Background(), DigestEvent{Kind: KindDailyCheckin})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if summary.UsersProcessed != 2 || summary.SkippedAlreadyDone != 1 || summary.NotificationsSent != 1 {
		t.Fatalf("unexpected summary: %+v", summary)
	}
	if len(notifier.payloads) != 1 || notifier.payloads[0].OwnerID != "u2" {
		t.Fatalf("expected push only for u2, got %+v", notifier.payloads)
	}
	if notifier.payloads[0].URL != "/hoy?checkin=1" {
		t.Fatalf("unexpected URL: %s", notifier.payloads[0].URL)
	}
	if !strings.Contains(notifier.payloads[0].Body, "4/7") {
		t.Fatalf("expected habit progress in body, got %s", notifier.payloads[0].Body)
	}
}

func TestWeeklyReviewCreatesDraftAndPushIdempotently(t *testing.T) {
	data := &fakeDataClient{
		snapshot: SnapshotResponse{
			Kind: KindWeeklyReview,
			Users: []UserDigestRow{
				{
					OwnerID:             "u1",
					LocalDate:           "2026-12-27",
					WeekStart:           "2026-12-21",
					WeekEnd:             "2026-12-27",
					AvgScore:            floatPtr(82.4),
					CheckinsCount:       6,
					WorkoutSessions:     5,
					WorkoutVolumeKg:     18420,
					CleanMealsTotal:     18,
					AvgWaterML:          2800,
					ReadingMinutes:      120,
					MeditationMinutes:   45,
					ExpenseBOB:          420.5,
					CooldownSavedBOB:    180,
					TopHabit:            &HabitSnapshot{Name: "Agua 3 L", Rate7d: 100, Done7d: 7, Exp7d: 7},
					WeakHabit:           &HabitSnapshot{Name: "Lectura 45 m", Rate7d: 43, Done7d: 3, Exp7d: 7},
					CycleGoals:          []GoalSnapshot{{Title: "Startup MVP Go", ProgressPct: 60}},
					Wins:                []WinSnapshot{{LocalDate: "2026-12-26", WinsNote: "Terminé Lambda digest"}},
					WeeklyJournalExists: false,
				},
				{
					OwnerID:             "u2",
					LocalDate:           "2026-12-27",
					WeekStart:           "2026-12-21",
					WeekEnd:             "2026-12-27",
					WeeklyJournalExists: true,
				},
			},
		},
	}
	notifier := &fakeNotifier{}
	svc := NewService(data, notifier, nil)

	summary, err := svc.Run(context.Background(), DigestEvent{
		Kind:               KindWeeklyReview,
		CreateJournalDraft: true,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if summary.JournalDraftsMade != 1 || summary.NotificationsSent != 2 {
		t.Fatalf("unexpected summary: %+v", summary)
	}
	if len(data.drafts) != 1 || data.drafts[0].OwnerID != "u1" {
		t.Fatalf("expected exactly one draft for u1, got %+v", data.drafts)
	}
	md := data.drafts[0].ContentMD
	for _, heading := range []string{
		"## Resumen automático",
		"## Victorias de la semana",
		"## ¿Qué no salió como esperaba y por qué?",
		"## Avance en mis metas Top 3",
		"## Foco para la próxima semana",
		"Startup MVP Go",
		"Terminé Lambda digest",
		"Bs 420.50",
	} {
		if !strings.Contains(md, heading) {
			t.Fatalf("expected markdown to contain %q, got:\n%s", heading, md)
		}
	}
	if notifier.payloads[0].URL != "/resumen?tab=semanal" {
		t.Fatalf("unexpected URL: %s", notifier.payloads[0].URL)
	}
}

func TestDryRunSkipsSideEffectsAndInvalidKindRejected(t *testing.T) {
	data := &fakeDataClient{
		snapshot: SnapshotResponse{
			Kind: KindWeeklyReview,
			Users: []UserDigestRow{
				{OwnerID: "u1", LocalDate: "2026-12-27", WeeklyJournalExists: false},
			},
		},
	}
	notifier := &fakeNotifier{}
	svc := NewService(data, notifier, nil)

	summary, err := svc.Run(context.Background(), DigestEvent{
		Kind:               KindWeeklyReview,
		CreateJournalDraft: true,
		DryRun:             true,
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if summary.UsersProcessed != 1 || summary.NotificationsSent != 0 || summary.JournalDraftsMade != 0 {
		t.Fatalf("unexpected dry run summary: %+v", summary)
	}
	if len(data.drafts) != 0 || len(notifier.payloads) != 0 {
		t.Fatalf("expected zero side effects in dry run")
	}

	if _, err := svc.Run(context.Background(), DigestEvent{Kind: "bogus"}); !errors.Is(err, ErrInvalidEvent) {
		t.Fatalf("expected ErrInvalidEvent, got %v", err)
	}
}
