package main

import (
	"bytes"
	"context"
	"log/slog"
	"net/http"
	"os"
	"time"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	"github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/solodev/jobs/internal/modules/backup"
	"github.com/solodev/jobs/internal/platform/amplifydata"
	"github.com/solodev/jobs/internal/platform/config"
)

type s3Uploader struct {
	client *s3.Client
}

func (u *s3Uploader) PutGzipObject(ctx context.Context, bucket, key string, body []byte) error {
	_, err := u.client.PutObject(ctx, &s3.PutObjectInput{
		Bucket:               aws.String(bucket),
		Key:                  aws.String(key),
		Body:                 bytes.NewReader(body),
		ContentType:          aws.String("application/gzip"),
		ServerSideEncryption: types.ServerSideEncryptionAes256,
	})
	return err
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg, err := config.LoadBackup()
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

	httpClient := &http.Client{Timeout: 30 * time.Second}
	exporter := amplifydata.NewClient(cfg.AmplifyBackendURL, region, awsCfg.Credentials, httpClient)
	uploader := &s3Uploader{client: s3.NewFromConfig(awsCfg)}
	service := backup.NewService(exporter, uploader, cfg.BackupBucket, cfg.EnvironmentName, cfg.Timezone)

	lambda.Start(func(ctx context.Context, event backup.BackupEvent) (backup.BackupSummary, error) {
		summary, runErr := service.Run(ctx, event)
		if runErr != nil {
			logger.Error("backup.failed", "error", runErr.Error())
			return backup.BackupSummary{}, runErr
		}
		logger.Info("backup.completed",
			"dry_run", summary.DryRun,
			"bucket", summary.Bucket,
			"key", summary.Key,
			"users_count", summary.UsersCount,
			"raw_bytes", summary.RawBytes,
			"gzip_bytes", summary.GzipBytes,
			"uploaded", summary.Uploaded,
		)
		return summary, nil
	})
}
