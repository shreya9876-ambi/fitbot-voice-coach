
# FitBot — Personalized Voice-Enabled Fitness Assistant

A modern, dark-themed fitness app with AI-generated plans, voice chatbot onboarding, and weekly progress tracking.

## Design direction
- **Theme**: Dark background, electric blue (#3B82F6-ish) accents, sleek/minimal
- **Typography**: Clean sans-serif, generous spacing
- **Components**: Cards with subtle borders, progress bars, charts (Recharts), gradient highlights on key CTAs

## Auth (Lovable Cloud)
- Email + password sign up / login
- Google OAuth sign-in
- Auto-redirect to `/dashboard` after login
- Protected routes via `_authenticated` layout

## Database (Lovable Cloud / Supabase)
- `profiles` — name, age, gender, height, weight, fitness_goal (linked to auth user, RLS)
- `chat_messages` — conversation history per user
- `fitness_intake` — structured answers (days/week, goal, equipment, water, protein)
- `weekly_plans` — AI-generated workout + diet + hydration plan (JSON)
- `daily_logs` — date, workout_completed, water_ml, notes

## Pages & Flow
1. **Landing / Auth** — hero + sign in / sign up (email + Google)
2. **Dashboard** — today's workout card, water progress ring, streak counter, weekly progress chart, motivational quote
3. **Profile** — view/edit personal stats, BMI auto-calc, fitness goal selector
4. **Voice Chatbot** (`/chat`) — Web Speech API for voice input + text input, structured onboarding questions (days/week, goal, equipment, water, protein), saves answers to `fitness_intake`, then triggers plan generation
5. **Weekly Plan** (`/plan`) — day-by-day workout breakdown, hydration target, diet suggestions, regenerate button
6. **Progress Tracker** (`/progress`) — daily check-ins (workout done, water log), weekly bar chart, streak tracking

## AI integration (Lovable AI Gateway)
- Edge/server function takes intake answers + profile → generates structured weekly plan (workout per day, hydration, diet tips) using Gemini
- Chatbot replies use Lovable AI for natural conversation between structured questions
- Motivational message on dashboard (cached daily)

## Extras included
- BMI calculator on profile
- Streak tracking on dashboard
- Daily motivational message
- Dark mode (default, since theme is dark)
- Voice input via Web Speech API (browser-native, English)

## Build order
1. Set up Lovable Cloud + auth (email + Google) + profile table
2. Landing/auth pages + protected layout
3. Profile page with BMI
4. Dashboard shell with placeholder widgets
5. Voice chatbot + intake storage
6. AI plan generation server function + Weekly Plan page
7. Progress tracker + daily logs + charts
8. Polish: streak, motivational messages, animations
