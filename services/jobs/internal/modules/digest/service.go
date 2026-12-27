package digest

import (
	"context"
	"fmt"
	"log/slog"
	"math"
	"strings"

	"github.com/solodev/jobs/internal/modules/reminders"
)

// DataClient reads the aggregated digest snapshot and optionally inserts a journal draft.
type DataClient interface {
	FetchDigestSnapshot(ctx context.Context, kind, referenceDate string) (SnapshotResponse, error)
	CreateWeeklyJournalDraft(ctx context.Context, draft JournalDraftInsert) error
}

// Notifier fans out Web Push notifications for a user (satisfied by *reminders.Service).
type Notifier interface {
	DispatchNotification(ctx context.Context, payload reminders.DispatchPayload) (reminders.DispatchSummary, error)
}

// Service orchestrates daily check-in nudges and Sunday weekly review digests.
type Service struct {
	data     DataClient
	notifier Notifier
	logger   *slog.Logger
}

// NewService creates a new digest orchestration service.
func NewService(data DataClient, notifier Notifier, logger *slog.Logger) *Service {
	if logger == nil {
		logger = slog.Default()
	}
	return &Service{
		data:     data,
		notifier: notifier,
		logger:   logger,
	}
}

// Run executes a single daily_checkin or weekly_review job.
func (s *Service) Run(ctx context.Context, event DigestEvent) (RunSummary, error) {
	if err := event.Validate(); err != nil {
		return RunSummary{}, err
	}

	snapshot, err := s.data.FetchDigestSnapshot(ctx, event.Kind, event.ReferenceDate)
	if err != nil {
		return RunSummary{}, fmt.Errorf("fetch digest snapshot: %w", err)
	}

	summary := RunSummary{
		Kind:           event.Kind,
		DryRun:         event.DryRun,
		UsersProcessed: len(snapshot.Users),
	}

	for _, user := range snapshot.Users {
		switch event.Kind {
		case KindDailyCheckin:
			if user.CheckinDone {
				summary.SkippedAlreadyDone++
				continue
			}
			payload := buildDailyCheckinPayload(user)
			if !event.DryRun {
				res, dispatchErr := s.notifier.DispatchNotification(ctx, payload)
				if dispatchErr != nil {
					summary.NotificationsFail++
					s.logger.Warn("digest.daily.push_failed", "error", dispatchErr.Error())
				} else {
					summary.NotificationsSent += res.Sent
					summary.NotificationsFail += res.Failed
					summary.NotificationsPrune += res.Pruned
				}
			}

		case KindWeeklyReview:
			if event.CreateJournalDraft && !user.WeeklyJournalExists && !event.DryRun {
				draft := JournalDraftInsert{
					OwnerID:      user.OwnerID,
					LocalDate:    firstNonEmpty(user.WeekEnd, user.LocalDate),
					Title:        fmt.Sprintf("Revisión semanal (%s → %s)", user.WeekStart, firstNonEmpty(user.WeekEnd, user.LocalDate)),
					TemplateKind: "weekly_review",
					ContentMD:    BuildWeeklyReviewMarkdown(user),
					Tags:         []string{"revision-semanal", "automatica"},
				}
				if draftErr := s.data.CreateWeeklyJournalDraft(ctx, draft); draftErr != nil {
					summary.JournalDraftsFail++
					s.logger.Warn("digest.weekly.draft_failed", "error", draftErr.Error())
				} else {
					summary.JournalDraftsMade++
				}
			}

			payload := buildWeeklyReviewPayload(user)
			if !event.DryRun {
				res, dispatchErr := s.notifier.DispatchNotification(ctx, payload)
				if dispatchErr != nil {
					summary.NotificationsFail++
					s.logger.Warn("digest.weekly.push_failed", "error", dispatchErr.Error())
				} else {
					summary.NotificationsSent += res.Sent
					summary.NotificationsFail += res.Failed
					summary.NotificationsPrune += res.Pruned
				}
			}
		}
	}

	return summary, nil
}

func buildDailyCheckinPayload(user UserDigestRow) reminders.DispatchPayload {
	checkinTime := firstNonEmpty(user.CheckinTime, "20:45")
	title := fmt.Sprintf("Check-in nocturno (%s)", checkinTime)

	parts := []string{"Te falta cerrar tu día"}
	if user.HabitsTotal > 0 {
		parts = append(parts, fmt.Sprintf("Llevas %d/%d hábitos", user.HabitsDone, user.HabitsTotal))
	}
	if user.AvoidPending > 0 {
		parts = append(parts, fmt.Sprintf("%d anti-hábito(s) por confirmar", user.AvoidPending))
	} else {
		parts = append(parts, "Confirma tus anti-hábitos en 1 toque")
	}

	return reminders.DispatchPayload{
		OwnerID: user.OwnerID,
		Title:   title,
		Body:    truncate(strings.Join(parts, " · "), 480),
		URL:     "/hoy?checkin=1",
		Tag:     "solodev-daily-checkin-" + user.LocalDate,
	}
}

func buildWeeklyReviewPayload(user UserDigestRow) reminders.DispatchPayload {
	parts := []string{}
	if user.AvgScore != nil {
		parts = append(parts, fmt.Sprintf("Punteo prom. %d/100", int(math.Round(*user.AvgScore))))
	}
	if user.WorkoutSessions > 0 {
		label := "entreno"
		if user.WorkoutSessions != 1 {
			label = "entrenos"
		}
		parts = append(parts, fmt.Sprintf("%d %s", user.WorkoutSessions, label))
	}
	if user.CleanMealsTotal > 0 {
		parts = append(parts, fmt.Sprintf("%d comidas limpias", user.CleanMealsTotal))
	}
	mindTotal := user.ReadingMinutes + user.MeditationMinutes
	if mindTotal > 0 {
		parts = append(parts, fmt.Sprintf("%d min mente", mindTotal))
	}
	if user.ExpenseBOB > 0 {
		parts = append(parts, fmt.Sprintf("Gasto Bs %.0f", math.Round(user.ExpenseBOB)))
	}
	if len(parts) == 0 {
		parts = append(parts, "Revisa tus tendencias de los últimos 7 días y fija tu foco.")
	}

	return reminders.DispatchPayload{
		OwnerID: user.OwnerID,
		Title:   "Revisión semanal lista",
		Body:    truncate(strings.Join(parts, " · "), 480),
		URL:     "/resumen?tab=semanal",
		Tag:     "solodev-weekly-review-" + firstNonEmpty(user.WeekEnd, user.LocalDate),
	}
}

// BuildWeeklyReviewMarkdown generates a deterministic Spanish Markdown draft matching
// the structure of JOURNAL_TEMPLATES.weekly_review without using AI.
func BuildWeeklyReviewMarkdown(user UserDigestRow) string {
	var b strings.Builder

	fmt.Fprintf(&b, "## Resumen automático (7 días: %s → %s)\n", user.WeekStart, firstNonEmpty(user.WeekEnd, user.LocalDate))
	if user.AvgScore != nil {
		fmt.Fprintf(&b, "- **Punteo promedio:** %d / 100 (%d check-ins)\n", int(math.Round(*user.AvgScore)), user.CheckinsCount)
	} else {
		fmt.Fprintf(&b, "- **Check-ins cerrados:** %d / 7\n", user.CheckinsCount)
	}
	fmt.Fprintf(&b, "- **Ejercicio:** %d sesiones (%.0f kg de volumen)\n", user.WorkoutSessions, math.Round(user.WorkoutVolumeKg))
	fmt.Fprintf(&b, "- **Nutrición:** %d comidas limpias · agua prom. %d ml/día\n", user.CleanMealsTotal, user.AvgWaterML)
	fmt.Fprintf(&b, "- **Mente:** %d min lectura · %d min meditación\n", user.ReadingMinutes, user.MeditationMinutes)
	fmt.Fprintf(&b, "- **Dinero:** gasto Bs %.2f · ahorro Regla 48 h Bs %.2f\n", user.ExpenseBOB, user.CooldownSavedBOB)
	if user.TopHabit != nil {
		fmt.Fprintf(&b, "- **Hábito más fuerte:** %s (%d%% · %d/%d)\n", user.TopHabit.Name, user.TopHabit.Rate7d, user.TopHabit.Done7d, user.TopHabit.Exp7d)
	}
	if user.WeakHabit != nil {
		fmt.Fprintf(&b, "- **Hábito a reforzar:** %s (%d%% · %d/%d)\n", user.WeakHabit.Name, user.WeakHabit.Rate7d, user.WeakHabit.Done7d, user.WeakHabit.Exp7d)
	}

	b.WriteString("\n## Victorias de la semana\n")
	if len(user.Wins) > 0 {
		for _, w := range user.Wins {
			note := strings.TrimSpace(w.WinsNote)
			if note == "" {
				continue
			}
			fmt.Fprintf(&b, "- **%s:** %s\n", w.LocalDate, note)
		}
	} else {
		b.WriteString("- \n")
	}

	b.WriteString("\n## ¿Qué no salió como esperaba y por qué?\n- \n")

	b.WriteString("\n## Avance en mis metas Top 3\n")
	if len(user.CycleGoals) > 0 {
		for _, g := range user.CycleGoals {
			fmt.Fprintf(&b, "- **%s** (%d%%)\n", g.Title, g.ProgressPct)
		}
	} else {
		b.WriteString("- \n")
	}

	b.WriteString("\n## Foco para la próxima semana\n- \n")

	return b.String()
}

func firstNonEmpty(a, b string) string {
	if strings.TrimSpace(a) != "" {
		return strings.TrimSpace(a)
	}
	return strings.TrimSpace(b)
}

func truncate(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max-1]) + "…"
}
