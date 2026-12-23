package reminders

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"net/http"
	"strings"

	"github.com/aws/aws-lambda-go/events"
)

const secretHeaderName = "x-jobs-secret"

// HTTPHandler handles internal API Gateway HTTP API v2 requests authenticated via X-Jobs-Secret.
type HTTPHandler struct {
	service *Service
	secret  []byte
}

// NewHTTPHandler constructs an authenticated API Gateway v2 handler.
func NewHTTPHandler(service *Service, sharedSecret string) *HTTPHandler {
	return &HTTPHandler{
		service: service,
		secret:  []byte(sharedSecret),
	}
}

// Handle routes HTTP API v2 requests.
func (h *HTTPHandler) Handle(ctx context.Context, req events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error) {
	method := strings.ToUpper(strings.TrimSpace(req.RequestContext.HTTP.Method))
	path := strings.TrimSpace(req.RawPath)
	if path == "" {
		path = strings.TrimSpace(req.RequestContext.HTTP.Path)
	}

	if method == http.MethodGet && path == "/health" {
		return jsonResponse(http.StatusOK, map[string]string{"status": "ok"}), nil
	}

	if !h.isAuthorized(req.Headers) {
		return errorResponse(http.StatusUnauthorized, "UNAUTHORIZED", "invalid jobs secret"), nil
	}

	switch {
	case method == http.MethodPost && path == "/v1/push/subscriptions":
		return h.handleUpsertSubscription(ctx, req)
	case method == http.MethodDelete && strings.HasPrefix(path, "/v1/push/subscriptions/"):
		return h.handleDeleteSubscription(ctx, req, strings.TrimPrefix(path, "/v1/push/subscriptions/"))
	case method == http.MethodPost && path == "/v1/push/test":
		return h.handleTestPush(ctx, req)
	case method == http.MethodPut && strings.HasPrefix(path, "/v1/schedules/"):
		return h.handleUpsertSchedule(ctx, req, strings.TrimPrefix(path, "/v1/schedules/"))
	case method == http.MethodDelete && strings.HasPrefix(path, "/v1/schedules/"):
		return h.handleDeleteSchedule(ctx, strings.TrimPrefix(path, "/v1/schedules/"))
	default:
		return errorResponse(http.StatusNotFound, "NOT_FOUND", "route not found"), nil
	}
}

func (h *HTTPHandler) isAuthorized(headers map[string]string) bool {
	if len(h.secret) == 0 {
		return false
	}
	var provided string
	for k, v := range headers {
		if strings.EqualFold(k, secretHeaderName) {
			provided = strings.TrimSpace(v)
			break
		}
	}
	if len(provided) != len(h.secret) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), h.secret) == 1
}

func (h *HTTPHandler) handleUpsertSubscription(ctx context.Context, req events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error) {
	var sub PushSubscription
	if err := json.Unmarshal([]byte(req.Body), &sub); err != nil {
		return errorResponse(http.StatusBadRequest, "INVALID_JSON", "malformed JSON body"), nil
	}
	if err := h.service.RegisterSubscription(ctx, sub); err != nil {
		return mapServiceError(err), nil
	}
	return jsonResponse(http.StatusOK, map[string]any{"ok": true, "device_id": sub.DeviceID}), nil
}

func (h *HTTPHandler) handleDeleteSubscription(ctx context.Context, req events.APIGatewayV2HTTPRequest, deviceID string) (events.APIGatewayV2HTTPResponse, error) {
	ownerID := strings.TrimSpace(req.QueryStringParameters["owner_id"])
	if err := h.service.RemoveSubscription(ctx, ownerID, deviceID); err != nil {
		return mapServiceError(err), nil
	}
	return jsonResponse(http.StatusOK, map[string]any{"ok": true, "device_id": deviceID}), nil
}

func (h *HTTPHandler) handleTestPush(ctx context.Context, req events.APIGatewayV2HTTPRequest) (events.APIGatewayV2HTTPResponse, error) {
	var payload DispatchPayload
	if err := json.Unmarshal([]byte(req.Body), &payload); err != nil {
		return errorResponse(http.StatusBadRequest, "INVALID_JSON", "malformed JSON body"), nil
	}
	if payload.Title == "" {
		payload.Title = "Prueba de solodev"
	}
	if payload.Body == "" {
		payload.Body = "Las notificaciones Web Push están activas en este dispositivo."
	}
	if payload.URL == "" {
		payload.URL = "/ajustes"
	}
	summary, err := h.service.DispatchNotification(ctx, payload)
	if err != nil {
		return mapServiceError(err), nil
	}
	return jsonResponse(http.StatusOK, map[string]any{"ok": true, "summary": summary}), nil
}

func (h *HTTPHandler) handleUpsertSchedule(ctx context.Context, req events.APIGatewayV2HTTPRequest, name string) (events.APIGatewayV2HTTPResponse, error) {
	var body ScheduleRequest
	if err := json.Unmarshal([]byte(req.Body), &body); err != nil {
		return errorResponse(http.StatusBadRequest, "INVALID_JSON", "malformed JSON body"), nil
	}
	body.Name = name
	if err := h.service.UpsertReminderSchedule(ctx, body); err != nil {
		return mapServiceError(err), nil
	}
	return jsonResponse(http.StatusOK, map[string]any{"ok": true, "name": name}), nil
}

func (h *HTTPHandler) handleDeleteSchedule(ctx context.Context, name string) (events.APIGatewayV2HTTPResponse, error) {
	if err := h.service.DeleteReminderSchedule(ctx, name); err != nil {
		return mapServiceError(err), nil
	}
	return jsonResponse(http.StatusOK, map[string]any{"ok": true, "name": name}), nil
}

func mapServiceError(err error) events.APIGatewayV2HTTPResponse {
	if errors.Is(err, ErrInvalidInput) {
		return errorResponse(http.StatusBadRequest, "INVALID_INPUT", err.Error())
	}
	if errors.Is(err, ErrUnauthorized) {
		return errorResponse(http.StatusUnauthorized, "UNAUTHORIZED", err.Error())
	}
	return errorResponse(http.StatusInternalServerError, "INTERNAL_ERROR", "internal server error")
}

func jsonResponse(status int, payload any) events.APIGatewayV2HTTPResponse {
	raw, err := json.Marshal(payload)
	if err != nil {
		raw = []byte(`{"error":{"code":"MARSHAL_ERROR","message":"response serialization failed"}}`)
		status = http.StatusInternalServerError
	}
	return events.APIGatewayV2HTTPResponse{
		StatusCode: status,
		Headers: map[string]string{
			"content-type": "application/json",
		},
		Body: string(raw),
	}
}

func errorResponse(status int, code, message string) events.APIGatewayV2HTTPResponse {
	return jsonResponse(status, map[string]any{
		"error": map[string]string{
			"code":    code,
			"message": message,
		},
	})
}
