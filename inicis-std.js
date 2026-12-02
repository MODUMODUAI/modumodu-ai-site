/* inicis-std1: KG이니시스 직접 결제 (포트원 없이).
 * 회원 서버(/api/inicis/status)가 켜져 있으면 window.MODUMODU_INICIS.ready = true 가 되고,
 * script.js 의 결제하기·포인트 충전이 이니시스 결제창을 엽니다. 꺼져 있으면 예전처럼 동작합니다.
 * 금액·서명은 회원 서버가 정하고(prepare), 승인·사용기한·포인트 반영도 회원 서버가 합니다.
 */
(() => {
  const cfg = window.MODUMODU_SITE || {};
  const api = String(cfg.memberApi || "").replace(/\/+$/, "");
  const state = { ready: false, test: false, onResult: null, loading: null };
  window.MODUMODU_INICIS = state;
  if (!api || cfg.portoneImpCode) return;

  fetch(`${api}/api/inicis/status`)
    .then((res) => (res.ok ? res.json() : {}))
    .then((data) => {
      state.ready = Boolean(data && data.enabled);
      state.test = Boolean(data && data.test);
    })
    .catch(() => {});

  let apiOrigin = "";
  try {
    apiOrigin = new URL(api).origin;
  } catch (_) {
    apiOrigin = "";
  }
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (!data || data.type !== "modumodu-inicis" || event.origin !== apiOrigin) return;
    if (typeof state.onResult === "function") state.onResult(data);
  });

  const isMobile = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");

  function loadScript(src) {
    if (window.INIStdPay) return Promise.resolve();
    if (!state.loading) {
      state.loading = new Promise((resolve, reject) => {
        const tag = document.createElement("script");
        tag.src = src;
        tag.charset = "UTF-8";
        tag.onload = () => resolve();
        tag.onerror = () => {
          state.loading = null;
          reject(new Error("이니시스 결제 모듈을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."));
        };
        document.head.appendChild(tag);
      });
    }
    return state.loading;
  }

  function buildForm(id, fields, action) {
    document.getElementById(id)?.remove();
    const form = document.createElement("form");
    form.id = id;
    form.method = "POST";
    form.acceptCharset = "UTF-8";
    form.style.display = "none";
    if (action) form.action = action;
    Object.entries(fields || {}).forEach(([name, value]) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = String(value ?? "");
      form.appendChild(input);
    });
    document.body.appendChild(form);
    return form;
  }

  function closePageUrl(test) {
    const base = String(window.location.href || "").split("#")[0].split("?")[0].replace(/[^/]*$/, "");
    return `${base}inicis-close.html${test ? "?stg=1" : ""}`;
  }

  /**
   * 결제창 열기. request: { purpose: "program"|"points", login_id, password, plan, pack, amount, pay_method, name, email, phone, goodname }
   * onResult({ ok, message, serial, expires_at, added, remaining, oid, test }) — PC 결제 결과. 모바일은 결과 화면으로 넘어갑니다.
   */
  state.pay = async (request, onResult) => {
    state.onResult = onResult;
    const res = await fetch(`${api}/api/inicis/prepare`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...request, device: isMobile() ? "mobile" : "pc" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "결제를 준비하지 못했습니다.");
    if (data.page) {
      // inicis-page1: 이니시스는 결과 받는 주소와 결제를 부른 페이지가 같은 도메인이어야 해서, 회원 서버의 결제 페이지로 갑니다.
      window.location.href = data.page;
      return data;
    }
    if (data.mode === "mobile") {
      buildForm("modumoduInicisMobile", data.fields, data.action).submit();
      return data;
    }
    await loadScript(data.js);
    // inicis-close1: closeUrl 은 이 홈페이지와 같은 도메인이어야 해서 홈페이지의 inicis-close.html 로 바꿉니다 (서명에 안 들어가는 값).
    const fields = { ...data.fields, closeUrl: closePageUrl(data.test) };
    buildForm("modumoduInicisForm", fields);
    window.INIStdPay.pay("modumoduInicisForm");
    return data;
  };
})();
