package reminders

import (
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strings"
)

var (
	// ErrInvalidInput is returned when request payloads violate domain constraints.
	ErrInvalidInput = errors.New("invalid input")
	// ErrUnauthorized is returned when the shared secret header does not match.
	ErrUnauthorized = errors.New("unauthorized")

	scheduleNamePattern = regexp.MustCompile(`^[a-zA-Z0-9._-]{4,64}$`)
	deviceIDPattern     = regexp.MustCompile(`^[a-zA-Z0-9._:-]{8,128}$`)
	targetURLPattern    = regexp.MustCompile(`^/[a-zA-Z0-9/_?=&-]*$`)
)

// PushSubscription represents a user's browser Web Push subscription stored in DynamoDB.
type PushSubscription struct {
	OwnerID   string `json:"owner_id"`
	DeviceID  string `json:"device_id"`
	Endpoint  string `json:"endpoint"`
	P256dh    string `json:"p256dh"`
	Auth      string `json:"auth"`
	Label     string `json:"label"`
	Platform  string `json:"platform"`
	Enabled   bool   `json:"enabled"`
	UpdatedAt string `json:"updated_at"`
}

// Validate checks subscription invariants before persistence.
func (s *PushSubscription) Validate() error {
	s.OwnerID = strings.TrimSpace(s.OwnerID)
	s.DeviceID = strings.TrimSpace(s.DeviceID)
	s.Endpoint = strings.TrimSpace(s.Endpoint)
	s.P256dh = strings.TrimSpace(s.P256dh)
	s.Auth = strings.TrimSpace(s.Auth)
	s.Label = strings.TrimSpace(s.Label)
	s.Platform = strings.TrimSpace(s.Platform)

	if s.OwnerID == "" || len(s.OwnerID) > 128 {
		return fmt.Errorf("%w: owner_id is required", ErrInvalidInput)
	}
	if !deviceIDPattern.MatchString(s.DeviceID) {
		return fmt.Errorf("%w: device_id must match [a-zA-Z0-9._:-]{8,128}", ErrInvalidInput)
	}
	parsed, err := url.Parse(s.Endpoint)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" {
		return fmt.Errorf("%w: endpoint must be a valid https URL", ErrInvalidInput)
	}
	if len(s.P256dh) < 16 || len(s.Auth) < 8 {
		return fmt.Errorf("%w: push encryption keys are required", ErrInvalidInput)
	}
	if s.Label == "" {
		s.Label = "Dispositivo"
	}
	if len(s.Label) > 80 {
		s.Label = s.Label[:80]
	}
	switch s.Platform {
	case "android", "desktop", "ios", "other":
	default:
		s.Platform = "other"
	}
	return nil
}

// DispatchPayload is the self-contained JSON delivered by EventBridge Scheduler
// or the test-push endpoint. It never triggers a Postgres connection.
type DispatchPayload struct {
	OwnerID    string `json:"owner_id"`
	ReminderID string `json:"reminder_id,omitempty"`
	Title      string `json:"title"`
	Body       string `json:"body"`
	URL        string `json:"url"`
	Tag        string `json:"tag,omitempty"`
}

// Validate normalizes and verifies notification fields.
func (p *DispatchPayload) Validate() error {
	p.OwnerID = strings.TrimSpace(p.OwnerID)
	p.Title = strings.TrimSpace(p.Title)
	p.Body = strings.TrimSpace(p.Body)
	p.URL = strings.TrimSpace(p.URL)
	p.Tag = strings.TrimSpace(p.Tag)

	if p.OwnerID == "" || len(p.OwnerID) > 128 {
		return fmt.Errorf("%w: owner_id is required", ErrInvalidInput)
	}
	if p.Title == "" || len(p.Title) > 140 {
		return fmt.Errorf("%w: title must be 1..140 characters", ErrInvalidInput)
	}
	if len(p.Body) > 500 {
		return fmt.Errorf("%w: body must be <= 500 characters", ErrInvalidInput)
	}
	if p.URL == "" {
		p.URL = "/hoy"
	}
	if !targetURLPattern.MatchString(p.URL) || strings.HasPrefix(p.URL, "//") {
		return fmt.Errorf("%w: url must be a safe internal path", ErrInvalidInput)
	}
	return nil
}

// ScheduleRequest describes an EventBridge Scheduler schedule to create or update.
type ScheduleRequest struct {
	Name       string          `json:"name"`
	Expression string          `json:"expression"`
	Timezone   string          `json:"timezone"`
	Payload    DispatchPayload `json:"payload"`
}

// Validate verifies schedule name, EventBridge expression, and embedded payload.
func (r *ScheduleRequest) Validate(defaultTimezone string) error {
	r.Name = strings.TrimSpace(r.Name)
	r.Expression = strings.TrimSpace(r.Expression)
	r.Timezone = strings.TrimSpace(r.Timezone)
	if r.Timezone == "" {
		r.Timezone = defaultTimezone
	}

	if err := ValidateScheduleName(r.Name); err != nil {
		return err
	}
	if !strings.HasPrefix(r.Expression, "at(") && !strings.HasPrefix(r.Expression, "cron(") {
		return fmt.Errorf("%w: expression must start with at( or cron(", ErrInvalidInput)
	}
	if !strings.HasSuffix(r.Expression, ")") {
		return fmt.Errorf("%w: expression must end with )", ErrInvalidInput)
	}
	if err := r.Payload.Validate(); err != nil {
		return err
	}
	return nil
}

// ValidateScheduleName enforces EventBridge-safe schedule identifiers.
func ValidateScheduleName(name string) error {
	if !scheduleNamePattern.MatchString(strings.TrimSpace(name)) {
		return fmt.Errorf("%w: schedule name must match [a-zA-Z0-9._-]{4,64}", ErrInvalidInput)
	}
	return nil
}

// NotificationBody is the JSON payload encrypted and sent to the browser push endpoint.
type NotificationBody struct {
	Title string `json:"title"`
	Body  string `json:"body"`
	URL   string `json:"url"`
	Tag   string `json:"tag,omitempty"`
}

// DispatchSummary summarizes a fan-out delivery across a user's devices.
type DispatchSummary struct {
	Attempted int `json:"attempted"`
	Sent      int `json:"sent"`
	Pruned    int `json:"pruned"`
	Failed    int `json:"failed"`
}
