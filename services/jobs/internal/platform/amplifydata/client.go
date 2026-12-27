package amplifydata

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	v4 "github.com/aws/aws-sdk-go-v2/aws/signer/v4"
	"github.com/solodev/jobs/internal/modules/digest"
)

const (
	// SigningService is the required SigV4 signing name for Amplify Gen 3 Data API (amplifygen3:Connect).
	SigningService = "amplifygen3"
	requestTimeout = 15 * time.Second
	retryBackoff   = 2 * time.Second
)

// Client calls Amplify Gen 3 Data API endpoints signed with AWS SigV4 (service_role).
type Client struct {
	baseURL     string
	region      string
	credentials aws.CredentialsProvider
	signer      *v4.Signer
	httpClient  *http.Client
}

// NewClient constructs a SigV4-signed Amplify Data API client.
func NewClient(baseURL, region string, credentials aws.CredentialsProvider, httpClient *http.Client) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: requestTimeout}
	}
	if strings.TrimSpace(region) == "" {
		region = "us-east-2"
	}
	return &Client{
		baseURL:     strings.TrimRight(strings.TrimSpace(baseURL), "/"),
		region:      strings.TrimSpace(region),
		credentials: credentials,
		signer:      v4.NewSigner(),
		httpClient:  httpClient,
	}
}

// FetchDigestSnapshot calls POST /rest/rpc/digest_run_snapshot once as service_role.
func (c *Client) FetchDigestSnapshot(ctx context.Context, kind, referenceDate string) (digest.SnapshotResponse, error) {
	payload := map[string]any{
		"p_kind": kind,
	}
	if strings.TrimSpace(referenceDate) != "" {
		payload["p_reference_date"] = strings.TrimSpace(referenceDate)
	}

	body, status, err := c.doSignedPost(ctx, "/rest/rpc/digest_run_snapshot", payload, map[string]string{
		"Accept": "application/json",
	})
	if err != nil {
		return digest.SnapshotResponse{}, err
	}
	if status < 200 || status >= 300 {
		return digest.SnapshotResponse{}, fmt.Errorf("digest_run_snapshot returned HTTP %d: %s", status, truncateBytes(body, 300))
	}

	var resp digest.SnapshotResponse
	if err := json.Unmarshal(body, &resp); err != nil {
		return digest.SnapshotResponse{}, fmt.Errorf("decode digest_run_snapshot response: %w", err)
	}
	return resp, nil
}

// CreateWeeklyJournalDraft inserts a single weekly review draft into public.journal_entries.
func (c *Client) CreateWeeklyJournalDraft(ctx context.Context, draft digest.JournalDraftInsert) error {
	body, status, err := c.doSignedPost(ctx, "/rest/journal_entries", draft, map[string]string{
		"Prefer": "return=minimal",
	})
	if err != nil {
		return err
	}
	if status < 200 || status >= 300 {
		return fmt.Errorf("insert journal_entries returned HTTP %d: %s", status, truncateBytes(body, 300))
	}
	return nil
}

// FetchBackupExport calls POST /rest/rpc/backup_export_all_users once as service_role.
func (c *Client) FetchBackupExport(ctx context.Context) ([]byte, error) {
	body, status, err := c.doSignedPostWithLimit(ctx, "/rest/rpc/backup_export_all_users", map[string]any{}, map[string]string{
		"Accept": "application/json",
	}, 32<<20)
	if err != nil {
		return nil, err
	}
	if status < 200 || status >= 300 {
		return nil, fmt.Errorf("backup_export_all_users returned HTTP %d: %s", status, truncateBytes(body, 300))
	}
	return body, nil
}

func (c *Client) doSignedPost(ctx context.Context, path string, payload any, extraHeaders map[string]string) ([]byte, int, error) {
	return c.doSignedPostWithLimit(ctx, path, payload, extraHeaders, 4<<20)
}

func (c *Client) doSignedPostWithLimit(ctx context.Context, path string, payload any, extraHeaders map[string]string, maxRespBytes int64) ([]byte, int, error) {
	raw, err := json.Marshal(payload)
	if err != nil {
		return nil, 0, fmt.Errorf("marshal request payload: %w", err)
	}

	sum := sha256.Sum256(raw)
	payloadHash := hex.EncodeToString(sum[:])

	creds, err := c.credentials.Retrieve(ctx)
	if err != nil {
		return nil, 0, fmt.Errorf("retrieve aws credentials: %w", err)
	}

	url := c.baseURL + path
	var lastBody []byte
	var lastStatus int

	for attempt := 0; attempt < 2; attempt++ {
		if attempt > 0 {
			select {
			case <-ctx.Done():
				return nil, 0, ctx.Err()
			case <-time.After(retryBackoff):
			}
		}

		req, reqErr := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(raw))
		if reqErr != nil {
			return nil, 0, fmt.Errorf("build request: %w", reqErr)
		}
		req.Header.Set("Content-Type", "application/json")
		for k, v := range extraHeaders {
			req.Header.Set(k, v)
		}

		if signErr := c.signer.SignHTTP(ctx, creds, req, payloadHash, SigningService, c.region, time.Now().UTC()); signErr != nil {
			return nil, 0, fmt.Errorf("sign request with sigv4: %w", signErr)
		}

		resp, doErr := c.httpClient.Do(req)
		if doErr != nil {
			if attempt == 0 {
				continue
			}
			return nil, 0, fmt.Errorf("execute signed post %s: %w", path, doErr)
		}

		respBody, readErr := io.ReadAll(io.LimitReader(resp.Body, maxRespBytes))
		_ = resp.Body.Close()
		if readErr != nil {
			return nil, resp.StatusCode, fmt.Errorf("read response body: %w", readErr)
		}

		lastBody = respBody
		lastStatus = resp.StatusCode

		if attempt == 0 && (resp.StatusCode == http.StatusBadGateway || resp.StatusCode == http.StatusServiceUnavailable || resp.StatusCode == http.StatusGatewayTimeout) {
			continue
		}
		return lastBody, lastStatus, nil
	}

	return lastBody, lastStatus, nil
}

func truncateBytes(b []byte, max int) string {
	if len(b) <= max {
		return string(b)
	}
	return string(b[:max]) + "..."
}
