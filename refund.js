/* refund1: 홈페이지 '결제 취소 요청'.
 * 1) 가입 이메일·비밀번호로 본인 확인 → 회원 서버가 환불 규정대로 계산한 금액을 보여 줌 (돈은 안 움직임)
 * 2) 동의하고 '취소 요청하기' → 규정에 맞으면 이니시스 결제를 바로 취소하고 사용기한을 줄임, 아니면 마스터에게 요청으로 남김.
 * 금액 계산·취소는 모두 회원 서버(app/inicis_refund.py)가 합니다.
 */
(() => {
  const cfg = window.MODUMODU_SITE || {};
  const api = String(cfg.memberApi || "").replace(/\/+$/, "");
  const form = document.getElementById("refundForm");
  if (!form) return;
  const status = document.getElementById("refundStatus");
  const quoteBox = document.getElementById("refundQuote");
  const won = (n) => Number(n || 0).toLocaleString("ko-KR");
  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  let quoted = null;

  function say(text, error) {
    if (!status) return;
    status.textContent = text || "";
    status.classList.toggle("error", Boolean(error));
  }

  async function post(path, body) {
    if (!api) throw new Error("지금은 온라인 신청이 준비되지 않았습니다. 이메일이나 전화로 신청해 주세요.");
    const res = await fetch(`${api}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    return data;
  }

  function account() {
    const data = new FormData(form);
    return { login_id: String(data.get("login_id") || "").trim(), password: String(data.get("password") || "") };
  }

  function renderQuote(data) {
    quoted = data;
    if (!quoteBox) return;
    if (!data.found) {
      quoteBox.innerHTML = `<p>${esc(data.message)}</p>`;
      quoteBox.hidden = false;
      form.querySelector("[data-refund-send]").hidden = true;
      return;
    }
    const kind = data.kind === "full" ? "전액 취소 (청약철회)" : data.kind === "partial" ? "중도 환불 (부분 취소)" : "환불 금액 없음";
    const next = data.auto
      ? "아래 '취소 요청하기'를 누르면 바로 결제가 취소되고, 이용 기한이 그만큼 줄어듭니다."
      : "이 결제는 자동으로 취소하지 않고 요청으로 남깁니다. 확인 뒤 3영업일 안에 연락드립니다.";
    quoteBox.innerHTML =
      `<p>결제일 <b>${esc(String(data.paid_at || "").slice(0, 10))}</b> · ${esc(data.method || "")} · 결제 금액 <b>${won(data.amount)}원</b>${data.test ? " (테스트 결제)" : ""}</p>` +
      `<p>${esc(kind)} — 돌려받을 금액 <b class="refund-amount">${won(data.refund)}원</b></p>` +
      `<p class="sub">${esc(data.reason || "")}</p>` +
      `<p>${esc(next)}</p>`;
    quoteBox.hidden = false;
    form.querySelector("[data-refund-send]").hidden = false;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const who = account();
    if (!who.login_id || !who.password) return say("가입 이메일과 비밀번호를 넣어 주세요.", true);
    say("환불 금액을 계산하는 중…");
    try {
      renderQuote(await post("/api/inicis/refund-quote", who));
      say("");
    } catch (error) {
      say(error.message, true);
    }
  });

  form.querySelector("[data-refund-send]")?.addEventListener("click", async () => {
    if (!quoted || !quoted.found) return say("먼저 '환불 금액 보기'를 눌러 주세요.", true);
    if (!form.querySelector("[name=agree]")?.checked) return say("환불 금액과 규정을 확인했다는 칸에 표시해 주세요.", true);
    const button = form.querySelector("[data-refund-send]");
    button.disabled = true;
    say("요청하는 중…");
    try {
      const data = await post("/api/inicis/refund", { ...account(), reason: String(new FormData(form).get("reason") || ""), agree: true });
      say(data.message || "요청을 받았습니다.", false);
      if (data.auto) button.hidden = true;
    } catch (error) {
      say(error.message, true);
    } finally {
      button.disabled = false;
    }
  });
})();
