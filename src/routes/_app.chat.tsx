import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Sparkles, Bot, User as UserIcon, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/chat")({
  component: ChatPage,
});

type Msg = { role: "user" | "assistant"; content: string };

const QUESTIONS = [
  { key: "days_per_week", q: "To begin, how many days per week are you able to commit to training? Please answer with a number between one and seven." },
  { key: "goal", q: "Thank you. What is your primary fitness objective? For example: weight loss, muscle gain, general maintenance, or endurance." },
  { key: "equipment", q: "Understood. What equipment do you have available? You may mention dumbbells, resistance bands, a full gym, or none." },
  { key: "water_goal_ml", q: "Noted. What is your target daily water intake, in millilitres? A typical range is between two thousand and three thousand." },
  { key: "protein_intake", q: "Finally, do you actively prioritise protein intake in your diet? Please answer yes or no." },
] as const;

function ChatPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "Good day, and welcome to FitBot. I am your personal fitness assistant. I will guide you through a brief consultation so I can prepare a personalised weekly plan tailored to your needs." },
    { role: "assistant", content: QUESTIONS[0].q },
  ]);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  const recogRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const spokenRef = useRef<Set<number>>(new Set());
  const stepRef = useRef(0);
  const generatingRef = useRef(false);

  // Hard guard: no chat without login
  useEffect(() => {
    if (!loading && !user) router.navigate({ to: "/auth" });
  }, [user, loading, router]);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  useEffect(() => {
    generatingRef.current = generating;
  }, [generating]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  // Cleanup speech on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      try { recogRef.current?.stop(); } catch { /* noop */ }
    };
  }, []);

  const stopSpeaking = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const startListening = (auto = false) => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      if (!auto) toast.error("Voice input is not supported in this browser. Please type your answer.");
      return;
    }
    if (listening) return;
    const recog = new SR();
    recog.lang = "en-US";
    recog.interimResults = false;
    recog.continuous = false;
    recog.onresult = (e: any) => {
      const text = e.results[0][0].transcript;
      setListening(false);
      void submitAnswer(text);
    };
    recog.onerror = () => setListening(false);
    recog.onend = () => setListening(false);
    recogRef.current = recog;
    try {
      recog.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  const stopListening = () => {
    try { recogRef.current?.stop(); } catch { /* noop */ }
    setListening(false);
  };

  // Speak the latest assistant message; auto-listen when speaking ends
  useEffect(() => {
    if (!voiceEnabled) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const lastIdx = messages.length - 1;
    const last = messages[lastIdx];
    if (!last || last.role !== "assistant") return;
    if (spokenRef.current.has(lastIdx)) return;
    spokenRef.current.add(lastIdx);

    const speakNow = () => {
      const utter = new SpeechSynthesisUtterance(last.content);
      utter.lang = "en-US";
      utter.rate = 1;
      utter.pitch = 1;
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /en-(US|GB)/i.test(v.lang) && /female|samantha|google|natural|aria/i.test(v.name)) ||
        voices.find((v) => /en-(US|GB)/i.test(v.lang)) ||
        voices[0];
      if (preferred) utter.voice = preferred;
      setSpeaking(true);
      utter.onend = () => {
        setSpeaking(false);
        if (stepRef.current < QUESTIONS.length && !generatingRef.current) {
          startListening(true);
        }
      };
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utter);
    };

    // Voices may load async
    if (window.speechSynthesis.getVoices().length === 0) {
      const handler = () => {
        speakNow();
        window.speechSynthesis.onvoiceschanged = null;
      };
      window.speechSynthesis.onvoiceschanged = handler;
      // fallback in case the event never fires
      setTimeout(speakNow, 250);
    } else {
      speakNow();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, voiceEnabled]);

  const generatePlan = async (finalAnswers: Record<string, string>) => {
    if (!user) return;
    setGenerating(true);

    const intakePayload = {
      user_id: user.id,
      days_per_week: parseInt(finalAnswers.days_per_week) || null,
      goal: finalAnswers.goal,
      equipment: finalAnswers.equipment,
      water_goal_ml: parseInt(finalAnswers.water_goal_ml) || 2500,
      protein_intake: /^y/i.test(finalAnswers.protein_intake ?? ""),
    };
    await supabase.from("fitness_intake").insert(intakePayload);

    setMessages((m) => [...m, { role: "assistant", content: "Excellent. I am now preparing your personalised weekly plan. One moment, please." }]);

    const { data, error } = await supabase.functions.invoke("generate-plan", { body: { intake: intakePayload } });
    setGenerating(false);
    if (error || !data?.plan) {
      toast.error(error?.message ?? "Failed to generate plan");
      setMessages((m) => [...m, { role: "assistant", content: "I apologise — I was unable to generate your plan at this time. Please try again shortly." }]);
      return;
    }
    await supabase.from("weekly_plans").insert({ user_id: user.id, plan: data.plan });
    setMessages((m) => [...m, { role: "assistant", content: "Your weekly plan is ready. You may review it from the Weekly Plan section in the menu." }]);
    toast.success("Weekly plan created");
  };

  const submitAnswer = async (raw: string) => {
    const text = raw.trim();
    if (!text || generatingRef.current) return;
    setInput("");
    setMessages((m) => [...m, { role: "user", content: text }]);

    if (user) {
      await supabase.from("chat_messages").insert([
        { user_id: user.id, role: "user", content: text },
      ]);
    }

    const currentStep = stepRef.current;
    if (currentStep < QUESTIONS.length) {
      const key = QUESTIONS[currentStep].key;
      const next = { ...answers, [key]: text };
      setAnswers(next);
      const nextStep = currentStep + 1;
      setStep(nextStep);

      if (nextStep < QUESTIONS.length) {
        const reply = QUESTIONS[nextStep].q;
        setMessages((m) => [...m, { role: "assistant", content: reply }]);
        if (user) await supabase.from("chat_messages").insert({ user_id: user.id, role: "assistant", content: reply });
      } else {
        const reply = "Thank you. I have everything I need to prepare your plan.";
        setMessages((m) => [...m, { role: "assistant", content: reply }]);
        if (user) await supabase.from("chat_messages").insert({ user_id: user.id, role: "assistant", content: reply });
        await generatePlan(next);
      }
    }
  };

  const send = () => {
    void submitAnswer(input);
  };

  const toggleVoice = () => {
    if (voiceEnabled) {
      stopSpeaking();
      stopListening();
    }
    setVoiceEnabled((v) => !v);
  };

  if (!user) return null;

  return (
    <div className="mx-auto flex h-[calc(100vh-10rem)] max-w-3xl flex-col gap-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">FitBot Voice Consultation</h1>
          <p className="text-sm text-muted-foreground">
            {speaking ? "FitBot is speaking…" : listening ? "Listening — please respond…" : "Voice-first onboarding · powered by AI"}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={toggleVoice} className="shrink-0">
          {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          <span className="ml-2 hidden sm:inline">{voiceEnabled ? "Voice on" : "Voice off"}</span>
        </Button>
      </div>

      <Card className="flex flex-1 flex-col bg-gradient-card">
        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.map((m, i) => (
            <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
              <div className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                m.role === "assistant" ? "bg-gradient-primary" : "bg-secondary"
              )}>
                {m.role === "assistant" ? <Bot className="h-4 w-4 text-primary-foreground" /> : <UserIcon className="h-4 w-4" />}
              </div>
              <div className={cn(
                "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                m.role === "assistant"
                  ? "bg-secondary text-secondary-foreground"
                  : "bg-primary text-primary-foreground"
              )}>
                {m.content}
              </div>
            </div>
          ))}
          {generating && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Sparkles className="h-4 w-4 animate-pulse text-primary" />
              FitBot is preparing your plan…
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 border-t border-border p-3">
          <Button
            type="button"
            size="icon"
            variant={listening ? "destructive" : "outline"}
            onClick={listening ? stopListening : () => startListening(false)}
            disabled={generating || step >= QUESTIONS.length}
            className={cn(listening && "animate-pulse")}
            aria-label={listening ? "Stop listening" : "Start voice input"}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder={listening ? "Listening…" : speaking ? "FitBot is speaking…" : "Speak or type your answer"}
            disabled={generating || step >= QUESTIONS.length}
          />
          <Button onClick={send} disabled={generating || !input.trim()} className="bg-gradient-primary text-primary-foreground" aria-label="Send">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </Card>

      {step >= QUESTIONS.length && !generating && (
        <Button asChild className="bg-gradient-primary text-primary-foreground">
          <Link to="/plan">View your weekly plan</Link>
        </Button>
      )}
    </div>
  );
}