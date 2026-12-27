package backup

import (
	"bytes"
	"compress/gzip"
	"context"
	"io"
	"strings"
	"testing"
	"time"
)

type fakeExporter struct {
	raw []byte
}

func (f *fakeExporter) FetchBackupExport(_ context.Context) ([]byte, error) {
	return f.raw, nil
}

type fakeUploader struct {
	bucket string
	key    string
	body   []byte
	calls  int
}

func (f *fakeUploader) PutGzipObject(_ context.Context, bucket, key string, body []byte) error {
	f.calls++
	f.bucket = bucket
	f.key = key
	f.body = append([]byte(nil), body...)
	return nil
}

func TestRunCompressesAndUploadsBackup(t *testing.T) {
	payload := []byte(`{"schema_version":"solodev-backup-v1","exported_at":"2026-12-27T07:00:00Z","users":[{"owner_id":"u1"},{"owner_id":"u2"}]}`)
	uploader := &fakeUploader{}
	svc := NewService(&fakeExporter{raw: payload}, uploader, "solodev-backups-test", "preview", "America/La_Paz")
	// 2026-12-27 07:00 UTC == 2026-12-27 03:00 America/La_Paz
	svc.nowFn = func() time.Time { return time.Date(2026, 12, 27, 7, 0, 0, 0, time.UTC) }

	summary, err := svc.Run(context.Background(), BackupEvent{DryRun: false})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !summary.Uploaded || uploader.calls != 1 {
		t.Fatalf("expected upload once, got summary=%+v calls=%d", summary, uploader.calls)
	}
	if summary.UsersCount != 2 || summary.RawBytes != len(payload) || summary.GzipBytes <= 0 {
		t.Fatalf("unexpected summary counts: %+v", summary)
	}
	if summary.Key != "backups/preview/2026/12/solodev-backup-2026-12-27.json.gz" {
		t.Fatalf("unexpected S3 key: %s", summary.Key)
	}

	// Verify gzip payload decompresses to exact original JSON
	zr, err := gzip.NewReader(bytes.NewReader(uploader.body))
	if err != nil {
		t.Fatalf("open gzip: %v", err)
	}
	decompressed, err := io.ReadAll(zr)
	_ = zr.Close()
	if err != nil {
		t.Fatalf("read gzip: %v", err)
	}
	if string(decompressed) != string(payload) {
		t.Fatalf("roundtrip mismatch: %s", string(decompressed))
	}
}

func TestRunDryRunSkipsUploadAndUsesLaPazDate(t *testing.T) {
	payload := []byte(`{"schema_version":"solodev-backup-v1","users":[{"owner_id":"u1"}]}`)
	uploader := &fakeUploader{}
	svc := NewService(&fakeExporter{raw: payload}, uploader, "solodev-backups-test", "production", "America/La_Paz")
	// 2026-12-28 02:30 UTC == 2026-12-27 22:30 America/La_Paz
	svc.nowFn = func() time.Time { return time.Date(2026, 12, 28, 2, 30, 0, 0, time.UTC) }

	summary, err := svc.Run(context.Background(), BackupEvent{DryRun: true})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if summary.Uploaded || uploader.calls != 0 {
		t.Fatalf("expected no upload in dry_run")
	}
	if !strings.HasSuffix(summary.Key, "solodev-backup-2026-12-27.json.gz") {
		t.Fatalf("expected La Paz date 2026-12-27, got %s", summary.Key)
	}
}
