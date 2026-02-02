#!/bin/bash

# Script to create OAuth 2.0 secrets in AWS Secrets Manager
# Usage: ./scripts/setup-oauth-secrets.sh [aws-region]

set -e

REGION=${1:-us-east-1}
SALESFORCE_SECRET_NAME="opera-sync/salesforce"
OPERA_SECRET_NAME="opera-sync/opera"

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║   AWS Secrets Manager Setup - OAuth 2.0 Credentials           ║"
echo "╚════════════════════════════════════════════════════════════════╝"
echo ""
echo "Region: $REGION"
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

echo "════════════════════════════════════════════════════════════════"
echo "   SALESFORCE OAuth 2.0 Configuration"
echo "════════════════════════════════════════════════════════════════"
echo ""
echo "Choose your Salesforce OAuth flow:"
echo "  1) OAuth 2.0 JWT Bearer Token Flow (Recommended for server-to-server)"
echo "  2) OAuth 2.0 Refresh Token Flow (If you already have a refresh token)"
echo ""
read -p "Enter choice [1 or 2]: " SF_FLOW_CHOICE
echo ""

SF_INSTANCE_URL=$(read_value "Salesforce Instance URL (e.g., https://yourinstance.my.salesforce.com)")
SF_CLIENT_ID=$(read_value "Salesforce Connected App Consumer Key (Client ID)")
SF_CLIENT_SECRET=$(read_secret "Salesforce Connected App Consumer Secret (Client Secret)")

if [ "$SF_FLOW_CHOICE" = "1" ]; then
    echo ""
    echo "For JWT Bearer Flow, you need:"
    echo "  1. A certificate uploaded to your Connected App"
    echo "  2. The private key from that certificate"
    echo ""
    SF_USERNAME=$(read_value "Salesforce Username for JWT flow")
    echo ""
    echo "Private Key can be provided in two ways:"
    echo "  1) Paste multi-line private key directly"
    echo "  2) Path to private key file"
    echo ""
    read -p "Enter choice [1 or 2]: " KEY_CHOICE

    if [ "$KEY_CHOICE" = "2" ]; then
        read -p "Path to private key file: " KEY_PATH
        if [ ! -f "$KEY_PATH" ]; then
            echo "Error: File not found: $KEY_PATH"
            exit 1
        fi
        SF_PRIVATE_KEY=$(cat "$KEY_PATH")
    else
        echo "Paste your private key (including -----BEGIN/END----- lines)."
        echo "Press Ctrl+D when done:"
        SF_PRIVATE_KEY=$(cat)
    fi

    # Create secret with JWT flow credentials
    SECRET_JSON=$(jq -n \
        --arg instanceUrl "$SF_INSTANCE_URL" \
        --arg clientId "$SF_CLIENT_ID" \
        --arg clientSecret "$SF_CLIENT_SECRET" \
        --arg username "$SF_USERNAME" \
        --arg privateKey "$SF_PRIVATE_KEY" \
        '{
            instanceUrl: $instanceUrl,
            clientId: $clientId,
            clientSecret: $clientSecret,
            username: $username,
            privateKey: $privateKey
        }')

elif [ "$SF_FLOW_CHOICE" = "2" ]; then
    SF_REFRESH_TOKEN=$(read_secret "Salesforce Refresh Token")

    # Create secret with refresh token flow credentials
    SECRET_JSON=$(jq -n \
        --arg instanceUrl "$SF_INSTANCE_URL" \
        --arg clientId "$SF_CLIENT_ID" \
        --arg clientSecret "$SF_CLIENT_SECRET" \
        --arg refreshToken "$SF_REFRESH_TOKEN" \
        '{
            instanceUrl: $instanceUrl,
            clientId: $clientId,
            clientSecret: $clientSecret,
            refreshToken: $refreshToken
        }')
else
    echo "Invalid choice. Exiting."
    exit 1
fi

echo ""
echo "Creating Salesforce OAuth secret in AWS Secrets Manager..."

# Create or update Salesforce secret
aws secretsmanager create-secret \
    --name "$SALESFORCE_SECRET_NAME" \
    --description "Salesforce OAuth 2.0 credentials for OPERA Cloud sync" \
    --secret-string "$SECRET_JSON" \
    --region "$REGION" 2>/dev/null || \
aws secretsmanager update-secret \
    --secret-id "$SALESFORCE_SECRET_NAME" \
    --secret-string "$SECRET_JSON" \
    --region "$REGION"

echo "✓ Salesforce OAuth secret created/updated: $SALESFORCE_SECRET_NAME"
echo ""

echo "════════════════════════════════════════════════════════════════"
echo "   OPERA Cloud OAuth 2.0 Configuration"
echo "════════════════════════════════════════════════════════════════"
echo ""

OPERA_API_BASE_URL=$(read_value "OPERA API Base URL (e.g., https://api.oracle.com/opera/v1)")
OPERA_CLIENT_ID=$(read_value "OPERA OAuth Client ID")
OPERA_CLIENT_SECRET=$(read_secret "OPERA OAuth Client Secret")
OPERA_TOKEN_URL=$(read_value "OPERA OAuth Token URL (e.g., https://oauth.oracle.com/token)")
OPERA_SCOPE=$(read_value "OPERA OAuth Scopes (optional, leave blank if none)" "")

echo ""
echo "Webhook signature verification (recommended for production):"
OPERA_WEBHOOK_KEY=$(read_secret "OPERA Webhook Signature Key (optional, press Enter to skip)")

# Create OPERA secret
if [ -n "$OPERA_SCOPE" ]; then
    OPERA_SECRET_JSON=$(jq -n \
        --arg apiBaseUrl "$OPERA_API_BASE_URL" \
        --arg clientId "$OPERA_CLIENT_ID" \
        --arg clientSecret "$OPERA_CLIENT_SECRET" \
        --arg tokenUrl "$OPERA_TOKEN_URL" \
        --arg scope "$OPERA_SCOPE" \
        --arg webhookKey "$OPERA_WEBHOOK_KEY" \
        '{
            apiBaseUrl: $apiBaseUrl,
            clientId: $clientId,
            clientSecret: $clientSecret,
            tokenUrl: $tokenUrl,
            scope: $scope,
            webhookSignatureKey: $webhookKey
        }')
else
    OPERA_SECRET_JSON=$(jq -n \
        --arg apiBaseUrl "$OPERA_API_BASE_URL" \
        --arg clientId "$OPERA_CLIENT_ID" \
        --arg clientSecret "$OPERA_CLIENT_SECRET" \
        --arg tokenUrl "$OPERA_TOKEN_URL" \
        --arg webhookKey "$OPERA_WEBHOOK_KEY" \
        '{
            apiBaseUrl: $apiBaseUrl,
            clientId: $clientId,
            clientSecret: $clientSecret,
            tokenUrl: $tokenUrl,
            webhookSignatureKey: $webhookKey
        }')
fi

echo ""
echo "Creating OPERA OAuth secret in AWS Secrets Manager..."

aws secretsmanager create-secret \
    --name "$OPERA_SECRET_NAME" \
    --description "OPERA Cloud OAuth 2.0 credentials for sync integration" \
    --secret-string "$OPERA_SECRET_JSON" \
    --region "$REGION" 2>/dev/null || \
aws secretsmanager update-secret \
    --secret-id "$OPERA_SECRET_NAME" \
    --secret-string "$OPERA_SECRET_JSON" \
    --region "$REGION"

echo "✓ OPERA OAuth secret created/updated: $OPERA_SECRET_NAME"
echo ""

echo "════════════════════════════════════════════════════════════════"
echo "   ✓ Setup Complete!"
echo "════════════════════════════════════════════════════════════════"
echo ""
echo "Secrets stored in AWS Secrets Manager (encrypted with KMS):"
echo "  • Salesforce: $SALESFORCE_SECRET_NAME"
echo "  • OPERA:      $OPERA_SECRET_NAME"
echo ""
echo "Next steps:"
echo "  1. Deploy the stack:"
echo "     npm run build"
echo "     sam build"
echo "     sam deploy --guided"
echo ""
echo "  2. Configure OPERA webhook with the API Gateway URL from deployment output"
echo ""
echo "To view secrets:"
echo "  aws secretsmanager get-secret-value --secret-id $SALESFORCE_SECRET_NAME --region $REGION"
echo "  aws secretsmanager get-secret-value --secret-id $OPERA_SECRET_NAME --region $REGION"
echo ""
