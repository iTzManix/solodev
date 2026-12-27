package main

import (
	"context"
	"log/slog"
	"os"

	"github.com/aws/aws-lambda-go/lambda"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/solodev/jobs/internal/modules/digest"
	"github.com/solodev/jobs/internal/modules/reminders"
	"github.com/solodev/jobs/internal/platform/amplifydata"
	"github.com/solodev/jobs/internal/platform/config"
	"github.com/solodev/jobs/internal/platform/webpush"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg, err := config.LoadDigest()
	if err != nil {
		logger.Error("config.load_failed", "error", err.Error())
		os.Exit(1)
	}

	awsCfg, err := awsconfig.LoadDefaultConfig(context.Background())
	if err != nil {
		logger.Error("aws.config_failed", "error", err.Error())
		os.Exit(1)
	}

	region := cfg.AWSRegion
	if region == "" {
		region = awsCfg.Region
	}

	repo := reminders.NewDynamoSubscriptionRepository(dynamodb.NewFromConfig(awsCfg), cfg.DynamoDBTable)
	sender := webpush.NewSender(cfg.VAPIDPublicKey, cfg.VAPIDPrivateKey, cfg.VAPIDSubject)
	notifier := reminders.NewService(repo, nil, sender, cfg.Timezone, logger)
	dataClient := amplifydata.NewClient(cfg.AmplifyBackendURL, region, awsCfg.Credentials, nil)
	service := digest.NewService(dataClient, notifier, logger)

	lambda.Start(func(ctx context.Context, event digest.DigestEvent) (digest.RunSummary, error) {
		summary, runErr := service.Run(ctx, event)
		if runErr != nil {
			logger.Error("digest.failed", "kind", event.Kind, "error", runErr.Error())
			return digest.RunSummary{}, runErr
		}
		logger.Info("digest.completed",
			"kind", summary.Kind,
			"dry_run", summary.DryRun,
			"users_processed", summary.UsersProcessed,
			"skipped_done", summary.SkippedAlreadyDone,
			"push_sent", summary.NotificationsSent,
			"push_pruned", summary.NotificationsPrune,
			"push_failed", summary.NotificationsFail,
			"drafts_created", summary.JournalDraftsMade,
			"drafts_failed", summary.JournalDraftsFail,
		)
		return summary, nil
	})
}
