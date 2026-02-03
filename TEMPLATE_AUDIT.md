# SAM Template Audit Report

Date: 2026-02-03

## 🔴 Critical Issues

### 1. Lambda Function URL has no authentication
**Location:** `ReceiverFunction.FunctionUrlConfig.AuthType: NONE`

**Risk:** Anyone who discovers the URL can send requests, potentially causing:
- Spam/abuse
- Cost from unwanted invocations
- Potential DoS

**Recommendation:**
```yaml
FunctionUrlConfig:
  AuthType: AWS_IAM  # Requires signed requests
  InvokeMode: BUFFERED
  Cors:  # Only if needed for browser access
    AllowOrigins:
      - "https://your-opera-domain.com"
```

Or implement webhook signature verification in code using the OPERA secret.

### 2. No encryption on SQS queues
**Location:** `OperaEventsQueue` and `DeadLetterQueue`

**Risk:** Messages contain PII (guest names, emails, phone numbers) and are stored unencrypted.

**Recommendation:**
```yaml
OperaEventsQueue:
  Type: AWS::SQS::Queue
  Properties:
    QueueName: opera-events-queue
    SqsManagedSseEnabled: true  # AWS-managed encryption (free)
    # OR for more control:
    # KmsMasterKeyId: !Ref QueueEncryptionKey
    # KmsDataKeyReusePeriodSeconds: 300
```

### 3. No encryption on SNS topic
**Location:** `AlertTopic`

**Risk:** Alert messages might contain sensitive information.

**Recommendation:**
```yaml
AlertTopic:
  Type: AWS::SNS::Topic
  Properties:
    TopicName: opera-sync-alerts
    DisplayName: OPERA Salesforce Sync Alerts
    KmsMasterKeyId: alias/aws/sns  # Use AWS-managed key
```

---

## ⚠️ High Priority Issues

### 4. Hardcoded resource names prevent multiple deployments
**Location:** All resource names

**Problem:** Can't deploy dev/staging/prod stacks in same account/region.

**Recommendation:** Add environment parameter and use dynamic names:
```yaml
Parameters:
  Environment:
    Type: String
    Default: prod
    AllowedValues: [dev, staging, prod]
    Description: Environment name

Resources:
  OperaEventsQueue:
    Type: AWS::SQS::Queue
    Properties:
      QueueName: !Sub '${Environment}-opera-events-queue'
```

### 5. No CloudWatch Logs retention policy
**Location:** Lambda functions (implicit)

**Problem:** Logs kept forever = increasing costs.

**Recommendation:** Add log group resources:
```yaml
ReceiverLogGroup:
  Type: AWS::Logs::LogGroup
  Properties:
    LogGroupName: !Sub '/aws/lambda/${ReceiverFunction}'
    RetentionInDays: 30  # or 7, 14, 60, 90

ProcessorLogGroup:
  Type: AWS::Logs::LogGroup
  Properties:
    LogGroupName: !Sub '/aws/lambda/${ProcessorFunction}'
    RetentionInDays: 30
```

### 6. No resource tags
**Location:** All resources

**Problem:** Can't track costs, ownership, or organize resources.

**Recommendation:** Add global tags:
```yaml
Globals:
  Function:
    Tags:
      Project: OPERA-Salesforce-Sync
      ManagedBy: SAM
      Environment: !Ref Environment
      CostCenter: IT
```

And add Tags property to all resources.

### 7. No reserved concurrent executions
**Location:** Lambda functions

**Problem:** A spike in traffic could consume all account concurrency, affecting other Lambdas.

**Recommendation:**
```yaml
ReceiverFunction:
  Properties:
    ReservedConcurrentExecutions: 10  # Max concurrent executions

ProcessorFunction:
  Properties:
    ReservedConcurrentExecutions: 10
```

---

## 📊 Monitoring Improvements

### 8. Missing critical alarms

**Recommended additions:**

```yaml
# Alarm for messages aging in queue
QueueAgeAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmName: !Sub '${Environment}-opera-queue-age'
    AlarmDescription: Messages waiting too long in queue
    MetricName: ApproximateAgeOfOldestMessage
    Namespace: AWS/SQS
    Statistic: Maximum
    Period: 300
    EvaluationPeriods: 2
    Threshold: 300  # 5 minutes
    ComparisonOperator: GreaterThanThreshold
    Dimensions:
      - Name: QueueName
        Value: !GetAtt OperaEventsQueue.QueueName

# Alarm for Lambda throttles
ProcessorThrottleAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmName: !Sub '${Environment}-processor-throttles'
    MetricName: Throttles
    Namespace: AWS/Lambda
    Statistic: Sum
    Period: 300
    EvaluationPeriods: 1
    Threshold: 5
    ComparisonOperator: GreaterThanThreshold

# Alarm for Lambda approaching timeout
ProcessorDurationAlarm:
  Type: AWS::CloudWatch::Alarm
  Properties:
    AlarmName: !Sub '${Environment}-processor-duration'
    MetricName: Duration
    Namespace: AWS/Lambda
    Statistic: Maximum
    Period: 300
    EvaluationPeriods: 2
    Threshold: 50000  # 50 seconds (83% of 60s timeout)
    ComparisonOperator: GreaterThanThreshold
```

### 9. Alarms use only 1 evaluation period

**Problem:** Can cause false positives from transient issues.

**Recommendation:** Use 2+ evaluation periods:
```yaml
DLQAlarm:
  Properties:
    EvaluationPeriods: 2  # Must fail twice
    DatapointsToAlarm: 2  # Both datapoints must be alarming
```

### 10. No OKActions on alarms

**Recommendation:** Add recovery notifications:
```yaml
DLQAlarm:
  Properties:
    AlarmActions: [!Ref AlertTopic]
    OKActions: [!Ref AlertTopic]  # Notify when recovered
```

---

## 🛠️ Operational Improvements

### 11. No X-Ray tracing enabled

**Recommendation:**
```yaml
Globals:
  Function:
    Tracing: Active  # Enable X-Ray tracing

# Add X-Ray policy
ProcessorFunction:
  Policies:
    - AWSXRayDaemonWriteAccess
```

### 12. No partial batch failure handling

**Location:** `ProcessorFunction.Events.SQSEvent`

**Problem:** If one message in batch fails, all 10 messages are retried.

**Recommendation:**
```yaml
Events:
  SQSEvent:
    Type: SQS
    Properties:
      Queue: !GetAtt OperaEventsQueue.Arn
      BatchSize: 10
      MaximumBatchingWindowInSeconds: 5
      FunctionResponseTypes:
        - ReportBatchItemFailures  # Return failed items only
```

Then update Lambda code to return:
```typescript
return {
  batchItemFailures: failedItems.map(item => ({
    itemIdentifier: item.messageId
  }))
};
```

### 13. No Lambda function descriptions

**Recommendation:**
```yaml
ReceiverFunction:
  Properties:
    Description: Receives OPERA PMS webhook events and queues them for processing
```

### 14. No DependsOn for LogGroups

**Problem:** Lambda might create log group before explicit one, causing conflicts.

**Recommendation:**
```yaml
ReceiverFunction:
  DependsOn: ReceiverLogGroup
```

---

## 💰 Cost Optimization

### 15. Global timeout is misleading

**Problem:** Global timeout is 30s but both functions override it (10s and 60s).

**Recommendation:** Remove global timeout or set it to the most common value.

### 16. CodeUri includes everything

**Problem:** `CodeUri: ./` includes all files (docs, tests, etc.)

**Recommendation:**
```yaml
Globals:
  Function:
    CodeUri: ./
    Handler: dist/handler.handler
    # Add .samignore file to exclude unnecessary files
```

Create `.samignore`:
```
docs/
*.md
tests/
*.test.ts
.git/
node_modules/
```

---

## 🎯 Priority Recommendations

### Must Fix (Security):
1. ✅ Add SQS encryption (SqsManagedSseEnabled: true)
2. ✅ Add webhook signature verification OR use AWS_IAM auth on Function URL
3. ✅ Add CloudWatch Logs retention (30 days)

### Should Fix (Production Readiness):
4. ✅ Add Environment parameter and dynamic resource names
5. ✅ Add resource tags
6. ✅ Add ReservedConcurrentExecutions
7. ✅ Add queue age alarm
8. ✅ Enable X-Ray tracing
9. ✅ Add partial batch failure handling

### Nice to Have (Improvements):
10. ✅ Add Lambda throttle alarms
11. ✅ Add Lambda duration alarms
12. ✅ Increase alarm evaluation periods to 2
13. ✅ Add OKActions to alarms
14. ✅ Add function descriptions
15. ✅ Create .samignore file

---

## Summary

**Total Issues Found:** 16
- 🔴 Critical: 3
- ⚠️ High Priority: 5
- 📊 Monitoring: 5
- 💰 Cost/Operational: 3

**Estimated effort to fix critical issues:** 30 minutes
**Estimated effort to fix all issues:** 2-3 hours
