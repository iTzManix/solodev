package reminders

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/scheduler"
	"github.com/aws/aws-sdk-go-v2/service/scheduler/types"
)

// ScheduleManager abstracts EventBridge Scheduler operations.
type ScheduleManager interface {
	Upsert(ctx context.Context, req ScheduleRequest) error
	Delete(ctx context.Context, name string) error
}

// EventBridgeScheduleManager creates, updates, and deletes schedules targeting reminder-dispatcher.
type EventBridgeScheduleManager struct {
	client        *scheduler.Client
	groupName     string
	roleARN       string
	dispatcherARN string
}

// NewEventBridgeScheduleManager constructs an EventBridge Scheduler adapter.
func NewEventBridgeScheduleManager(
	client *scheduler.Client,
	groupName, roleARN, dispatcherARN string,
) *EventBridgeScheduleManager {
	return &EventBridgeScheduleManager{
		client:        client,
		groupName:     groupName,
		roleARN:       roleARN,
		dispatcherARN: dispatcherARN,
	}
}

func (m *EventBridgeScheduleManager) Upsert(ctx context.Context, req ScheduleRequest) error {
	payloadBytes, err := json.Marshal(req.Payload)
	if err != nil {
		return fmt.Errorf("marshal schedule payload: %w", err)
	}

	actionAfter := types.ActionAfterCompletionNone
	if strings.HasPrefix(req.Expression, "at(") {
		actionAfter = types.ActionAfterCompletionDelete
	}

	target := &types.Target{
		Arn:     aws.String(m.dispatcherARN),
		RoleArn: aws.String(m.roleARN),
		Input:   aws.String(string(payloadBytes)),
	}
	flexWindow := &types.FlexibleTimeWindow{
		Mode: types.FlexibleTimeWindowModeOff,
	}

	_, err = m.client.CreateSchedule(ctx, &scheduler.CreateScheduleInput{
		Name:                       aws.String(req.Name),
		GroupName:                  aws.String(m.groupName),
		ScheduleExpression:         aws.String(req.Expression),
		ScheduleExpressionTimezone: aws.String(req.Timezone),
		FlexibleTimeWindow:         flexWindow,
		ActionAfterCompletion:      actionAfter,
		State:                      types.ScheduleStateEnabled,
		Target:                     target,
	})
	if err == nil {
		return nil
	}

	var conflictErr *types.ConflictException
	if !errors.As(err, &conflictErr) {
		return fmt.Errorf("create schedule %s: %w", req.Name, err)
	}

	_, updateErr := m.client.UpdateSchedule(ctx, &scheduler.UpdateScheduleInput{
		Name:                       aws.String(req.Name),
		GroupName:                  aws.String(m.groupName),
		ScheduleExpression:         aws.String(req.Expression),
		ScheduleExpressionTimezone: aws.String(req.Timezone),
		FlexibleTimeWindow:         flexWindow,
		ActionAfterCompletion:      actionAfter,
		State:                      types.ScheduleStateEnabled,
		Target:                     target,
	})
	if updateErr != nil {
		return fmt.Errorf("update schedule %s: %w", req.Name, updateErr)
	}
	return nil
}

func (m *EventBridgeScheduleManager) Delete(ctx context.Context, name string) error {
	_, err := m.client.DeleteSchedule(ctx, &scheduler.DeleteScheduleInput{
		Name:      aws.String(name),
		GroupName: aws.String(m.groupName),
	})
	if err == nil {
		return nil
	}

	var notFoundErr *types.ResourceNotFoundException
	if errors.As(err, &notFoundErr) {
		return nil
	}
	return fmt.Errorf("delete schedule %s: %w", name, err)
}
