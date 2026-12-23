package webpush

import (
	"context"
	"fmt"
	"net/http"
	"time"

	wp "github.com/SherClockHolmes/webpush-go"
)

const sendTimeout = 8 * time.Second

// Target identifies a browser push subscription destination.
type Target struct {
	Endpoint string
	P256dh   string
	Auth     string
}

// SendResult reports the outcome of a single Web Push attempt.
type SendResult struct {
	StatusCode int
	Gone       bool
}

// Sender dispatches encrypted Web Push notifications using VAPID keys.
type Sender struct {
	vapidPublicKey  string
	vapidPrivateKey string
	subscriber      string
	httpClient      *http.Client
}

// NewSender creates a VAPID-configured Web Push sender with bounded HTTP timeouts.
func NewSender(publicKey, privateKey, subscriber string) *Sender {
	return &Sender{
		vapidPublicKey:  publicKey,
		vapidPrivateKey: privateKey,
		subscriber:      subscriber,
		httpClient:      &http.Client{Timeout: sendTimeout},
	}
}

// Send transmits a JSON payload to the given push subscription.
// A 404 or 410 response marks Gone=true so the caller can prune stale endpoints.
func (s *Sender) Send(ctx context.Context, target Target, payload []byte) (SendResult, error) {
	sub := &wp.Subscription{
		Endpoint: target.Endpoint,
		Keys: wp.Keys{
			P256dh: target.P256dh,
			Auth:   target.Auth,
		},
	}

	reqCtx, cancel := context.WithTimeout(ctx, sendTimeout)
	defer cancel()

	resp, err := wp.SendNotificationWithContext(reqCtx, payload, sub, &wp.Options{
		Subscriber:      s.subscriber,
		VAPIDPublicKey:  s.vapidPublicKey,
		VAPIDPrivateKey: s.vapidPrivateKey,
		TTL:             3600,
		HTTPClient:      s.httpClient,
	})
	if err != nil {
		return SendResult{}, fmt.Errorf("send web push: %w", err)
	}
	defer func() {
		_ = resp.Body.Close()
	}()

	gone := resp.StatusCode == http.StatusGone || resp.StatusCode == http.StatusNotFound
	if resp.StatusCode >= 400 && !gone {
		return SendResult{StatusCode: resp.StatusCode}, fmt.Errorf("push gateway returned HTTP %d", resp.StatusCode)
	}

	return SendResult{StatusCode: resp.StatusCode, Gone: gone}, nil
}
