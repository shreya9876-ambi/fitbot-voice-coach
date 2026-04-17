import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_app/profile")({
  component: ProfilePage,
});

const schema = z.object({
  full_name: z.string().trim().min(1).max(100),
  age: z.number().int().min(10).max(120).optional(),
  gender: z.string().max(20).optional(),
  height_cm: z.number().min(80).max(260).optional(),
  weight_kg: z.number().min(25).max(400).optional(),
  fitness_goal: z.string().max(50).optional(),
});

function ProfilePage() {
  const { user } = useAuth();
  const [form, setForm] = useState({
    full_name: "",
    age: "",
    gender: "",
    height_cm: "",
    weight_kg: "",
    fitness_goal: "",
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setForm({
            full_name: data.full_name ?? "",
            age: data.age?.toString() ?? "",
            gender: data.gender ?? "",
            height_cm: data.height_cm?.toString() ?? "",
            weight_kg: data.weight_kg?.toString() ?? "",
            fitness_goal: data.fitness_goal ?? "",
          });
        }
      });
  }, [user]);

  const bmi = (() => {
    const h = parseFloat(form.height_cm);
    const w = parseFloat(form.weight_kg);
    if (!h || !w) return null;
    return (w / Math.pow(h / 100, 2)).toFixed(1);
  })();

  const bmiCategory = (() => {
    if (!bmi) return "";
    const v = parseFloat(bmi);
    if (v < 18.5) return "Underweight";
    if (v < 25) return "Normal";
    if (v < 30) return "Overweight";
    return "Obese";
  })();

  const handleSave = async () => {
    if (!user) return;
    const payload = {
      full_name: form.full_name.trim(),
      age: form.age ? Number(form.age) : undefined,
      gender: form.gender || undefined,
      height_cm: form.height_cm ? Number(form.height_cm) : undefined,
      weight_kg: form.weight_kg ? Number(form.weight_kg) : undefined,
      fitness_goal: form.fitness_goal || undefined,
    };
    try {
      schema.parse(payload);
    } catch (err) {
      if (err instanceof z.ZodError) {
        toast.error(err.issues[0].message);
        return;
      }
    }
    setBusy(true);
    const { error } = await supabase
      .from("profiles")
      .upsert({ user_id: user.id, ...payload }, { onConflict: "user_id" });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("Profile saved");
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
        <p className="text-sm text-muted-foreground">Your fitness identity</p>
      </div>

      <Card className="bg-gradient-card">
        <CardHeader>
          <CardTitle>Personal stats</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="full_name">Name</Label>
            <Input id="full_name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} maxLength={100} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="age">Age</Label>
              <Input id="age" type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Gender</Label>
              <Select value={form.gender} onValueChange={(v) => setForm({ ...form, gender: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="height">Height (cm)</Label>
              <Input id="height" type="number" value={form.height_cm} onChange={(e) => setForm({ ...form, height_cm: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="weight">Weight (kg)</Label>
              <Input id="weight" type="number" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Fitness goal</Label>
            <Select value={form.fitness_goal} onValueChange={(v) => setForm({ ...form, fitness_goal: v })}>
              <SelectTrigger><SelectValue placeholder="Select goal" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="weight_loss">Weight loss</SelectItem>
                <SelectItem value="muscle_gain">Muscle gain</SelectItem>
                <SelectItem value="maintenance">Maintenance</SelectItem>
                <SelectItem value="endurance">Endurance</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={handleSave} disabled={busy} className="w-full bg-gradient-primary text-primary-foreground">
            Save profile
          </Button>
        </CardContent>
      </Card>

      {bmi && (
        <Card className="bg-gradient-card">
          <CardHeader>
            <CardTitle>BMI</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-3">
              <span className="text-5xl font-bold text-primary">{bmi}</span>
              <span className="text-sm text-muted-foreground">{bmiCategory}</span>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
