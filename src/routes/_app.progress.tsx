import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format, startOfWeek, addDays } from "date-fns";
import { Droplet, Check, Flame, Plus, Minus, Trophy, Target, TrendingUp, Calendar } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis, Tooltip as RTooltip, Cell } from "recharts";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/progress")({
  component: ProgressPage,
});

type Log = { log_date: string; workout_completed: boolean; water_ml: number };

function ProgressPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<Log[]>([]);
  const [waterGoal, setWaterGoal] = useState(2500);
  const today = format(new Date(), "yyyy-MM-dd");
  const todayLog = logs.find((l) => l.log_date === today);

  const load = async () => {
    if (!user) return;
    const since = format(addDays(new Date(), -29), "yyyy-MM-dd");
    const [{ data: logsData }, { data: planData }] = await Promise.all([
      supabase.from("daily_logs").select("log_date, workout_completed, water_ml")
        .eq("user_id", user.id).gte("log_date", since).order("log_date"),
      supabase.from("weekly_plans").select("plan").eq("user_id", user.id)
        .order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    if (logsData) setLogs(logsData);
    const ml = (planData?.plan as { hydration_ml?: number } | null)?.hydration_ml;
    if (typeof ml === "number") setWaterGoal(ml);
  };

  useEffect(() => { load(); }, [user]);

  const upsert = async (patch: Partial<Log>) => {
    if (!user) return;
    const existing = todayLog ?? { log_date: today, workout_completed: false, water_ml: 0 };
    const next = { ...existing, ...patch, user_id: user.id, log_date: today };
    const { error } = await supabase.from("daily_logs").upsert(next, { onConflict: "user_id,log_date" });
    if (error) toast.error(error.message);
    else load();
  };

  const toggleWorkout = (v: boolean) => upsert({ workout_completed: v });
  const addWater = (delta: number) => upsert({ water_ml: Math.max(0, (todayLog?.water_ml ?? 0) + delta) });

  // Weekly chart
  const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const map = new Map(logs.map((l) => [l.log_date, l]));
  const weekData = Array.from({ length: 7 }).map((_, i) => {
    const d = addDays(weekStart, i);
    const k = format(d, "yyyy-MM-dd");
    const l = map.get(k);
    return {
      day: format(d, "EEE"),
      water: l?.water_ml ?? 0,
      done: l?.workout_completed ? 1 : 0,
    };
  });

  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const d = format(addDays(new Date(), -i), "yyyy-MM-dd");
    if (map.get(d)?.workout_completed) streak++;
    else break;
  }

  // Longest streak across loaded history
  let longestStreak = 0;
  let runStreak = 0;
  const sortedDates = [...logs].sort((a, b) => a.log_date.localeCompare(b.log_date));
  let prev: Date | null = null;
  for (const l of sortedDates) {
    const d = new Date(l.log_date);
    if (l.workout_completed) {
      if (prev && (d.getTime() - prev.getTime()) === 86400000) runStreak++;
      else runStreak = 1;
      longestStreak = Math.max(longestStreak, runStreak);
      prev = d;
    } else {
      runStreak = 0;
      prev = null;
    }
  }

  // Water metrics
  const waterToday = todayLog?.water_ml ?? 0;
  const waterPct = Math.min(100, Math.round((waterToday / Math.max(1, waterGoal)) * 100));
  const waterRemaining = Math.max(0, waterGoal - waterToday);
  const waterStatus =
    waterPct >= 100 ? { label: "Goal reached 🎉", tone: "text-success" } :
    waterPct >= 75 ? { label: "Almost there", tone: "text-primary" } :
    waterPct >= 40 ? { label: "Keep sipping", tone: "text-muted-foreground" } :
    { label: "Low — drink up", tone: "text-destructive" };

  // Weekly metrics
  const workoutsThisWeek = weekData.reduce((sum, d) => sum + d.done, 0);
  const weeklyWorkoutGoal = 5;
  const workoutPct = Math.min(100, Math.round((workoutsThisWeek / weeklyWorkoutGoal) * 100));
  const weeklyWaterTotal = weekData.reduce((sum, d) => sum + d.water, 0);
  const weeklyWaterAvg = Math.round(weeklyWaterTotal / 7);
  const weeklyWaterPct = Math.min(100, Math.round((weeklyWaterAvg / Math.max(1, waterGoal)) * 100));
  const daysActive = logs.filter((l) => l.workout_completed || l.water_ml > 0).length;

  // Hydration streak (consecutive days hitting water goal, ending today/yesterday)
  let hydrationStreak = 0;
  for (let i = 0; i < 365; i++) {
    const d = format(addDays(new Date(), -i), "yyyy-MM-dd");
    if ((map.get(d)?.water_ml ?? 0) >= waterGoal) hydrationStreak++;
    else break;
  }
  const bestWaterDay = weekData.reduce((best, d) => (d.water > best.water ? d : best), weekData[0]);
  const totalWorkouts30d = logs.filter((l) => l.workout_completed).length;
  const totalWater30d = logs.reduce((s, l) => s + (l.water_ml ?? 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Progress</h1>
        <p className="text-sm text-muted-foreground">Daily check-ins, streaks, and weekly trends</p>
      </div>

      {/* At-a-glance stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile icon={Flame} label="Current streak" value={`${streak}d`} hint={streak > 0 ? "Keep it going!" : "Start today"} tone="text-orange-500" />
        <StatTile icon={Trophy} label="Longest streak" value={`${longestStreak}d`} hint="Personal best" tone="text-yellow-500" />
        <StatTile icon={Target} label="Workouts / week" value={`${workoutsThisWeek}/${weeklyWorkoutGoal}`} hint={`${workoutPct}% of goal`} tone="text-primary" />
        <StatTile icon={Calendar} label="Active days" value={`${daysActive}`} hint="Last 30 days" tone="text-success" />
      </div>

      {/* Secondary stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile icon={Droplet} label="Hydration streak" value={`${hydrationStreak}d`} hint="Goal hit in a row" tone="text-primary" />
        <StatTile icon={Trophy} label="Best water day" value={`${bestWaterDay?.water ?? 0}ml`} hint={`${bestWaterDay?.day ?? "—"} this week`} tone="text-cyan-500" />
        <StatTile icon={Check} label="30-day workouts" value={`${totalWorkouts30d}`} hint="Sessions logged" tone="text-success" />
        <StatTile icon={Droplet} label="30-day water" value={`${(totalWater30d / 1000).toFixed(1)}L`} hint="Total intake" tone="text-blue-500" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Today's workout</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`flex h-10 w-10 items-center justify-center rounded-full ${todayLog?.workout_completed ? "bg-success/20" : "bg-secondary"}`}>
                  <Check className={`h-5 w-5 ${todayLog?.workout_completed ? "text-success" : "text-muted-foreground"}`} />
                </div>
                <div>
                  <div className="font-semibold">{todayLog?.workout_completed ? "Completed" : "Mark complete"}</div>
                  <div className="text-xs text-muted-foreground">🔥 {streak}-day streak · best {longestStreak}d</div>
                </div>
              </div>
              <Switch checked={todayLog?.workout_completed ?? false} onCheckedChange={toggleWorkout} />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Weekly workout goal</span>
                <span className="font-medium">{workoutsThisWeek} of {weeklyWorkoutGoal}</span>
              </div>
              <Progress value={workoutPct} className="h-2" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-muted-foreground">
              <Droplet className="h-4 w-4 text-primary" /> Water today
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-3xl font-bold tabular-nums">
                  {waterToday}
                  <span className="ml-1 text-base font-normal text-muted-foreground">/ {waterGoal} ml</span>
                </div>
                <div className={cn("mt-1 text-xs font-medium", waterStatus.tone)}>{waterStatus.label}</div>
              </div>
              <div className="flex gap-2">
                <Button size="icon" variant="outline" onClick={() => addWater(-250)} aria-label="Remove 250 ml"><Minus className="h-4 w-4" /></Button>
                <Button size="icon" onClick={() => addWater(250)} className="bg-gradient-primary text-primary-foreground" aria-label="Add 250 ml"><Plus className="h-4 w-4" /></Button>
              </div>
            </div>
            <div>
              <Progress value={waterPct} className="h-3" />
              <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                <span className="tabular-nums">{waterPct}% of goal</span>
                <span className="tabular-nums">
                  {waterRemaining > 0 ? `${waterRemaining} ml left · ~${Math.ceil(waterRemaining / 250)} cups` : "Goal complete ✅"}
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">+/- 250 ml per tap (≈ 1 cup)</p>
          </CardContent>
        </Card>
      </div>

      <Card className="bg-gradient-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <TrendingUp className="h-4 w-4 text-primary" /> This week at a glance
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Workouts completed</span>
              <span className="font-medium tabular-nums">{workoutsThisWeek} / {weeklyWorkoutGoal} ({workoutPct}%)</span>
            </div>
            <Progress value={workoutPct} className="h-2" />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Consistency rate</span>
              <span className="font-medium tabular-nums">{Math.round((daysActive / 30) * 100)}%</span>
            </div>
            <Progress value={Math.round((daysActive / 30) * 100)} className="h-2" />
            <p className="mt-1 text-xs text-muted-foreground">{daysActive} active days in the last 30</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Droplet className="h-5 w-5 text-primary" /> Weekly water intake</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekData}>
                <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={12} unit=" ml" width={70} />
                <RTooltip contentStyle={{ background: "var(--color-card)", border: "1px solid var(--color-border)", borderRadius: 8 }} />
                <Bar dataKey="water" radius={[6, 6, 0, 0]}>
                  {weekData.map((d, i) => (
                    <Cell key={i} fill={d.water >= waterGoal ? "var(--color-success)" : "var(--color-primary)"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Days that hit your {waterGoal} ml goal appear in green.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Flame className="h-5 w-5 text-primary" /> Workout consistency</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekData}>
                <XAxis dataKey="day" stroke="var(--color-muted-foreground)" fontSize={12} />
                <YAxis stroke="var(--color-muted-foreground)" fontSize={12} domain={[0, 1]} ticks={[0, 1]} />
                <Bar dataKey="done" radius={[6, 6, 0, 0]}>
                  {weekData.map((d, i) => <Cell key={i} fill={d.done ? "var(--color-success)" : "var(--color-muted)"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Green bars = workout completed. {workoutsThisWeek}/{weeklyWorkoutGoal} done this week.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function StatTile({
  icon: Icon, label, value, hint, tone,
}: {
  icon: typeof Flame; label: string; value: string; hint: string; tone: string;
}) {
  return (
    <Card className="bg-gradient-card">
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Icon className={cn("h-4 w-4", tone)} />
          {label}
        </div>
        <div className="mt-1 text-2xl font-bold tabular-nums">{value}</div>
        <div className="text-xs text-muted-foreground">{hint}</div>
      </CardContent>
    </Card>
  );
}
