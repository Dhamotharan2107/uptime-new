# Daily Page Fix - Button Not Working Issue

## Problem Identified

The right/wrong buttons and save button are not working because:

1. **toggleAnswer function** is using `checkin?.id || q.id`, but `checkin` is `undefined` for new answers
2. The API expects `checkin_id` but the frontend is sending `question_id`
3. Need to query database to get the checkin_id first

## Solution

I'll update both the frontend and backend to make this work properly.

### Changes Needed

1. **Frontend (Daily.tsx)**:
   - Update `toggleAnswer` to query database for checkin_id first
   - Update `toggleRestriction` similarly
   - Make sure it handles new vs existing checkins correctly

2. **Backend (main.py)**:
   - Update API endpoints to accept question_id instead of checkin_id
   - This makes it more intuitive for the frontend

Let me fix this now...
