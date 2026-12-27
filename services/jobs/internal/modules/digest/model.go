package digest

import (
	"errors"
	"fmt"
	"strings"
)

const (
	// KindDailyCheckin reminds users who haven't closed their nightly check-in yet.
	KindDailyCheckin = "daily_checkin"
	// KindWeeklyReview sends a Sunday weekly summary push and optionally creates a journal draft.
	KindWeeklyReview = "weekly_review"
)

// ErrInvalidEvent is returned when a digest invocation event is invalid.
var ErrInvalidEvent = errors.New("invalid digest event")

// DigestEvent is the EventBridge Scheduler / manual invocation payload for daily-digest.
type DigestEvent struct {
	Kind               string `json:"kind"`
	ReferenceDate      string `json:"reference_date,omitempty"`
	CreateJournalDraft bool   `json:"create_journal_draft,omitempty"`
	DryRun             bool   `json:"dry_run,omitempty"`
}

// Validate checks event invariants.
func (e *DigestEvent) Validate() error {
	e.Kind = strings.TrimSpace(e.Kind)
	e.ReferenceDate = strings.TrimSpace(e.ReferenceDate)
	switch e.Kind {
	case KindDailyCheckin, KindWeeklyReview:
	default:
		return fmt.Errorf("%w: kind must be daily_checkin or weekly_review", ErrInvalidEvent)
	}
	if e.ReferenceDate != "" && len(e.ReferenceDate) != 10 {
		return fmt.Errorf("%w: reference_date must be YYYY-MM-DD", ErrInvalidEvent)
	}
	return nil
}

// SnapshotResponse matches the JSON returned by public.digest_run_snapshot(text, date).
type SnapshotResponse struct {
	Kind  string          `json:"kind"`
	Users []UserDigestRow `json:"users"`
}

// GoalSnapshot summarizes a cycle goal progress entry.
type GoalSnapshot struct {
	Title       string `json:"title"`
	ProgressPct int    `json:"progress_pct"`
}

// WinSnapshot summarizes a daily win note from the past 7 days.
type WinSnapshot struct {
	LocalDate string `json:"local_date"`
	WinsNote  string `json:"wins_note"`
}

// HabitSnapshot summarizes a top or weak habit in the weekly snapshot.
type HabitSnapshot struct {
	Name    string `json:"name"`
	Rate7d  int    `json:"rate_7d"`
	Done7d  int    `json:"done_7d"`
	Exp7d   int    `json:"expected_7d"`
	Polar   string `json:"polarity"`
	Relapse int    `json:"relapsed_7d"`
}

// UserDigestRow holds per-user aggregated metrics returned by digest_run_snapshot.
type UserDigestRow struct {
	OwnerID     string `json:"owner_id"`
	DisplayName string `json:"display_name"`
	Timezone    string `json:"timezone"`
	LocalDate   string `json:"local_date"`
	CheckinTime string `json:"checkin_time"`

	// daily_checkin fields
	CheckinDone  bool `json:"checkin_done"`
	CheckinScore *int `json:"checkin_score,omitempty"`
	HabitsTotal  int  `json:"habits_total"`
	HabitsDone   int  `json:"habits_done"`
	AvoidPending int  `json:"avoid_pending"`

	// weekly_review fields
	WeekStart           string          `json:"week_start"`
	WeekEnd             string          `json:"week_end"`
	AvgScore            *float64        `json:"avg_score,omitempty"`
	CheckinsCount       int             `json:"checkins_count"`
	WorkoutSessions     int             `json:"workout_sessions"`
	WorkoutVolumeKg     float64         `json:"workout_volume_kg"`
	CleanMealsTotal     int             `json:"clean_meals_total"`
	AvgWaterML          int             `json:"avg_water_ml"`
	ReadingMinutes      int             `json:"reading_minutes"`
	MeditationMinutes   int             `json:"meditation_minutes"`
	ExpenseBOB          float64         `json:"expense_bob"`
	CooldownSavedBOB    float64         `json:"cooldown_saved_bob"`
	TopHabit            *HabitSnapshot  `json:"top_habit,omitempty"`
	WeakHabit           *HabitSnapshot  `json:"weak_habit,omitempty"`
	CycleGoals          []GoalSnapshot  `json:"cycle_goals,omitempty"`
	Wins                []WinSnapshot   `json:"wins,omitempty"`
	WeeklyJournalExists bool            `json:"weekly_journal_exists"`
}

// JournalDraftInsert matches the columns inserted into public.journal_entries via Data API.
type JournalDraftInsert struct {
	OwnerID      string   `json:"owner_id"`
	LocalDate    string   `json:"local_date"`
	Title        string   `json:"title"`
	TemplateKind string   `json:"template_kind"`
	ContentMD    string   `json:"content_md"`
	Tags         []string `json:"tags"`
}

// RunSummary summarizes a single Lambda invocation of daily-digest.
type RunSummary struct {
	Kind               string `json:"kind"`
	DryRun             bool   `json:"dry_run"`
	UsersProcessed     int    `json:"users_processed"`
	SkippedAlreadyDone int    `json:"skipped_already_done"`
	NotificationsSent  int    `json:"notifications_sent"`
	NotificationsFail  int    `json:"notifications_fail"`
	NotificationsPrune int    `json:"notifications_pruned"`
	JournalDraftsMade  int    `json:"journal_drafts_created"`
	JournalDraftsFail  int    `json:"journal_drafts_failed"`
}
