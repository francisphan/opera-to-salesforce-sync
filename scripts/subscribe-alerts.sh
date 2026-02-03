#!/bin/bash

# Script to subscribe email addresses to the CloudWatch alarms SNS topic
# Usage: ./scripts/subscribe-alerts.sh <region> <email1> [email2] [email3] ...

set -e

REGION=${1:-us-east-1}
STACK_NAME="opera-salesforce-sync"

if [ $# -lt 2 ]; then
    echo "Usage: $0 <region> <email1> [email2] [email3] ..."
    echo "Example: $0 us-east-1 admin@example.com ops@example.com"
    exit 1
fi

shift # Remove region from arguments

# Get the SNS topic ARN from stack outputs
echo "Fetching SNS topic ARN from CloudFormation stack..."
TOPIC_ARN=$(aws cloudformation describe-stacks \
    --stack-name $STACK_NAME \
    --region $REGION \
    --query 'Stacks[0].Outputs[?OutputKey==`AlertTopicArn`].OutputValue' \
    --output text)

if [ -z "$TOPIC_ARN" ] || [ "$TOPIC_ARN" == "None" ] || [[ "$TOPIC_ARN" == *"Not configured"* ]]; then
    echo "Error: SNS topic not found. Make sure you deployed with AlertEmails parameter set."
    echo "Redeploy with: sam deploy --parameter-overrides AlertEmails=your-email@example.com"
    exit 1
fi

echo "Found SNS Topic: $TOPIC_ARN"
echo ""

# Subscribe each email
for EMAIL in "$@"; do
    echo "Subscribing $EMAIL to alerts..."
    aws sns subscribe \
        --topic-arn $TOPIC_ARN \
        --protocol email \
        --notification-endpoint $EMAIL \
        --region $REGION

    echo "✓ Subscription request sent to $EMAIL"
    echo "  Please check $EMAIL inbox and confirm the subscription."
    echo ""
done

echo "Done! Check your email(s) to confirm the subscription(s)."
echo ""
echo "To list all subscriptions:"
echo "  aws sns list-subscriptions-by-topic --topic-arn $TOPIC_ARN --region $REGION"
