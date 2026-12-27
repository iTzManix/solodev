package backup

import (
	"bytes"
	"compress/gzip"
	"testing"
)

func gzipBytes(t *testing.T, data []byte) []byte {
	t.Helper()
	var buf bytes.Buffer
	zw := gzip.NewWriter(&buf)
	if _, err := zw.Write(data); err != nil {
		t.Fatalf("gzip write: %v", err)
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("gzip close: %v", err)
	}
	return buf.Bytes()
}

func TestParseSingleUserExportAndTopologicalOrder(t *testing.T) {
	raw := []byte(`{
		"schema_version": "solodev-export-v1",
		"exported_at": "2026-12-27T17:00:00Z",
		"owner_id": "user-1",
		"tables": {
			"workout_sets": [{"id":"s1"}, {"id":"s2"}],
			"profiles": [{"owner_id":"user-1","display_name":"Edwin"}],
			"workout_sessions": [{"id":"w1"}],
			"exercises": [{"id":"e1"}],
			"custom_future_table": [{"id":"x1"}]
		}
	}`)

	parsed, err := ParseBackupArchive(raw)
	if err != nil {
		t.Fatalf("unexpected parse error: %v", err)
	}
	if parsed.Compressed || len(parsed.Users) != 1 || parsed.Users[0].DisplayName != "Edwin" {
		t.Fatalf("unexpected parsed metadata: %+v", parsed)
	}

	plan := BuildRestorePlan(parsed)
	if plan.TotalUsers != 1 || plan.TotalRows != 6 {
		t.Fatalf("unexpected plan totals: %+v", plan)
	}

	order := make([]string, 0, len(plan.Users[0].Steps))
	for _, st := range plan.Users[0].Steps {
		order = append(order, st.Table)
	}
	expected := []string{"profiles", "exercises", "workout_sessions", "workout_sets", "custom_future_table"}
	for i, want := range expected {
		if order[i] != want {
			t.Fatalf("step %d: want %s, got %s (full=%v)", i, want, order[i], order)
		}
	}
}

func TestParseGzippedMultiUserBackup(t *testing.T) {
	raw := []byte(`{
		"schema_version": "solodev-backup-v1",
		"exported_at": "2026-12-27T07:00:00Z",
		"users": [
			{"owner_id":"u1","display_name":"A","tables":{"profiles":[{"owner_id":"u1"}],"habits":[{"id":"h1"}]}},
			{"owner_id":"u2","display_name":"B","tables":{"profiles":[{"owner_id":"u2"}]}}
		]
	}`)
	gz := gzipBytes(t, raw)

	parsed, err := ParseBackupArchive(gz)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !parsed.Compressed || len(parsed.Users) != 2 {
		t.Fatalf("unexpected compressed backup result: compressed=%v users=%d", parsed.Compressed, len(parsed.Users))
	}

	plan := BuildRestorePlan(parsed)
	if plan.TotalUsers != 2 || plan.TotalRows != 3 {
		t.Fatalf("unexpected plan totals: %+v", plan)
	}
}

func TestParseRejectsInvalidAndUnsupportedArchives(t *testing.T) {
	if _, err := ParseBackupArchive(nil); err == nil {
		t.Fatalf("expected error on empty archive")
	}
	if _, err := ParseBackupArchive([]byte(`{"schema_version":"unknown-v9"}`)); err == nil {
		t.Fatalf("expected error on unsupported schema_version")
	}
	if _, err := ParseBackupArchive([]byte{0x1f, 0x8b, 0x00, 0x01}); err == nil {
		t.Fatalf("expected error on corrupt gzip")
	}
	if _, err := ParseBackupArchive([]byte(`{"schema_version":"solodev-export-v1"}`)); err == nil {
		t.Fatalf("expected error when tables object is missing")
	}
}
