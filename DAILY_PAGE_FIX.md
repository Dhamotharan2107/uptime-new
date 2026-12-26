# Daily Page Fix - Right/Wrong and Restrictions

## Issues Fixed

1. **No right/wrong functionality** - Now supports "right" and "wrong" answers
2. **No restriction functionality** - Can now restrict previous answers
3. **Cannot restrict recent answers** - Added endpoint to bulk restrict

## What Was Added

### Database Changes
- Added `restricted` column to `daily_checkins` table (INTEGER DEFAULT 0)
- Migration automatically adds this column on startup

### New API Endpoints

#### 1. Get Daily Checkins
```bash
GET /api/daily/checkins?date=2026-07-17
```
Returns all questions for a specific date with their answers and restriction status.

**Response**:
```json
[
  {
    "question_id": 1,
    "question": "Did you complete your daily task?",
    "active": 1,
    "checkin_date": "2026-07-17",
    "answer": "right",
    "restricted": 0
  }
]
```

#### 2. Get Restrictions
```bash
GET /api/daily/restrictions
```
Returns all restricted answers.

**Response**:
```json
[
  {
    "question_id": 1,
    "question": "Did you complete your daily task?",
    "checkin_date": "2026-07-16",
    "answer": "wrong",
    "restricted": 1
  }
]
```

#### 3. Upsert Checkins (Supports Right/Wrong)
```bash
POST /api/daily/checkins
Content-Type: application/json

{
  "date": "2026-07-17",
  "answers": [
    {
      "question_id": 1,
      "answer": "right",
      "restricted": false
    },
    {
      "question_id": 2,
      "answer": "wrong",
      "restricted": true
    }
  ]
}
```

**Supported answers**: "right", "wrong", "yes", "no" (any will be converted to right/wrong)

#### 4. Toggle Restriction
```bash
PATCH /api/daily/checkins/{checkin_id}/toggle-restrict
Content-Type: application/json

{
  "restricted": true
}
```

#### 5. Toggle Answer
```bash
PATCH /api/daily/checkins/{checkin_id}/toggle-answer
Content-Type: application/json

{
  "answer": "right"  // or "wrong"
}
```

#### 6. Restrict Recent Answers (NEW!)
```bash
POST /api/daily/restrict
Content-Type: application/json

{
  "days": 7,
  "answer_type": "wrong"
}
```

**Parameters**:
- `days` (optional, default 7): Number of days to look back (1-30)
- `answer_type` (required): "right" or "wrong"

**Example**: Restrict all "wrong" answers from the last 7 days

**Response**:
```json
{
  "ok": true,
  "restricted_count": 5,
  "period_days": 7,
  "answer_type": "wrong"
}
```

## How to Use

### Step 1: Create Daily Questions
Users can create questions through the UI (endpoints: GET/POST/PUT `/api/daily/questions`)

### Step 2: Answer Questions
Submit answers for a date:
```bash
POST /api/daily/checkins
{
  "date": "2026-07-17",
  "answers": [
    {"question_id": 1, "answer": "right"}
  ]
}
```

### Step 3: Mark Answers as Restricted
For any checkin, toggle the restriction status:
```bash
PATCH /api/daily/checkins/123/toggle-restrict
{
  "restricted": true
}
```

### Step 4: Bulk Restrict Recent Answers
Restrict all "wrong" answers from the last 7 days:
```bash
POST /api/daily/restrict
{
  "days": 10,
  "answer_type": "wrong"
}
```

This will:
1. Find all checkins with "wrong" answer in the last 10 days
2. Find checkins with "right" answer within the same questions
3. Mark all of them as restricted

### Step 5: View Restrictions
```bash
GET /api/daily/restrictions
```

View all restricted answers for filtering or review.

## Frontend Integration

The daily page should now support:

1. **Answer Display**: Show "Right" or "Wrong" instead of "Yes"/"No"

2. **Toggle Buttons**: 
   - Button to toggle between Right/Wrong
   - Lock icon/button to toggle restriction status

3. **Restriction Button**:
   - Button to bulk restrict recent answers
   - Dropdown to select:
     - Number of days (1-30)
     - Answer type (Right/Wrong)
   - "Restrict X recent [answer_type] answers" button

4. **Restricted Badge**: Show a badge on answers that are restricted

## Example Frontend Flow

1. **Day View**: User sees all questions for today
   - Click "Right" or "Wrong" to answer
   - Click lock icon to mark as restricted

2. **Restrictions Panel**:
   - Button: "Restrict Recent Answers"
   - Modal: Select days (1-7-14-30) and answer type (Right/Wrong)
   - Confirm and apply

3. **View Restrictions**:
   - List of all restricted answers
   - Can unrestrict individual answers
   - Can view date and question context

## Data Flow

```
Create Question → Answer Question → Toggle Restriction → Bulk Restrict
     ↓                  ↓                   ↓                    ↓
  daily_questions   daily_checkins      restricted=1/0    restricted=1
```

## Database Schema

### daily_questions
```sql
- id
- user_id
- question
- active
- start_date
- schedule_type (daily/weekly/specific)
- weekday (for weekly questions)
- created_at
- updated_at
```

### daily_checkins
```sql
- id
- user_id
- question_id
- checkin_date
- answer (right/wrong)
- restricted (0/1)
- updated_at
```

## Testing

### Test 1: Basic Checkins
```bash
# Get daily questions
curl https://opentrack-manager.hf.space/api/daily/questions

# Answer a question
curl -X POST https://opentrack-manager.hf.space/api/daily/checkins \
  -H "Content-Type: application/json" \
  -d '{
    "date": "2026-07-17",
    "answers": [
      {"question_id": 1, "answer": "right"}
    ]
  }'

# Check if answer is stored
curl https://opentrack-manager.hf.space/api/daily/checkins?date=2026-07-17
```

### Test 2: Restriction Toggle
```bash
# Toggle restriction
curl -X PATCH https://opentrack-manager.hf.space/api/daily/checkins/1/toggle-restrict \
  -H "Content-Type: application/json" \
  -d '{"restricted": true}'

# Check restrictions
curl https://opentrack-manager.hf.space/api/daily/restrictions
```

### Test 3: Bulk Restrict
```bash
# Restrict recent wrong answers
curl -X POST https://opentrack-manager.hf.space/api/daily/restrict \
  -H "Content-Type: application/json" \
  -d '{"days": 7, "answer_type": "wrong"}'

# Verify restricted count increased
curl https://opentrack-manager.hf.space/api/daily/restrictions
```

## Migration

No manual migration needed. The column is added automatically on startup:

```python
# database.py Line 326
("daily_checkins", [("answer", "TEXT DEFAULT 'yes'"), ("restricted", "INTEGER DEFAULT 0"), ("updated_at", "TIMESTAMP")])
```

## Troubleshooting

### Issue: Checkins not showing
**Solution**: Make sure to include date parameter: `/api/daily/checkins?date=2026-07-17`

### Issue: Toggle restriction doesn't work
**Solution**: Check user_id matches in URL and auth header

### Issue: Bulk restrict finds no results
**Solution**: 
1. Check if there are actually checkins with that answer_type
2. Try a larger number of days
3. Verify the checkins are for the current user

## Future Enhancements

1. **Analytics**: Show statistics of right vs wrong answers
2. **Reminder System**: Remind users to answer daily questions
3. **Trend Analysis**: Visualize right/wrong trends over time
4. **Export**: Export restricted answers as report
5. **Undo**: Undo recent bulk restrictions

## Summary

✅ Fixed: Right/Wrong answer support
✅ Fixed: Individual answer restriction
✅ Fixed: Bulk restrict recent answers
✅ Added: Complete API endpoints for daily page features
✅ Added: Migration for restricted column
✅ Added: Detailed logging for all actions
