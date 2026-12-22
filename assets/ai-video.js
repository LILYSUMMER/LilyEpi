(function () {
  var $ = function (id) { return document.getElementById(id); };

  var viewer = $("shot-viewer");
  if (viewer && viewer.showModal) {
    var zoomLabel = document.documentElement.lang === "ko" ? "크게 보기: " : "Enlarge: ";
    document.querySelectorAll(".shots figure").forEach(function (figure) {
      var image = figure.querySelector("img");
      var caption = figure.querySelector("figcaption").textContent;
      var button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-label", zoomLabel + caption);
      image.replaceWith(button);
      button.appendChild(image);
      button.addEventListener("click", function () {
        $("shot-caption").textContent = caption;
        viewer.appendChild(image.cloneNode());
        viewer.showModal();
      });
    });
    viewer.addEventListener("close", function () {
      viewer.querySelector("img").remove();
    });
    viewer.addEventListener("click", function (event) {
      if (event.target === viewer) viewer.close();
    });
  }

  function calc() {
    if (!$("cuts")) return;
    var ko = document.documentElement.lang === "ko";
    var c = +$("cuts").value;
    var i = +$("imgs").value;
    var v = +$("vids").value;
    $("o-cuts").textContent = ko ? c + "컷" : c + (c === 1 ? " cut" : " cuts");
    $("o-imgs").textContent = ko ? i + "번" : String(i);
    $("o-vids").textContent = ko ? v + "번" : String(v);
    $("total").textContent = ko
      ? "이미지 " + c * i + "회, 영상 " + c * v + "회"
      : "Images " + c * i + ", videos " + c * v;
  }

  ["cuts", "imgs", "vids"].forEach(function (id) {
    var el = $(id);
    if (el) el.addEventListener("input", calc);
  });
  calc();

  var chips = document.querySelectorAll("[data-filter]");
  var notes = document.querySelectorAll(".note");
  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      chips.forEach(function (x) { x.setAttribute("aria-pressed", String(x === chip)); });
      var f = chip.getAttribute("data-filter");
      notes.forEach(function (n) { n.hidden = f !== "all" && n.getAttribute("data-cat") !== f; });
    });
  });

  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var label = b.getAttribute("data-label") || b.textContent;
      var done = function (t) {
        b.textContent = t;
        setTimeout(function () { b.textContent = label; }, 1800);
      };
      var fail = document.documentElement.lang === "ko" ? "길게 눌러 복사해 주세요" : "Press and hold to copy";
      var ok = document.documentElement.lang === "ko" ? "복사했어요" : "Copied";
      navigator.clipboard.writeText(b.getAttribute("data-copy")).then(function () { done(ok); }, function () { done(fail); });
    });
  });

  var apply = document.getElementById("apply");
  var applyNote = document.getElementById("apply-note");
  if (apply && applyNote && Date.now() >= Date.parse("2027-01-10T00:00:00-08:00")) {
    apply.href = apply.getAttribute("data-next");
    if (document.documentElement.lang === "ko") {
      apply.textContent = "다음 회차 알림 받기";
      applyNote.textContent = "이번 회차 신청은 끝났습니다. 연습표는 계속 보실 수 있습니다.";
    } else {
      apply.textContent = "Tell me about the next round";
      applyNote.textContent = "This round is closed. The practice board stays on this page.";
    }
  }

  var KEY = "epi-days";
  var stamps = document.querySelectorAll("[data-day]");
  var days = {};
  try { (JSON.parse(localStorage.getItem(KEY)) || []).forEach(function (d) { days[d] = 1; }); } catch (e) {}
  function setBoard(list) {
    days = {};
    list.forEach(function (d) { days[d] = 1; });
    var n = Object.keys(days).length;
    stamps.forEach(function (b) { b.setAttribute("aria-pressed", String(!!days[b.getAttribute("data-day")])); });
    var prog = $("prog-n");
    var bar = $("prog-bar");
    if (!prog || !bar) return;
    var ko = document.documentElement.lang === "ko";
    if (ko) prog.textContent = n === 7 ? "7일을 모두 끝냈어요" : "7일 중 " + n + "일 했어요";
    else prog.textContent = n === 7 ? "All 7 days done" : n + " of 7 days done";
    bar.style.width = n / 7 * 100 + "%";
  }
  setBoard(Object.keys(days));
  stamps.forEach(function (b) {
    b.addEventListener("click", function () {
      var d = b.getAttribute("data-day");
      var list = Object.keys(days);
      var i = list.indexOf(d);
      if (i < 0) list.push(d); else list.splice(i, 1);
      setBoard(list);
      try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) {}
    });
  });
})();
