package reminders

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"

	"github.com/solodev/jobs/internal/platform/webpush"
)

// PushSender transmits a single Web Push payload.
type PushSender interface {
	Send(ctx context.Context, target webpush.Target, payload []byte) (webpush.SendResult, error)
}

// Service orchestrates push subscriptions, EventBridge schedules, and fan-out dispatch.
type Service struct {
	repo            SubscriptionRepository
	schedules       ScheduleManager
	sender          PushSender
	defaultTimezone string
	logger          *slog.Logger
}

// NewService wires reminders domain dependencies.
func NewService(
	repo SubscriptionRepository,
	schedules ScheduleManager,
	sender PushSender,
	defaultTimezone string,
	logger *slog.Logger,
) *Service {
	if logger == nil {
		logger = slog.Default()
	}
	return &Service{
		repo:            repo,
		schedules:       schedules,
		sender:          sender,
		defaultTimezone: defaultTimezone,
		logger:          logger,
	}
}

// RegisterSubscription validates and saves a device's Web Push subscription.
func (s *Service) RegisterSubscription(ctx context.Context, sub PushSubscription) error {
	sub.Enabled = true
	if err := sub.Validate(); err != nil {
		return err
	}
	return s.repo.Put(ctx, sub)
}

// RemoveSubscription deletes a device subscription owned by ownerID.
func (s *Service) RemoveSubscription(ctx context.Context, ownerID, deviceID string) error {
	ownerID = strings.TrimSpace(ownerID)
	deviceID = strings.TrimSpace(deviceID)
	if ownerID == "" || !deviceIDPattern.MatchString(deviceID) {
		return fmt.Errorf("%w: owner_id and valid device_id are required", ErrInvalidInput)
	}
	return s.repo.Delete(ctx, ownerID, deviceID)
}

// UpsertReminderSchedule validates and creates/updates an EventBridge schedule.
func (s *Service) UpsertReminderSchedule(ctx context.Context, req ScheduleRequest) error {
	if s.schedules == nil {
		return errors.New("schedule manager not configured")
	}
	if err := req.Validate(s.defaultTimezone); err != nil {
		return err
	}
	return s.schedules.Upsert(ctx, req)
}

// DeleteReminderSchedule deletes an EventBridge schedule by name (idempotent).
func (s *Service) DeleteReminderSchedule(ctx context.Context, name string) error {
	if s.schedules == nil {
		return errors.New("schedule manager not configured")
	}
	if err := ValidateScheduleName(name); err != nil {
		return err
	}
	return s.schedules.Delete(ctx, name)
}

// DispatchNotification fans out a notification across all active subscriptions of ownerID
// and prunes endpoints that return HTTP 404 or 410.
func (s *Service) DispatchNotification(ctx context.Context, payload DispatchPayload) (DispatchSummary, error) {
	if err := payload.Validate(); err != nil {
		return DispatchSummary{}, err
	}

	subs, err := s.repo.ListByOwner(ctx, payload.OwnerID)
	if err != nil {
		return DispatchSummary{}, err
	}

	bodyBytes, err := json.Marshal(NotificationBody{
		Title: payload.Title,
		Body:  payload.Body,
		URL:   payload.URL,
		Tag:   payload.Tag,
	})
	if err != nil {
		return DispatchSummary{}, fmt.Errorf("marshal notification body: %w", err)
	}

	summary := DispatchSummary{Attempted: len(subs)}
	for _, sub := range subs {
		result, sendErr := s.sender.Send(ctx, webpush.Target{
			Endpoint: sub.Endpoint,
			P256dh:   sub.P256dh,
			Auth:     sub.Auth,
		}, bodyBytes)

		if sendErr != nil {
			summary.Failed++
			s.logger.Warn("webpush.send_failed",
				"device_id", sub.DeviceID,
				"error", sendErr.Error(),
			)
			continue
		}

		if result.Gone {
			summary.Pruned++
			if delErr := s.repo.Delete(ctx, sub.OwnerID, sub.DeviceID); delErr != nil {
				s.logger.Warn("webpush.prune_failed",
					"device_id", sub.DeviceID,
					"error", delErr.Error(),
				)
			}
			continue
		}

		summary.Sent++
	}

	return summary, nil
}
