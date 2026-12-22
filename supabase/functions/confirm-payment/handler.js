// 결제 승인. 주문에 저장된 금액과 다르면 승인하지 않습니다.
const TOSS = "https://api.tosspayments.com/v1/payments";
const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export async function confirmPayment(body, deps) {
  const { getUser, getOrder, markPaid, markFailed, notify, secretKey, fetch } = deps;
  const { paymentKey, orderId, amount } = body || {};
  if (typeof paymentKey !== "string" || !paymentKey || paymentKey.length > 200 || !UUID.test(orderId || "")) return [400, { error: "BAD_REQUEST" }];

  const user = await getUser();
  if (!user) return [401, { error: "LOGIN_REQUIRED" }];
  const order = await getOrder(orderId);
  if (!order || order.user_id !== user.id) return [404, { error: "ORDER_NOT_FOUND" }];
  if (order.status === "paid" || order.status === "delivered") return [200, { status: "paid" }];
  if (order.status !== "pending") return [409, { error: "ORDER_CLOSED" }];
  if (Number(amount) !== order.amount) return [400, { error: "AMOUNT_MISMATCH" }];

  const headers = { Authorization: "Basic " + btoa(secretKey + ":"), "Content-Type": "application/json" };
  let res = await fetch(TOSS + "/confirm", {
    method: "POST",
    headers: { ...headers, "Idempotency-Key": orderId + "-" + paymentKey.slice(-40) },
    body: JSON.stringify({ paymentKey, orderId, amount: order.amount }),
  });
  let pay = await res.json().catch(() => ({}));
  // 이미 승인된 결제면(새로고침, 중복 요청) 실제 상태를 다시 조회합니다.
  if (!res.ok && pay.code === "ALREADY_PROCESSED_PAYMENT") {
    res = await fetch(TOSS + "/orders/" + orderId, { headers });
    pay = await res.json().catch(() => ({}));
  }
  if (!res.ok) {
    // 5xx는 결과를 모르므로 주문을 닫지 않고 다시 시도하게 둡니다.
    if (res.status >= 500) return [502, { error: "TRY_AGAIN" }];
    if (pay.code !== "IDEMPOTENT_REQUEST_PROCESSING") await markFailed(orderId);
    return [402, { error: pay.code || "PAYMENT_FAILED", message: pay.message || "" }];
  }
  if (pay.status !== "DONE" || pay.orderId !== orderId || pay.totalAmount !== order.amount) return [409, { error: "NOT_DONE" }];

  const first = await markPaid(orderId, pay.paymentKey, pay.receipt?.url ?? null);
  if (first) await Promise.resolve(notify(order)).catch((e) => console.error("notify", e));
  return [200, { status: "paid" }];
}
