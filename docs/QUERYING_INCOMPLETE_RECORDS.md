# Querying Incomplete Records in Salesforce

When the OPERA Cloud sync integration encounters incomplete data (missing email or phone), it still creates the Account record but marks it with a description indicating which fields are missing.

## Finding Accounts with Incomplete Data

### SOQL Query: All Incomplete Records

```sql
SELECT Id, Name, Phone, Email__c, Description, CreatedDate
FROM Account
WHERE Description LIKE '%Synced from OPERA%Missing%'
ORDER BY CreatedDate DESC
```

### SOQL Query: Missing Email Only

```sql
SELECT Id, Name, Phone, Email__c, Description, CreatedDate
FROM Account
WHERE Description LIKE '%Missing%Email%'
ORDER BY CreatedDate DESC
```

### SOQL Query: Missing Phone Only

```sql
SELECT Id, Name, Phone, Email__c, Description, CreatedDate
FROM Account
WHERE Description LIKE '%Missing%Phone%'
ORDER BY CreatedDate DESC
```

### SOQL Query: Missing Both Email and Phone

```sql
SELECT Id, Name, Phone, Email__c, Description, CreatedDate
FROM Account
WHERE Description LIKE '%Missing%Email%'
  AND Description LIKE '%Missing%Phone%'
ORDER BY CreatedDate DESC
```

## Creating Salesforce Reports

### Report: Incomplete OPERA Accounts

1. Navigate to **Reports** tab in Salesforce
2. Click **New Report**
3. Select **Accounts** as the report type
4. Add filters:
   - **Description** contains `Synced from OPERA`
   - **Description** contains `Missing`
5. Add columns:
   - Account Name
   - Phone
   - Email (custom field)
   - Description
   - Created Date
   - Last Modified Date
6. Sort by **Created Date** (descending)
7. Save the report as "Incomplete OPERA Sync Records"

### Report: Accounts Missing Email

Create a similar report with filter:
- **Description** contains `Missing: Email` OR `Missing: Phone, Email`

## Creating a List View

1. Go to **Accounts** tab
2. Click gear icon next to list view dropdown
3. Select **New**
4. Set filter criteria:
   - **Description** contains `Synced from OPERA - Missing`
5. Select columns to display
6. Save as "OPERA - Incomplete Data"

## Follow-up Workflows

### Manual Follow-up Process

1. Run the report to get list of incomplete accounts
2. For each account:
   - Look up the reservation in OPERA Cloud
   - Gather missing contact information
   - Update the Salesforce record
   - Clear the "Missing" description once complete

### Bulk Update Process

If you obtain updated data from OPERA in bulk:

1. Export incomplete records from Salesforce:
   ```sql
   SELECT Id, Opera_Reservation_Id__c, Name
   FROM Account
   WHERE Description LIKE '%Missing%'
   ```

2. Match with OPERA data using `Opera_Reservation_Id__c`

3. Prepare CSV with columns:
   - `Id` (Salesforce Account ID)
   - `Phone`
   - `Email__c`
   - `Description` (set to empty or null)

4. Use Salesforce Data Loader or Workbench to bulk update

## Automation Ideas

### Process Builder / Flow

Create a Salesforce Flow that:
1. Triggers when Account Description contains "Missing"
2. Creates a Task for an account manager to follow up
3. Sets task priority based on how long ago the record was created

### Example Flow Logic

```
TRIGGER: Account record created or updated
CONDITION: Description LIKE '%Synced from OPERA%Missing%'
ACTIONS:
  1. Create Task
     - Subject: "Complete contact info for {Account.Name}"
     - Description: "Missing fields: {extract from Description}"
     - Assigned to: Account Owner
     - Due Date: Today + 7 days
  2. Send email notification to account owner
```

## Dashboard Metrics

Create a dashboard to track sync quality:

1. **Total OPERA Accounts Synced** (this month)
   - Filter: Description contains "Synced from OPERA"
   - Time range: This Month

2. **Incomplete Records** (pie chart)
   - Complete vs. Missing Email vs. Missing Phone

3. **Trend: Incomplete Records Over Time** (line chart)
   - Group by Created Date (week)
   - Show count of records with incomplete data

4. **Oldest Incomplete Records** (table)
   - Sort by Created Date ascending
   - Filter: Description contains "Missing"

## Data Quality Monitoring

### Weekly Review Query

```sql
SELECT
  COUNT(Id) as TotalRecords,
  SUM(CASE WHEN Email__c IS NULL THEN 1 ELSE 0 END) as MissingEmail,
  SUM(CASE WHEN Phone IS NULL THEN 1 ELSE 0 END) as MissingPhone
FROM Account
WHERE Description LIKE '%Synced from OPERA%'
  AND CreatedDate = THIS_WEEK
```

### Monthly Quality Report

Run this query at the end of each month:

```sql
SELECT
  CALENDAR_MONTH(CreatedDate) as Month,
  COUNT(Id) as TotalSynced,
  SUM(CASE WHEN Description LIKE '%Missing%' THEN 1 ELSE 0 END) as Incomplete,
  (SUM(CASE WHEN Description LIKE '%Missing%' THEN 1 ELSE 0 END) * 100.0 / COUNT(Id)) as IncompletePercentage
FROM Account
WHERE Description LIKE '%Synced from OPERA%'
GROUP BY CALENDAR_MONTH(CreatedDate)
ORDER BY CALENDAR_MONTH(CreatedDate) DESC
```

## Cleaning Up Completed Records

Once you've filled in missing data, update the Description to remove the "Missing" indicator:

```sql
-- Find accounts that now have complete data but still have the "Missing" marker
SELECT Id, Name, Description
FROM Account
WHERE Description LIKE '%Missing%'
  AND Email__c IS NOT NULL
  AND Phone IS NOT NULL
```

Then bulk update these records to set Description to a generic value:
```
Description = "Synced from OPERA Cloud"
```

## Integration with Data Enrichment Services

Consider integrating with data enrichment services to automatically fill missing data:

1. **Clearbit** - Email and company data lookup
2. **ZoomInfo** - Contact information enrichment
3. **FullContact** - Person data enrichment

These can be triggered via Salesforce Flow when incomplete records are detected.
