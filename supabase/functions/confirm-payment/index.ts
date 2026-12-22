import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { confirmPayment } from "./handler.js";

const ORIGINS = (Deno.env.get("SITE_ORIGINS") ?? "https://epispace.kr").split(",");
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const cors = {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Vary": "Origin",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const send = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return send(405, { error: "METHOD" });

  try {
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
    const [status, data] = await confirmPayment(await req.json().catch(() => null), {
      secretKey: Deno.env.get("TOSS_SECRET_KEY")!,
      fetch,
      getUser: async () => (token ? (await admin.auth.getUser(token)).data.user : null),
      getOrder: async (id: string) => {
        const { data, error } = await admin.from("orders").select("*").eq("id", id).maybeSingle();
        if (error) throw error;
        return data;
      },
      markPaid: async (id: string, key: string, receipt: string | null) => {
        const { data, error } = await admin.from("orders")
          .update({ status: "paid", payment_key: key, receipt_url: receipt, paid_at: new Date().toISOString() })
          .eq("id", id).eq("status", "pending").select("id");
        if (error) throw error;
        return data.length > 0;
      },
      markFailed: async (id: string) => {
        const { error } = await admin.from("orders").update({ status: "failed" }).eq("id", id).eq("status", "pending");
        if (error) throw error;
      },
      // RESEND_API_KEY를 넣으면 새 결제가 올 때 메일로 알립니다. 없으면 건너뜁니다.
      notify: async (order: Record<string, string | number>) => {
        const key = Deno.env.get("RESEND_API_KEY");
        if (!key) return;
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: Deno.env.get("NOTIFY_FROM") ?? "Epispace <onboarding@resend.dev>",
            to: [Deno.env.get("NOTIFY_TO") ?? "contact@epispace.kr"],
            subject: "영상 진단 결제가 들어왔어요",
            text: `금액: ${order.amount}원\n답변 받을 메일: ${order.email}\n영상: ${order.video_url}\n보여 줄 사람: ${order.audience}\n고치고 싶은 점: ${order.question}`,
          }),
        });
        if (!r.ok) throw new Error("resend " + r.status);
      },
    });
    return send(status as number, data);
  } catch (e) {
    console.error(e);
    return send(500, { error: "TRY_AGAIN" });
  }
});
