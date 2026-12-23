package reminders

import (
	"context"
	"fmt"
	"time"

	"github.com/aws/aws-sdk-go-v2/aws"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb"
	"github.com/aws/aws-sdk-go-v2/service/dynamodb/types"
)

// SubscriptionRepository abstracts DynamoDB persistence for push subscriptions.
type SubscriptionRepository interface {
	Put(ctx context.Context, sub PushSubscription) error
	Delete(ctx context.Context, ownerID, deviceID string) error
	ListByOwner(ctx context.Context, ownerID string) ([]PushSubscription, error)
}

// DynamoSubscriptionRepository stores subscriptions keyed by PK=owner_id, SK=device_id.
type DynamoSubscriptionRepository struct {
	client    *dynamodb.Client
	tableName string
}

// NewDynamoSubscriptionRepository creates a DynamoDB-backed repository.
func NewDynamoSubscriptionRepository(client *dynamodb.Client, tableName string) *DynamoSubscriptionRepository {
	return &DynamoSubscriptionRepository{
		client:    client,
		tableName: tableName,
	}
}

func (r *DynamoSubscriptionRepository) Put(ctx context.Context, sub PushSubscription) error {
	now := time.Now().UTC().Format(time.RFC3339)
	item := map[string]types.AttributeValue{
		"owner_id":   &types.AttributeValueMemberS{Value: sub.OwnerID},
		"device_id":  &types.AttributeValueMemberS{Value: sub.DeviceID},
		"endpoint":   &types.AttributeValueMemberS{Value: sub.Endpoint},
		"p256dh":     &types.AttributeValueMemberS{Value: sub.P256dh},
		"auth":       &types.AttributeValueMemberS{Value: sub.Auth},
		"label":      &types.AttributeValueMemberS{Value: sub.Label},
		"platform":   &types.AttributeValueMemberS{Value: sub.Platform},
		"enabled":    &types.AttributeValueMemberBOOL{Value: sub.Enabled},
		"updated_at": &types.AttributeValueMemberS{Value: now},
	}

	_, err := r.client.PutItem(ctx, &dynamodb.PutItemInput{
		TableName: aws.String(r.tableName),
		Item:      item,
	})
	if err != nil {
		return fmt.Errorf("put push subscription: %w", err)
	}
	return nil
}

func (r *DynamoSubscriptionRepository) Delete(ctx context.Context, ownerID, deviceID string) error {
	_, err := r.client.DeleteItem(ctx, &dynamodb.DeleteItemInput{
		TableName: aws.String(r.tableName),
		Key: map[string]types.AttributeValue{
			"owner_id":  &types.AttributeValueMemberS{Value: ownerID},
			"device_id": &types.AttributeValueMemberS{Value: deviceID},
		},
	})
	if err != nil {
		return fmt.Errorf("delete push subscription: %w", err)
	}
	return nil
}

func (r *DynamoSubscriptionRepository) ListByOwner(ctx context.Context, ownerID string) ([]PushSubscription, error) {
	out, err := r.client.Query(ctx, &dynamodb.QueryInput{
		TableName:              aws.String(r.tableName),
		KeyConditionExpression: aws.String("owner_id = :owner"),
		ExpressionAttributeValues: map[string]types.AttributeValue{
			":owner": &types.AttributeValueMemberS{Value: ownerID},
		},
	})
	if err != nil {
		return nil, fmt.Errorf("query push subscriptions: %w", err)
	}

	subs := make([]PushSubscription, 0, len(out.Items))
	for _, item := range out.Items {
		enabled := true
		if attr, ok := item["enabled"].(*types.AttributeValueMemberBOOL); ok {
			enabled = attr.Value
		}
		if !enabled {
			continue
		}
		subs = append(subs, PushSubscription{
			OwnerID:   readString(item, "owner_id"),
			DeviceID:  readString(item, "device_id"),
			Endpoint:  readString(item, "endpoint"),
			P256dh:    readString(item, "p256dh"),
			Auth:      readString(item, "auth"),
			Label:     readString(item, "label"),
			Platform:  readString(item, "platform"),
			Enabled:   enabled,
			UpdatedAt: readString(item, "updated_at"),
		})
	}
	return subs, nil
}

func readString(item map[string]types.AttributeValue, key string) string {
	if attr, ok := item[key].(*types.AttributeValueMemberS); ok {
		return attr.Value
	}
	return ""
}
