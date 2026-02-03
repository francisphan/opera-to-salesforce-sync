# Slack Integration Guide

## Overview

CloudWatch alarms can now send notifications to Slack channels in addition to email.

## Setup

### 1. Create Slack Incoming Webhook

1. Go to https://api.slack.com/apps
2. Click "Create New App" → "From scratch"
3. Name it "OPERA Salesforce Sync" and select your workspace
4. Click "Incoming Webhooks" in the sidebar
5. Toggle "Activate Incoming Webhooks" to **On**
6. Click "Add New Webhook to Workspace"
7. Select the channel for notifications (e.g., `#alerts` or `#ops`)
8. Copy the webhook URL (looks like `https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXX`)

### 2. Deploy with Slack Integration

```bash
sam build

sam deploy --parameter-overrides \
  AlertEmails=admin@example.com \
  SlackWebhookUrl=https://hooks.slack.com/services/YOUR/WEBHOOK/URL
```

### 3. Test the Integration

Trigger a test alarm:

```bash
# Send test event that will fail validation
curl -X POST $WEBHOOK_URL \
  -H "Content-Type: application/json" \
  -d '{"invalid": "data"}'
```

You should see:
- ✅ Email notification (if AlertEmails configured)
- ✅ Slack message in your channel

---

## Slack Message Format

Slack notifications include:

```
🚨 CloudWatch Alarm

Alarm: opera-sync-dlq-messages
State: ALARM
Description: Alert when messages appear in Dead Letter Queue
Reason: Threshold Crossed: 1 datapoint [1.0] was greater than the threshold (0.0)
Time: 2026-02-03T14:30:00.000Z
```

**Color coding:**
- 🚨 Red (danger) - ALARM state
- ✅ Green (good) - OK state
- ⚠️ Yellow (warning) - INSUFFICIENT_DATA state

---

## Configuration Options

### Email Only
```bash
sam deploy --parameter-overrides AlertEmails=admin@example.com
```

### Slack Only
```bash
sam deploy --parameter-overrides SlackWebhookUrl=https://hooks.slack.com/...
```

### Both Email and Slack
```bash
sam deploy --parameter-overrides \
  AlertEmails=admin@example.com,ops@example.com \
  SlackWebhookUrl=https://hooks.slack.com/...
```

### Neither (No Notifications)
```bash
sam deploy
# AlertEmails and SlackWebhookUrl default to empty
```

---

## Slack CLI Setup

### Login to Slack

```bash
slack login
```

Follow the prompts to authorize the CLI with your workspace.

### Useful Slack CLI Commands

```bash
# List your workspaces
slack auth list

# Send a test message
slack chat send --channel "#alerts" --text "Test message from Slack CLI"

# List channels
slack conversations list

# View app info
slack apps list
```

---

## Architecture

```
CloudWatch Alarm
    ↓
SNS Topic (opera-sync-alerts)
    ├─→ Email Subscriptions (if configured)
    └─→ SlackNotifierFunction Lambda
        ↓
    Slack Incoming Webhook
        ↓
    #your-channel
```

**SlackNotifierFunction:**
- Triggered by SNS
- Parses CloudWatch alarm JSON
- Formats as Slack attachment
- POSTs to webhook URL
- Timeout: 10 seconds
- Cost: ~$0.00002 per alarm

---

## Customization

### Change Slack Channel

Create a new webhook for a different channel, then redeploy:

```bash
sam deploy --parameter-overrides SlackWebhookUrl=NEW_WEBHOOK_URL
```

### Customize Slack Message Format

Edit the `SlackNotifierFunction` inline code in `template.yaml`:

```yaml
SlackNotifierFunction:
  Properties:
    InlineCode: |
      // Modify the slackMessage object here
      const slackMessage = {
        username: 'Custom Bot Name',  // Change bot name
        icon_emoji: ':fire:',          // Change icon
        // ... rest of the code
      };
```

### Add Multiple Slack Channels

Option 1: Create multiple webhooks and configure at app level

Option 2: Modify Lambda to route different alarms to different channels:

```javascript
const channelMap = {
  'opera-sync-dlq-messages': process.env.DLQ_WEBHOOK,
  'opera-processor-errors': process.env.ERROR_WEBHOOK
};
const webhookUrl = channelMap[alarmName] || process.env.DEFAULT_WEBHOOK;
```

---

## Troubleshooting

### Slack messages not appearing

1. **Check Lambda logs:**
   ```bash
   sam logs -n SlackNotifierFunction --tail
   ```

2. **Verify webhook URL:**
   ```bash
   curl -X POST YOUR_WEBHOOK_URL \
     -H 'Content-Type: application/json' \
     -d '{"text":"Test from curl"}'
   ```

3. **Check SNS subscription:**
   ```bash
   aws sns list-subscriptions-by-topic \
     --topic-arn $(aws cloudformation describe-stacks \
       --stack-name opera-salesforce-sync \
       --query 'Stacks[0].Outputs[?OutputKey==`AlertTopicArn`].OutputValue' \
       --output text)
   ```

### Webhook URL expired

Slack webhooks can be revoked. If messages stop:
1. Generate new webhook in Slack app settings
2. Redeploy with new URL

### Rate limiting

Slack allows ~1 message per second per webhook. If you hit limits:
- Alarms are already batched by SNS
- Increase alarm evaluation periods
- Use alarm suppression periods

---

## Security Notes

### Webhook URL is Secret

The `SlackWebhookUrl` parameter uses `NoEcho: true`:
- Not shown in CloudFormation console
- Not logged in CloudWatch
- Stored encrypted in Lambda environment

### Webhook URL Permissions

Anyone with the webhook URL can post to your channel. Keep it secret:
- ✅ Store in parameter store or secrets manager for extra security
- ✅ Rotate webhooks periodically
- ✅ Monitor Slack channel for unexpected messages
- ❌ Don't commit webhook URLs to git
- ❌ Don't share webhook URLs publicly

### Network Security

Lambda function makes HTTPS calls to `hooks.slack.com`:
- No VPC configuration needed
- Uses AWS Lambda's internet access
- HTTPS ensures encryption in transit

---

## Cost

**Slack Notifier Lambda:**
- Invocation: $0 (within free tier for typical alarm volumes)
- Duration: ~50ms per alarm
- Memory: 128 MB (default)
- **Cost per alarm:** ~$0.00002

**Typical monthly cost:** <$0.01 for normal alarm volumes

---

## Comparison: Email vs Slack

| Feature | Email | Slack |
|---------|-------|-------|
| **Delivery Speed** | 1-5 minutes | Instant |
| **Formatting** | Plain text | Rich formatting, colors |
| **Mobile Notifications** | Yes | Yes |
| **Search/Archive** | Email client | Slack search |
| **Team Visibility** | Requires forwarding | Shared channel |
| **Acknowledgment** | Reply | React with emoji |
| **Integration** | Limited | Rich (buttons, workflows) |
| **Cost** | $0 | ~$0.01/month |

---

## Advanced: Slack Workflows

You can enhance the integration with Slack Workflow Builder:

1. Create a workflow triggered by webhook
2. Add conditional logic (only notify during business hours)
3. Create incident tickets automatically
4. Assign on-call rotation
5. Require acknowledgment

See: https://slack.com/help/articles/360035692513-Guide-to-Workflow-Builder

---

## References

- [Slack Incoming Webhooks](https://api.slack.com/messaging/webhooks)
- [Slack Message Formatting](https://api.slack.com/messaging/composing)
- [Slack CLI Documentation](https://api.slack.com/automation/cli)
- [AWS SNS → Lambda](https://docs.aws.amazon.com/sns/latest/dg/sns-lambda-as-subscriber.html)
