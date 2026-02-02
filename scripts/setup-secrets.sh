#!/bin/bash

# Simplified OAuth setup script for webhook-based OPERA → Salesforce sync
# Only requires Salesforce OAuth + optional OPERA webhook signature
# Usage: ./scripts/setup-minimal-secrets.sh [aws-region]

set -e

REGION=${1:-us-east-1}
SALESFORCE_SECRET_NAME="opera-sync/salesforce"
OPERA_SECRET_NAME="opera-sync/opera"

echo "╔════════════════════════════════════════════════════════════════╗"
echo "║   OPERA → Salesforce Sync: Credential Setup                   ║"
echo "║   (Webhook-based integration)                                  ║"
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
echo "   Salesforce OAuth 2.0 Setup"
echo "════════════════════════════════════════════════════════════════"
echo ""
echo "This integration pushes data TO Salesforce, so we need OAuth."
echo ""
echo "Choose your Salesforce OAuth flow:"
echo "  1) JWT Bearer Token Flow (RECOMMENDED - no token expiration issues)"
echo "  2) Refresh Token Flow (if you already have a refresh token)"
echo ""
read -p "Enter choice [1 or 2]: " SF_FLOW_CHOICE
echo ""

if [ "$SF_FLOW_CHOICE" != "1" ] && [ "$SF_FLOW_CHOICE" != "2" ]; then
    echo "Invalid choice. Exiting."
    exit 1
fi

echo "Salesforce OAuth Credentials:"
echo ""
SF_INSTANCE_URL=$(read_value "Instance URL (e.g., https://yourinstance.my.salesforce.com)")
SF_CLIENT_ID=$(read_value "Connected App Consumer Key (Client ID)")
SF_CLIENT_SECRET=$(read_secret "Connected App Consumer Secret (Client Secret)")

if [ "$SF_FLOW_CHOICE" = "1" ]; then
    # JWT Bearer Token Flow
    echo ""
    echo "───────────────────────────────────────────────────────────────"
    echo "JWT Bearer Token Flow requires:"
    echo "  • A certificate uploaded to your Connected App"
    echo "  • The private key from that certificate"
    echo ""
    echo "If you haven't created a certificate yet:"
    echo "  openssl genrsa -out server.key 2048"
    echo "  openssl req -new -key server.key -out server.csr"
    echo "  openssl x509 -req -days 365 -in server.csr -signkey server.key -out server.crt"
    echo ""
    echo "Then upload server.crt to your Connected App."
    echo "───────────────────────────────────────────────────────────────"
    echo ""

    SF_USERNAME=$(read_value "Salesforce Username (for JWT flow)")
    echo ""
    echo "Private Key - Choose input method:"
    echo "  1) Paste multi-line private key"
    echo "  2) Path to private key file (e.g., server.key)"
    echo ""
    read -p "Enter choice [1 or 2]: " KEY_CHOICE

    if [ "$KEY_CHOICE" = "2" ]; then
        KEY_PATH=$(read_value "Path to private key file" "server.key")
        if [ ! -f "$KEY_PATH" ]; then
            echo "Error: File not found: $KEY_PATH"
            exit 1
        fi
        SF_PRIVATE_KEY=$(cat "$KEY_PATH")
        echo "✓ Private key loaded from file"
    else
        echo ""
        echo "Paste your private key (including -----BEGIN/END----- lines)."
        echo "Press Ctrl+D when done:"
        echo ""
        SF_PRIVATE_KEY=$(cat)
    fi

    # Validate private key format
    if [[ ! "$SF_PRIVATE_KEY" =~ "BEGIN" ]]; then
        echo ""
        echo "Warning: Private key doesn't appear to be in PEM format."
        read -p "Continue anyway? [y/N]: " CONTINUE
        if [ "$CONTINUE" != "y" ] && [ "$CONTINUE" != "Y" ]; then
            exit 1
        fi
    fi

    # Create secret with JWT credentials
    echo ""
    echo "Creating Salesforce OAuth secret (JWT flow)..."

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
    # Refresh Token Flow
    echo ""
    echo "───────────────────────────────────────────────────────────────"
    echo "Refresh Token Flow requires a long-lived refresh token."
    echo "If you don't have one, you need to perform OAuth Web Server Flow once."
    echo "───────────────────────────────────────────────────────────────"
    echo ""

    SF_REFRESH_TOKEN=$(read_secret "Salesforce Refresh Token")

    # Create secret with refresh token
    echo ""
    echo "Creating Salesforce OAuth secret (Refresh Token flow)..."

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
fi

# Create or update Salesforce secret
aws secretsmanager create-secret \
    --name "$SALESFORCE_SECRET_NAME" \
    --description "Salesforce OAuth 2.0 credentials for OPERA sync (JWT flow)" \
    --secret-string "$SECRET_JSON" \
    --region "$REGION" 2>/dev/null || \
aws secretsmanager update-secret \
    --secret-id "$SALESFORCE_SECRET_NAME" \
    --secret-string "$SECRET_JSON" \
    --region "$REGION"

echo "✓ Salesforce secret created/updated: $SALESFORCE_SECRET_NAME"
echo ""

echo "════════════════════════════════════════════════════════════════"
echo "   OPERA Webhook Configuration"
echo "════════════════════════════════════════════════════════════════"
echo ""
echo "This integration RECEIVES webhooks FROM OPERA (not calling OPERA APIs)."
echo "You only need a webhook signature key for security."
echo ""
echo "Do you have a webhook signature key from OPERA?"
echo "  • Get it from OPERA Cloud admin when configuring the webhook"
echo "  • Used to verify webhook requests are actually from OPERA"
echo "  • Optional but STRONGLY RECOMMENDED for production"
echo ""
read -p "Do you have a webhook signature key? [y/N]: " HAS_WEBHOOK_KEY

if [ "$HAS_WEBHOOK_KEY" = "y" ] || [ "$HAS_WEBHOOK_KEY" = "Y" ]; then
    OPERA_WEBHOOK_KEY=$(read_secret "OPERA Webhook Signature Key")

    echo ""
    echo "Creating OPERA webhook secret..."

    OPERA_SECRET_JSON=$(jq -n \
        --arg webhookKey "$OPERA_WEBHOOK_KEY" \
        '{
            webhookSignatureKey: $webhookKey
        }')

    aws secretsmanager create-secret \
        --name "$OPERA_SECRET_NAME" \
        --description "OPERA webhook signature key for verification" \
        --secret-string "$OPERA_SECRET_JSON" \
        --region "$REGION" 2>/dev/null || \
    aws secretsmanager update-secret \
        --secret-id "$OPERA_SECRET_NAME" \
        --secret-string "$OPERA_SECRET_JSON" \
        --region "$REGION"

    echo "✓ OPERA webhook secret created/updated: $OPERA_SECRET_NAME"
else
    echo ""
    echo "⚠️  Skipping OPERA webhook signature key."
    echo "   Webhook signature verification will be disabled."
    echo "   You can add it later by re-running this script."
    echo ""

    # Create minimal secret to satisfy Lambda environment variable
    OPERA_SECRET_JSON='{"webhookSignatureKey":""}'

    aws secretsmanager create-secret \
        --name "$OPERA_SECRET_NAME" \
        --description "OPERA webhook configuration (no signature key)" \
        --secret-string "$OPERA_SECRET_JSON" \
        --region "$REGION" 2>/dev/null || \
    aws secretsmanager update-secret \
        --secret-id "$OPERA_SECRET_NAME" \
        --secret-string "$OPERA_SECRET_JSON" \
        --region "$REGION"

    echo "✓ OPERA secret created (no signature key): $OPERA_SECRET_NAME"
fi

echo ""
echo "════════════════════════════════════════════════════════════════"
echo "   ✓ Setup Complete!"
echo "════════════════════════════════════════════════════════════════"
echo ""
echo "Secrets stored in AWS Secrets Manager (KMS encrypted):"
echo "  • Salesforce OAuth: $SALESFORCE_SECRET_NAME"
echo "  • OPERA Webhook:    $OPERA_SECRET_NAME"
echo ""
echo "Next steps:"
echo ""
echo "  1. Build and deploy:"
echo "     npm install"
echo "     npm run build"
echo "     sam build"
echo "     sam deploy --guided"
echo ""
echo "  2. Configure OPERA webhook:"
echo "     - Get API Gateway URL from deployment output"
echo "     - Add webhook in OPERA Cloud admin"
echo "     - Point to: https://<api-id>.execute-api.$REGION.amazonaws.com/prod/webhook"
echo ""
echo "  3. Test the integration:"
echo "     - Send test webhook from OPERA"
echo "     - Check CloudWatch logs for success"
echo "     - Verify Account created in Salesforce"
echo ""
echo "To view secrets:"
echo "  aws secretsmanager get-secret-value --secret-id $SALESFORCE_SECRET_NAME --region $REGION"
echo "  aws secretsmanager get-secret-value --secret-id $OPERA_SECRET_NAME --region $REGION"
echo ""
echo "Need help? See docs/OAUTH_CREDENTIALS.md for detailed setup guides."
echo ""
