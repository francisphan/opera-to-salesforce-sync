#!/bin/bash

# Script to create secrets in AWS Secrets Manager for OPERA-Salesforce sync
# Usage: ./scripts/setup-secrets.sh [aws-region]

set -e

REGION=${1:-us-east-1}
SALESFORCE_SECRET_NAME="opera-sync/salesforce"
OPERA_SECRET_NAME="opera-sync/opera"

echo "Setting up secrets in AWS Secrets Manager (Region: $REGION)"
echo ""

# Function to read input securely
read_secret() {
    local prompt="$1"
    local value
    read -sp "$prompt: " value
    echo "$value"
    echo "" >&2
}

# Function to read input (non-secret)
read_value() {
    local prompt="$1"
    local default="$2"
    local value
    if [ -n "$default" ]; then
        read -p "$prompt [$default]: " value
        echo "${value:-$default}"
    else
        read -p "$prompt: " value
        echo "$value"
    fi
}

echo "=== Salesforce Credentials ==="
SALESFORCE_LOGIN_URL=$(read_value "Salesforce Login URL" "https://login.salesforce.com")
SALESFORCE_USERNAME=$(read_value "Salesforce Username")
SALESFORCE_PASSWORD=$(read_secret "Salesforce Password")
SALESFORCE_TOKEN=$(read_secret "Salesforce Security Token")

echo ""
echo "Creating Salesforce secret in AWS Secrets Manager..."

# Create or update Salesforce secret
aws secretsmanager create-secret \
    --name "$SALESFORCE_SECRET_NAME" \
    --description "Salesforce credentials for OPERA Cloud sync integration" \
    --secret-string "{\"loginUrl\":\"$SALESFORCE_LOGIN_URL\",\"username\":\"$SALESFORCE_USERNAME\",\"password\":\"$SALESFORCE_PASSWORD\",\"securityToken\":\"$SALESFORCE_TOKEN\"}" \
    --region "$REGION" 2>/dev/null || \
aws secretsmanager update-secret \
    --secret-id "$SALESFORCE_SECRET_NAME" \
    --secret-string "{\"loginUrl\":\"$SALESFORCE_LOGIN_URL\",\"username\":\"$SALESFORCE_USERNAME\",\"password\":\"$SALESFORCE_PASSWORD\",\"securityToken\":\"$SALESFORCE_TOKEN\"}" \
    --region "$REGION"

echo "✓ Salesforce secret created/updated: $SALESFORCE_SECRET_NAME"
echo ""

# OPERA webhook signature key (optional, for future use)
echo "=== OPERA Cloud Configuration (Optional) ==="
echo "If OPERA Cloud provides a webhook signature key, enter it below."
echo "Otherwise, press Enter to skip."
OPERA_WEBHOOK_KEY=$(read_secret "OPERA Webhook Signature Key (optional)")

if [ -n "$OPERA_WEBHOOK_KEY" ]; then
    echo ""
    echo "Creating OPERA secret in AWS Secrets Manager..."

    aws secretsmanager create-secret \
        --name "$OPERA_SECRET_NAME" \
        --description "OPERA Cloud webhook configuration for sync integration" \
        --secret-string "{\"webhookSignatureKey\":\"$OPERA_WEBHOOK_KEY\"}" \
        --region "$REGION" 2>/dev/null || \
    aws secretsmanager update-secret \
        --secret-id "$OPERA_SECRET_NAME" \
        --secret-string "{\"webhookSignatureKey\":\"$OPERA_WEBHOOK_KEY\"}" \
        --region "$REGION"

    echo "✓ OPERA secret created/updated: $OPERA_SECRET_NAME"
else
    echo "Skipping OPERA secret (can be added later for webhook signature verification)"
fi

echo ""
echo "=== Setup Complete ==="
echo ""
echo "Secrets have been stored in AWS Secrets Manager:"
echo "  - Salesforce: $SALESFORCE_SECRET_NAME"
if [ -n "$OPERA_WEBHOOK_KEY" ]; then
    echo "  - OPERA: $OPERA_SECRET_NAME"
fi
echo ""
echo "When deploying with SAM, use these secret names in your template parameters."
echo "The Lambda functions will automatically retrieve credentials from Secrets Manager."
echo ""
echo "To view the secrets:"
echo "  aws secretsmanager get-secret-value --secret-id $SALESFORCE_SECRET_NAME --region $REGION"
if [ -n "$OPERA_WEBHOOK_KEY" ]; then
    echo "  aws secretsmanager get-secret-value --secret-id $OPERA_SECRET_NAME --region $REGION"
fi
echo ""
echo "To delete the secrets:"
echo "  aws secretsmanager delete-secret --secret-id $SALESFORCE_SECRET_NAME --region $REGION"
if [ -n "$OPERA_WEBHOOK_KEY" ]; then
    echo "  aws secretsmanager delete-secret --secret-id $OPERA_SECRET_NAME --region $REGION"
fi
