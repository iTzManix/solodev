package amplifydata

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/solodev/jobs/internal/modules/digest"
)

func TestClientSignsRequestsWithAmplifyGen3Service(t *testing.T) {
	var authHeader string
	var apiKeyHeader string
	var gotPath string
	var gotBody map[string]any

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		authHeader = r.Header.Get("Authorization")
		apiKeyHeader = r.Header.Get("apikey")
		gotPath = r.URL.Path
		raw, _ := io.ReadAll(r.Body)
		_ = json.Unmarshal(raw, &gotBody)

		if r.URL.Path == "/rest/rpc/digest_run_snapshot" {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"kind":"daily_checkin","users":[{"owner_id":"u1","local_date":"2026-12-27","checkin_done":false}]}`))
			return
		}
		w.WriteHeader(http.StatusCreated)
	}))
	defer srv.Close()

	provider := credentials.NewStaticCredentialsProvider("AKIAEXAMPLE", "SECRETEXAMPLE", "")
	client := NewClient(srv.URL, "us-east-2", provider, srv.Client())

	snap, err := client.FetchDigestSnapshot(context.Background(), digest.KindDailyCheckin, "2026-12-27")
	if err != nil {
		t.Fatalf("FetchDigestSnapshot failed: %v", err)
	}
	if gotPath != "/rest/rpc/digest_run_snapshot" {
		t.Fatalf("unexpected path: %s", gotPath)
	}
	if apiKeyHeader != "" {
		t.Fatalf("expected no apikey header on SigV4 request, got %q", apiKeyHeader)
	}
	if !strings.Contains(authHeader, "/us-east-2/amplifygen3/aws4_request") {
		t.Fatalf("expected SigV4 credential scope for us-east-2/amplifygen3, got %q", authHeader)
	}
	if gotBody["p_kind"] != "daily_checkin" || gotBody["p_reference_date"] != "2026-12-27" {
		t.Fatalf("unexpected body: %+v", gotBody)
	}
	if len(snap.Users) != 1 || snap.Users[0].OwnerID != "u1" {
		t.Fatalf("unexpected snapshot: %+v", snap)
	}

	err = client.CreateWeeklyJournalDraft(context.Background(), digest.JournalDraftInsert{
		OwnerID:      "u1",
		LocalDate:    "2026-12-27",
		Title:        "Revisión semanal",
		TemplateKind: "weekly_review",
		ContentMD:    "## Resumen",
		Tags:         []string{"revision-semanal"},
	})
	if err != nil {
		t.Fatalf("CreateWeeklyJournalDraft failed: %v", err)
	}
	if gotPath != "/rest/journal_entries" {
		t.Fatalf("expected /rest/journal_entries, got %s", gotPath)
	}
	if gotBody["template_kind"] != "weekly_review" {
		t.Fatalf("unexpected draft body: %+v", gotBody)
	}
}

func TestClientUsesFallbackRegion(t *testing.T) {
	c := NewClient("https://example.amplify.app/", "", aws.AnonymousCredentials{}, nil)
	if c.region != "us-east-2" {
		t.Fatalf("expected fallback region us-east-2, got %s", c.region)
	}
	if c.baseURL != "https://example.amplify.app" {
		t.Fatalf("expected trimmed baseURL, got %s", c.baseURL)
	}
}
