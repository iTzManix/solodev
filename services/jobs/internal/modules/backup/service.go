package backup

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

// Exporter retrieves the full multi-user JSON snapshot from Amplify Gen 3 Data API.
type Exporter interface {
	FetchBackupExport(ctx context.Context) ([]byte, error)
}

// ObjectUploader uploads a gzipped backup object to Amazon S3 with AES256 SSE.
type ObjectUploader interface {
	PutGzipObject(ctx context.Context, bucket, key string, body []byte) error
}

// Service orchestrates weekly gzipped JSON backups into a private S3 bucket.
type Service struct {
	exporter        Exporter
	uploader        ObjectUploader
	bucket          string
	environmentName string
	timezone        string
	nowFn           func() time.Time
}

// NewService constructs a weekly backup orchestration service.
func NewService(
	exporter Exporter,
	uploader ObjectUploader,
	bucket, environmentName, timezone string,
) *Service {
	if strings.TrimSpace(environmentName) == "" {
		environmentName = "preview"
	}
	if strings.TrimSpace(timezone) == "" {
		timezone = "America/La_Paz"
	}
	return &Service{
		exporter:        exporter,
		uploader:        uploader,
		bucket:          strings.TrimSpace(bucket),
		environmentName: strings.TrimSpace(environmentName),
		timezone:        strings.TrimSpace(timezone),
		nowFn:           time.Now,
	}
}

type exportEnvelope struct {
	SchemaVersion string            `json:"schema_version"`
	Users         []json.RawMessage `json:"users"`
}

// BuildObjectKey returns the deterministic S3 object key in the configured timezone.
func BuildObjectKey(environmentName string, now time.Time, timezone string) string {
	loc, err := time.LoadLocation(timezone)
	if err != nil {
		loc = time.FixedZone("BOT", -4*3600)
	}
	local := now.In(loc)
	return fmt.Sprintf("backups/%s/%04d/%02d/solodev-backup-%s.json.gz",
		environmentName,
		local.Year(),
		int(local.Month()),
		local.Format("2006-01-02"),
	)
}

// Run fetches the JSON snapshot, compresses it with gzip, and uploads it to S3 unless DryRun is true.
func (s *Service) Run(ctx context.Context, event BackupEvent) (BackupSummary, error) {
	raw, err := s.exporter.FetchBackupExport(ctx)
	if err != nil {
		return BackupSummary{}, fmt.Errorf("fetch backup export: %w", err)
	}

	var env exportEnvelope
	if err := json.Unmarshal(raw, &env); err != nil {
		return BackupSummary{}, fmt.Errorf("validate backup json: %w", err)
	}

	var buf bytes.Buffer
	gz, err := gzip.NewWriterLevel(&buf, gzip.DefaultCompression)
	if err != nil {
		return BackupSummary{}, fmt.Errorf("create gzip writer: %w", err)
	}
	if _, err := gz.Write(raw); err != nil {
		_ = gz.Close()
		return BackupSummary{}, fmt.Errorf("write gzip payload: %w", err)
	}
	if err := gz.Close(); err != nil {
		return BackupSummary{}, fmt.Errorf("finalize gzip payload: %w", err)
	}

	compressed := buf.Bytes()
	key := BuildObjectKey(s.environmentName, s.nowFn(), s.timezone)

	summary := BackupSummary{
		DryRun:     event.DryRun,
		Bucket:     s.bucket,
		Key:        key,
		RawBytes:   len(raw),
		GzipBytes:  len(compressed),
		UsersCount: len(env.Users),
		Uploaded:   false,
	}

	if event.DryRun {
		return summary, nil
	}

	if err := s.uploader.PutGzipObject(ctx, s.bucket, key, compressed); err != nil {
		return BackupSummary{}, fmt.Errorf("upload backup to s3: %w", err)
	}
	summary.Uploaded = true
	return summary, nil
}
