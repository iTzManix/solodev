package config

import (
	"fmt"
	"os"
	"strings"
)

const DefaultTimezone = "America/La_Paz"

// Config holds runtime configuration for the jobs Lambda functions.
type Config struct {
	DynamoDBTable     string
	SchedulerGroup    string
	SchedulerRole     string
	DispatcherARN     string
	JobsAPISecret     string
	VAPIDPublicKey    string
	VAPIDPrivateKey   string
	VAPIDSubject      string
	AmplifyBackendURL string
	BackupBucket      string
	EnvironmentName   string
	AWSRegion         string
	Timezone          string
}

// LoadAPI reads and validates configuration required by cmd/jobs-api.
func LoadAPI() (Config, error) {
	cfg := loadBase()
	missing := []string{}
	if cfg.DynamoDBTable == "" {
		missing = append(missing, "DYNAMODB_TABLE")
	}
	if cfg.SchedulerGroup == "" {
		missing = append(missing, "SCHEDULER_GROUP")
	}
	if cfg.SchedulerRole == "" {
		missing = append(missing, "SCHEDULER_ROLE_ARN")
	}
	if cfg.DispatcherARN == "" {
		missing = append(missing, "DISPATCHER_ARN")
	}
	if len(cfg.JobsAPISecret) < 16 {
		missing = append(missing, "JOBS_API_SECRET(>=16 chars)")
	}
	if cfg.VAPIDPublicKey == "" {
		missing = append(missing, "VAPID_PUBLIC_KEY")
	}
	if cfg.VAPIDPrivateKey == "" {
		missing = append(missing, "VAPID_PRIVATE_KEY")
	}
	if cfg.VAPIDSubject == "" {
		missing = append(missing, "VAPID_SUBJECT")
	}
	if len(missing) > 0 {
		return Config{}, fmt.Errorf("missing required env vars: %s", strings.Join(missing, ", "))
	}
	return cfg, nil
}

// LoadDispatcher reads and validates configuration required by cmd/reminder-dispatcher.
func LoadDispatcher() (Config, error) {
	cfg := loadBase()
	missing := []string{}
	if cfg.DynamoDBTable == "" {
		missing = append(missing, "DYNAMODB_TABLE")
	}
	if cfg.VAPIDPublicKey == "" {
		missing = append(missing, "VAPID_PUBLIC_KEY")
	}
	if cfg.VAPIDPrivateKey == "" {
		missing = append(missing, "VAPID_PRIVATE_KEY")
	}
	if cfg.VAPIDSubject == "" {
		missing = append(missing, "VAPID_SUBJECT")
	}
	if len(missing) > 0 {
		return Config{}, fmt.Errorf("missing required env vars: %s", strings.Join(missing, ", "))
	}
	return cfg, nil
}

// LoadDigest reads and validates configuration required by cmd/daily-digest.
func LoadDigest() (Config, error) {
	cfg := loadBase()
	missing := []string{}
	if cfg.DynamoDBTable == "" {
		missing = append(missing, "DYNAMODB_TABLE")
	}
	if cfg.VAPIDPublicKey == "" {
		missing = append(missing, "VAPID_PUBLIC_KEY")
	}
	if cfg.VAPIDPrivateKey == "" {
		missing = append(missing, "VAPID_PRIVATE_KEY")
	}
	if cfg.VAPIDSubject == "" {
		missing = append(missing, "VAPID_SUBJECT")
	}
	if cfg.AmplifyBackendURL == "" {
		missing = append(missing, "AMPLIFY_BACKEND_URL")
	}
	if len(missing) > 0 {
		return Config{}, fmt.Errorf("missing required env vars: %s", strings.Join(missing, ", "))
	}
	return cfg, nil
}

// LoadBackup reads and validates configuration required by cmd/weekly-backup.
func LoadBackup() (Config, error) {
	cfg := loadBase()
	missing := []string{}
	if cfg.AmplifyBackendURL == "" {
		missing = append(missing, "AMPLIFY_BACKEND_URL")
	}
	if cfg.BackupBucket == "" {
		missing = append(missing, "BACKUP_BUCKET")
	}
	if len(missing) > 0 {
		return Config{}, fmt.Errorf("missing required env vars: %s", strings.Join(missing, ", "))
	}
	return cfg, nil
}

func loadBase() Config {
	tz := strings.TrimSpace(os.Getenv("TIMEZONE"))
	if tz == "" {
		tz = DefaultTimezone
	}
	envName := strings.TrimSpace(os.Getenv("ENVIRONMENT_NAME"))
	if envName == "" {
		envName = "preview"
	}
	region := strings.TrimSpace(os.Getenv("AWS_REGION"))
	if region == "" {
		region = strings.TrimSpace(os.Getenv("AWS_DEFAULT_REGION"))
	}
	return Config{
		DynamoDBTable:     strings.TrimSpace(os.Getenv("DYNAMODB_TABLE")),
		SchedulerGroup:    strings.TrimSpace(os.Getenv("SCHEDULER_GROUP")),
		SchedulerRole:     strings.TrimSpace(os.Getenv("SCHEDULER_ROLE_ARN")),
		DispatcherARN:     strings.TrimSpace(os.Getenv("DISPATCHER_ARN")),
		JobsAPISecret:     strings.TrimSpace(os.Getenv("JOBS_API_SECRET")),
		VAPIDPublicKey:    strings.TrimSpace(os.Getenv("VAPID_PUBLIC_KEY")),
		VAPIDPrivateKey:   strings.TrimSpace(os.Getenv("VAPID_PRIVATE_KEY")),
		VAPIDSubject:      strings.TrimSpace(os.Getenv("VAPID_SUBJECT")),
		AmplifyBackendURL: strings.TrimSpace(os.Getenv("AMPLIFY_BACKEND_URL")),
		BackupBucket:      strings.TrimSpace(os.Getenv("BACKUP_BUCKET")),
		EnvironmentName:   envName,
		AWSRegion:         region,
		Timezone:          tz,
	}
}
