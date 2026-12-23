package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/aws/aws-lambda-go/lambda"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/solodev/jobs/internal/modules/reminders"
	"github.com/solodev/jobs/internal/platform/config"
	"github.com/solodev/jobs/internal/platform/webpush"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg, err := config.LoadDispatcher()
	if err != nil {
		logger.Error("config.load_failed", "error", err.Error())
		os.Exit(1)
	}

	awsCfg, err := awsconfig.LoadDefaultConfig(context.Background())
	if err != nil {
		logger.Error("aws.config_failed", "error", err.Error())
		os.Exit(1)
	}

	repo := reminders.NewDynamoSubscriptionRepository(dynamodb.NewFromConfig(awsCfg), cfg.DynamoDBTable)
	sender := webpush.NewSender(cfg.VAPIDPublicKey, cfg.VAPIDPrivateKey, cfg.VAPIDSubject)
	service := reminders.NewService(repo, nil, sender, cfg.Timezone, logger)

	lambda.Start(func(ctx context.Context, payload reminders.DispatchPayload) (reminders.DispatchSummary, error) {
		summary, dispatchErr := service.DispatchNotification(ctx, payload)
		if dispatchErr != nil {
			logger.Error("dispatch.failed", "reminder_id", payload.ReminderID, "error", dispatchErr.Error())
			return reminders.DispatchSummary{}, dispatchErr
		}
		logger.Info("dispatch.completed",
			"reminder_id", payload.ReminderID,
			"attempted", summary.Attempted,
			"sent", summary.Sent,
			"pruned", summary.Pruned,
			"failed", summary.Failed,
		)
		return summary, nil
	})
}
