(function () {
  var cfg = window.EPI_MEMBER || {};
  if (!cfg.supabaseUrl || !cfg.supabaseKey || !cfg.tossClientKey) return;

  var $ = function (s) { return document.querySelector(s); };
  var form = $("#order"), msg = $("#order-msg"), pay = $("#pay"), dialog = $("#member"), box = $("#member-body"), memberBtn = $("[data-member]");
  var page = location.origin + location.pathname, DRAFT = "epi-order";
  var db, user = null, price = 0, saved = {}, balance = 0, bought = {}, board = window.epiDays, localDays = board.local();
  var NAMES = { kakao: "카카오로 로그인", google: "구글로 로그인" };
  var STATUS = { paid: "결제 완료, 진단 준비 중", delivered: "진단 전달 완료", refunded: "환불 완료" };
  var ERR = {
    LOGIN_REQUIRED: "로그인이 풀렸어요. 다시 로그인해 주세요.",
    BAD_URL: "영상 링크는 https://로 시작해야 해요.",
    BAD_EMAIL: "이메일 주소를 확인해 주세요.",
    BAD_TEXT: "빈칸을 모두 채워 주세요.",
    TOO_MANY: "오늘은 더 신청할 수 없어요. 내일 다시 해 주세요.",
    NOT_FOR_SALE: "지금은 신청을 받지 않아요.",
    NOT_ENOUGH: "포인트가 조금 모자라요."
  };

  function load(src) {
    return new Promise(function (ok, no) {
      var s = document.createElement("script");
      s.src = src; s.onload = ok; s.onerror = function () { no(new Error("load " + src)); };
      document.head.appendChild(s);
    });
  }
  function el(tag, text, cls) {
    var n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function say(text, bad) { msg.textContent = text; msg.classList.toggle("bad", !!bad); }
  function store(v) { try { v ? sessionStorage.setItem(DRAFT, JSON.stringify(v)) : sessionStorage.removeItem(DRAFT); } catch (e) {} }
  function draft() { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch (e) { return null; } }
  function values() {
    return { video_url: form.video_url.value.trim(), audience: form.audience.value.trim(), question: form.question.value.trim(), email: form.email.value.trim() };
  }
  function won(n) { return n.toLocaleString("ko-KR") + "원"; }
  function payLabel() { pay.textContent = !user ? "로그인하고 결제하기" : price ? won(price) + " 결제하기" : "결제하기"; }

  function paint() {
    memberBtn.textContent = user ? "내 페이지" : "로그인";
    payLabel();
    if (user && !form.email.value && user.email) form.email.value = user.email;
    $("#balance").textContent = user ? "내 포인트 " + balance.toLocaleString("ko-KR") + "P" : "로그인하면 내 포인트가 보입니다.";
    document.querySelectorAll("[data-buy]").forEach(function (b) {
      b.textContent = bought[b.getAttribute("data-buy")] ? "내려받기" : b.getAttribute("data-price") + "P로 받기";
    });
    document.querySelectorAll("[data-save]").forEach(function (b) {
      var on = !!saved[b.getAttribute("data-save")];
      b.hidden = false;
      b.setAttribute("aria-pressed", String(on));
      b.textContent = on ? "저장했어요" : "내 페이지에 저장";
    });
  }

  function openLogin(why) {
    $("#member-title").textContent = "로그인";
    box.replaceChildren(el("p", why || "저장한 해결법, 포인트, 결제 내역을 볼 수 있어요."));
    (cfg.providers || []).forEach(function (p) {
      var b = el("button", NAMES[p] || p, "cta big " + (p === "kakao" ? "kakao" : "cta-line"));
      b.type = "button";
      b.onclick = async function () {
        b.disabled = true;
        var r = await db.auth.signInWithOAuth({ provider: p, options: { redirectTo: page } });
        if (r.error) { b.disabled = false; box.appendChild(el("p", "로그인 창을 열지 못했어요. 잠시 뒤 다시 해 주세요.", "form-note bad")); }
      };
      box.appendChild(b);
    });
    if (!dialog.open) dialog.showModal();
  }

  async function openMine() {
    $("#member-title").textContent = "내 페이지";
    box.replaceChildren(el("p", "불러오는 중이에요."));
    if (!dialog.open) dialog.showModal();
    var r = await db.from("orders").select("id,amount,status,receipt_url,result_url,created_at").in("status", Object.keys(STATUS)).order("created_at", { ascending: false });
    box.replaceChildren(el("p", "내 포인트 " + balance.toLocaleString("ko-KR") + "P"), el("h3", "저장한 해결법"));
    var ids = Object.keys(saved), list = el("ul");
    ids.forEach(function (id) {
      var n = document.getElementById("note-" + id);
      if (!n) return;
      var a = el("a", n.getAttribute("data-title")), li = el("li");
      a.href = "#note-" + id;
      a.onclick = function () { dialog.close(); n.hidden = false; n.open = true; };
      li.appendChild(a); list.appendChild(li);
    });
    box.appendChild(list.children.length ? list : el("p", "아직 없어요. 해결법을 열고 저장을 눌러 보세요."));
    box.appendChild(el("h3", "영상 진단"));
    if (r.error) box.appendChild(el("p", "내역을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.", "form-note bad"));
    else if (!r.data.length) box.appendChild(el("p", "신청한 진단이 없어요."));
    else {
      var ol = el("ul");
      r.data.forEach(function (o) {
        var li = el("li", STATUS[o.status]);
        li.appendChild(el("small", new Date(o.created_at).toLocaleDateString("ko-KR") + ", " + won(o.amount)));
        [["진단 보기", o.result_url], ["영수증", o.receipt_url]].forEach(function (x) {
          if (!/^https:\/\//.test(x[1] || "")) return;
          var a = el("a", x[0]); a.href = x[1]; a.target = "_blank"; a.rel = "noopener"; a.style.marginRight = "1rem";
          li.appendChild(a);
        });
        ol.appendChild(li);
      });
      box.appendChild(ol);
    }
    var logs = await db.from("failure_logs").select("wanted,got,tool,tries,changed").order("created_at", { ascending: false }).limit(20);
    box.appendChild(el("h3", "내 실패 기록"));
    if (logs.error) box.appendChild(el("p", "기록을 불러오지 못했어요.", "form-note bad"));
    else if (!logs.data.length) box.appendChild(el("p", "아직 없어요."));
    else {
      var ll = el("ul");
      logs.data.forEach(function (x) {
        var li = el("li", x.wanted);
        li.appendChild(el("small", x.got + " (" + x.tool + ", " + x.tries + "번)"));
        li.appendChild(el("small", x.changed));
        ll.appendChild(li);
      });
      box.appendChild(ll);
    }
    var out = el("button", "로그아웃", "chip"); out.type = "button";
    out.onclick = async function () { await db.auth.signOut(); dialog.close(); };
    box.appendChild(out);
  }

  async function loadPoints() {
    balance = 0; bought = {};
    if (!user) { board.toggle = null; board.set(localDays); return; }
    board.toggle = checkDay;
    var r = await db.from("points").select("delta,reason,ref"), done = [];
    (r.data || []).forEach(function (p) {
      balance += p.delta;
      if (p.reason === "buy") bought[p.ref] = 1;
      if (p.reason === "mission") done.push(p.ref);
    });
    board.set(done);
  }

  async function checkDay(d) {
    if (board.local().indexOf(d) >= 0) return;
    var r = await db.rpc("complete_day", { p_day: Number(d) });
    if (!r.error) { await loadPoints(); paint(); }
  }

  async function writeLog(e) {
    e.preventDefault();
    var f = e.target, out = $("#log-msg"), b = f.querySelector("[type=submit]");
    b.disabled = true;
    var r = await db.rpc("add_log", { p_wanted: f.wanted.value, p_got: f.got.value, p_tool: f.tool.value, p_tries: Number(f.tries.value), p_changed: f.changed.value, p_share: f.share.checked });
    b.disabled = false;
    out.classList.toggle("bad", !!r.error);
    if (r.error) { out.textContent = r.error.message === "TOO_MANY" ? "오늘은 10개까지 쓸 수 있어요. 내일 이어서 써 주세요." : "기록하지 못했어요. 빈칸을 확인하고 다시 해 주세요."; return; }
    f.reset();
    out.textContent = r.data ? "기록했어요. 100P가 쌓였어요." : "기록했어요. 오늘 포인트는 이미 받았어요.";
    await loadPoints(); paint();
  }

  async function buy(b) {
    var id = b.getAttribute("data-buy"), need = Number(b.getAttribute("data-price")), out = $("#buy-msg");
    out.classList.remove("bad");
    if (!user) return openLogin("포인트를 쌓고 자료를 받으려면 로그인이 필요해요.");
    if (!bought[id] && balance < need) { out.textContent = need - balance + "P가 더 필요해요. 챌린지 하루를 끝내면 50P가 쌓여요."; return; }
    b.disabled = true;
    try {
      if (!bought[id]) {
        var r = await db.rpc("buy_material", { p_id: id });
        if (r.error) throw r.error;
        await loadPoints(); paint();
      }
      var m = await db.from("materials").select("title,file_path").eq("id", id).single();
      if (m.error) throw m.error;
      var u = await db.storage.from("materials").createSignedUrl(m.data.file_path, 300, { download: m.data.title + ".pdf" });
      if (u.error) throw u.error;
      out.textContent = "자료를 받았어요. 언제든 다시 내려받을 수 있어요.";
      location.href = u.data.signedUrl;
    } catch (e) {
      out.classList.add("bad");
      out.textContent = bought[id] ? "파일을 열지 못했어요. 포인트는 다시 쓰지 않으니 한 번 더 눌러 주세요." : ERR[e.message] || "자료를 받지 못했어요. 잠시 뒤 다시 해 주세요.";
    } finally { b.disabled = false; }
  }

  async function loadSaved() {
    saved = {};
    if (!user) return;
    var r = await db.from("saved_notes").select("note_id");
    (r.data || []).forEach(function (x) { saved[x.note_id] = 1; });
  }

  async function toggleSave(id) {
    if (!user) return openLogin("로그인하면 해결법을 저장해 둘 수 있어요.");
    var on = !!saved[id];
    var r = on ? await db.from("saved_notes").delete().eq("note_id", id) : await db.from("saved_notes").insert({ note_id: id });
    if (r.error) return;
    if (on) delete saved[id]; else saved[id] = 1;
    paint();
  }

  async function submit(e) {
    e.preventDefault();
    var v = values();
    if (!user) { store(v); return openLogin("결제 내역과 진단 결과를 보관하려면 로그인이 필요해요. 적은 내용은 그대로 남아 있어요."); }
    pay.disabled = true;
    say("결제창을 여는 중이에요.");
    try {
      var r = await db.rpc("create_order", { p_product: "review", p_email: v.email, p_video_url: v.video_url, p_audience: v.audience, p_question: v.question, p_agree: form.agree.checked });
      if (r.error) { say(ERR[r.error.message] || "신청을 만들지 못했어요. 잠시 뒤 다시 해 주세요.", true); return; }
      var o = r.data[0];
      if (price && o.amount !== price) {
        price = o.amount; payLabel();
        say("할인 자리가 방금 끝나 가격이 " + won(o.amount) + "으로 바뀌었어요. 괜찮으면 다시 눌러 주세요.", true);
        return;
      }
      store(v);
      if (!window.TossPayments) await load("https://js.tosspayments.com/v2/standard");
      await window.TossPayments(cfg.tossClientKey).payment({ customerKey: user.id }).requestPayment({
        method: "CARD",
        amount: { currency: "KRW", value: o.amount },
        orderId: o.order_id,
        orderName: o.order_name,
        customerEmail: v.email,
        successUrl: page + "?pay=done",
        failUrl: page + "?pay=fail",
        card: { useEscrow: false, flowMode: "DEFAULT", useCardPoint: false, useAppCardOnly: false }
      });
    } catch (err) {
      say(err && err.code === "USER_CANCEL" ? "결제를 취소했어요. 적은 내용은 그대로 있어요." : "결제창을 열지 못했어요. 잠시 뒤 다시 해 주세요.", true);
    } finally { pay.disabled = false; }
  }

  async function confirm(q) {
    form.scrollIntoView({ block: "center" });
    if (!user) { say("결제를 마치려면 다시 로그인해 주세요. 아직 결제되지 않았어요.", true); return openLogin("로그인한 뒤 다시 신청해 주세요."); }
    pay.disabled = true;
    say("결제를 확인하고 있어요. 창을 닫지 마세요.");
    var body = { paymentKey: q.get("paymentKey"), orderId: q.get("orderId"), amount: q.get("amount") };
    for (var i = 0; i < 3; i++) {
      var r = await db.functions.invoke("confirm-payment", { body: body });
      if (!r.error) {
        history.replaceState(null, "", page);
        store(null); form.reset(); pay.disabled = false;
        say("결제가 끝났어요. 5영업일 안에 적어 주신 메일로 진단을 보내 드려요. 내 페이지에서도 볼 수 있어요.");
        return;
      }
      var status = r.error.context && r.error.context.status;
      if (status && status < 500) {
        history.replaceState(null, "", page);
        pay.disabled = false;
        return say("결제가 승인되지 않았어요. 카드를 확인하고 다시 해 주세요.", true);
      }
      await new Promise(function (ok) { setTimeout(ok, 1500); });
    }
    say("결제 결과를 확인하지 못했어요. 다시 결제하지 말고 이 페이지를 새로고침해 주세요. 계속 안 되면 contact@epispace.kr로 알려 주세요.", true);
  }

  async function start() {
    if (!window.supabase) await load("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js");
    db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { flowType: "pkce", detectSessionInUrl: false } });
    var q = new URLSearchParams(location.search), state = q.get("pay");
    // 토스 실패 주소에도 code가 붙으므로, 결제에서 돌아온 경우가 아닐 때만 로그인 코드로 씁니다.
    if (!state && q.get("code")) {
      var x = await db.auth.exchangeCodeForSession(q.get("code"));
      history.replaceState(null, "", page);
      if (x.error) openLogin("로그인을 마치지 못했어요. 다시 해 주세요.");
    } else if (!state && q.get("error")) {
      history.replaceState(null, "", page);
      openLogin("로그인을 마치지 못했어요. 다시 해 주세요.");
    }
    var s = await db.auth.getSession();
    user = s.data.session ? s.data.session.user : null;
    var p = await db.rpc("current_price", { p_product: "review" });
    price = p.data || 0;
    await Promise.all([loadSaved(), loadPoints()]);

    document.querySelectorAll("[data-member-only]").forEach(function (n) { n.hidden = false; });
    $("[data-mail-apply]").hidden = true;
    form.hidden = false; memberBtn.hidden = false;
    var d = draft();
    if (d) Object.keys(d).forEach(function (k) { if (form[k]) form[k].value = d[k]; });
    paint();

    form.addEventListener("submit", submit);
    memberBtn.addEventListener("click", function () { user ? openMine() : openLogin(); });
    $("[data-member-close]").addEventListener("click", function () { dialog.close(); });
    document.querySelectorAll("[data-save]").forEach(function (b) { b.addEventListener("click", function () { toggleSave(b.getAttribute("data-save")); }); });
    document.querySelectorAll("[data-buy]").forEach(function (b) { b.addEventListener("click", function () { buy(b); }); });
    $("[data-log]").addEventListener("click", function () {
      if (!user) return openLogin("실패 기록을 모아 두려면 로그인이 필요해요.");
      $("#log-msg").textContent = ""; $("#log").showModal();
    });
    $("[data-log-close]").addEventListener("click", function () { $("#log").close(); });
    $("#log-form").addEventListener("submit", writeLog);
    db.auth.onAuthStateChange(function (_, session) {
      var next = session ? session.user : null;
      if ((next && next.id) === (user && user.id)) return;
      user = next;
      setTimeout(function () { Promise.all([loadSaved(), loadPoints()]).then(paint); }, 0);
    });

    if (state === "done") await confirm(q);
    if (state === "fail") {
      history.replaceState(null, "", page);
      form.scrollIntoView({ block: "center" });
      say(/CANCEL/.test(q.get("code") || "") ? "결제를 취소했어요. 적은 내용은 그대로 있어요." : "결제가 되지 않았어요. 카드를 확인하고 다시 해 주세요.", true);
    }
  }
  start().catch(function (e) { console.error(e); });
})();
