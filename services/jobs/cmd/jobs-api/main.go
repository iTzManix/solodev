package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/aws/aws-lambda-go/lambda"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/scheduler"
	"github.com/solodev/jobs/internal/modules/reminders"
	"github.com/solodev/jobs/internal/platform/config"
	"github.com/solodev/jobs/internal/platform/webpush"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg, err := config.LoadAPI()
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
	sched := reminders.NewEventBridgeScheduleManager(
		scheduler.NewFromConfig(awsCfg),
		cfg.SchedulerGroup,
		cfg.SchedulerRole,
		cfg.DispatcherARN,
	)
	sender := webpush.NewSender(cfg.VAPIDPublicKey, cfg.VAPIDPrivateKey, cfg.VAPIDSubject)
	service := reminders.NewService(repo, sched, sender, cfg.Timezone, logger)
	handler := reminders.NewHTTPHandler(service, cfg.JobsAPISecret)

	lambda.Start(handler.Handle)
}
