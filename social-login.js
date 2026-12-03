/* social-signup1: 회원가입·결제하기에서 구글·카카오·네이버 계정으로 가입 이메일을 한 번에 넣습니다.
 * 회원 서버(/api/social/status)에 키가 들어간 곳만 버튼이 나옵니다. 하나도 없으면 아무것도 안 보입니다.
 * 버튼 → 새 창에서 로그인 → 회원 서버가 그 계정의 확인된 이메일·이름만 읽어 이 창에 넘겨 줍니다.
 * 가입·결제 자체는 예전 그대로입니다 (비밀번호는 프로그램 로그인에 쓰므로 직접 정합니다).
 */
(() => {
  const cfg = window.MODUMODU_SITE || {};
  const api = String(cfg.memberApi || "").replace(/\/+$/, "");
  const LABELS = { google: "구글", kakao: "카카오", naver: "네이버" };
  const BUTTONS = { google: "Google 계정으로", kakao: "카카오로", naver: "네이버로" };
  const state = { providers: [] };
  window.MODUMODU_SOCIAL = state;
  if (!api) return;

  let apiOrigin = "";
  try {
    apiOrigin = new URL(api).origin;
  } catch (_) {
    apiOrigin = "";
  }

  function formFor(kind) {
    return kind === "pay" ? document.getElementById("orderForm") : document.getElementById("join");
  }

  function setValue(input, value, onlyEmpty) {
    if (!input || !value) return;
    if (onlyEmpty && String(input.value || "").trim()) return;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function apply(data) {
    if (!data || data.type !== "modumodu-social") return;
    const kind = data.form === "pay" ? "pay" : "join";
    const box = document.querySelector(`.social-join[data-social-form="${kind}"]`);
    const note = box?.querySelector(".social-join-note");
    const label = LABELS[data.provider] || "";
    if (!data.ok) {
      if (note) {
        note.textContent = String(data.message || "로그인하지 못했습니다.");
        note.classList.add("is-error");
        note.hidden = false;
      }
      return;
    }
    const form = formFor(kind);
    const els = form?.elements;
    if (!els) return;
    const email = String(data.email || "").trim();
    setValue(els.email, email, false);
    if (kind === "pay") setValue(els.login_id, email, false);
    setValue(els.name, String(data.name || "").trim(), true);
    if (note) {
      note.textContent = `✓ ${label} 계정 이메일을 넣었습니다: ${email} · 이제 비밀번호를 정해 주세요 (프로그램 로그인에 씁니다).`;
      note.classList.remove("is-error");
      note.hidden = false;
    }
    const next = els.password;
    try {
      form.scrollIntoView({ behavior: "smooth", block: "start" });
      if (next) setTimeout(() => next.focus(), 400);
    } catch (_) {
      /* 화면 이동은 없어도 됩니다 */
    }
  }

  window.addEventListener("message", (event) => {
    if (!apiOrigin || event.origin !== apiOrigin) return;
    apply(event.data);
  });

  function startUrl(provider, kind) {
    const query = new URLSearchParams({ provider, origin: window.location.origin, form: kind });
    return `${api}/api/social/start?${query.toString()}`;
  }

  function render() {
    document.querySelectorAll(".social-join[data-social-form]").forEach((box) => {
      const kind = box.getAttribute("data-social-form") === "pay" ? "pay" : "join";
      const wrap = box.querySelector(".social-join-btns");
      if (!wrap) return;
      wrap.textContent = "";
      state.providers.forEach((provider) => {
        if (!LABELS[provider]) return;
        const button = document.createElement("button");
        button.type = "button";
        button.className = `social-btn social-btn-${provider}`;
        button.setAttribute("data-social", provider);
        button.textContent = BUTTONS[provider];
        button.addEventListener("click", () => {
          const url = startUrl(provider, kind);
          const win = window.open(url, "modumoduSocial", "width=480,height=700");
          if (!win) window.location.href = url; // 새 창이 막히면 이 창에서 로그인하고 돌아옵니다.
        });
        wrap.appendChild(button);
      });
      box.hidden = state.providers.length === 0;
    });
  }

  // 새 창이 막혀 이 창에서 로그인한 경우: 주소 #social=... 로 돌아옵니다.
  function fromHash() {
    const hash = String(window.location.hash || "");
    if (!hash.startsWith("#social=")) return;
    let data = null;
    try {
      data = JSON.parse(decodeURIComponent(hash.slice("#social=".length)));
    } catch (_) {
      data = null;
    }
    try {
      history.replaceState(null, "", window.location.pathname + window.location.search + (data && data.form === "pay" ? "#buy" : "#join"));
    } catch (_) {
      /* 주소 정리는 없어도 됩니다 */
    }
    if (data) apply({ ...data, type: "modumodu-social" });
  }

  fetch(`${api}/api/social/status`)
    .then((res) => (res.ok ? res.json() : {}))
    .then((data) => {
      state.providers = Array.isArray(data && data.providers) ? data.providers.filter((p) => LABELS[p]) : [];
      render();
      fromHash();
    })
    .catch(() => {
      fromHash();
    });
})();
