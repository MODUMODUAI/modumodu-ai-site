(() => {
  const cfg = window.MODUMODU_SITE || {};
  const toastEl = document.getElementById("toast");
  const planSelect = document.getElementById("planSelect");
  const form = document.getElementById("orderForm");
  const payStatus = document.getElementById("payStatus");
  let selectedPay = "card";
  let portoneReady = false;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add("show");
    window.clearTimeout(showToast._timer);
    showToast._timer = window.setTimeout(() => toastEl.classList.remove("show"), 2800);
  }

  function setPayStatus(message) {
    if (payStatus) payStatus.textContent = message || "";
  }

  function applyContact() {
    const mail = document.getElementById("contactEmail");
    const kakao = document.getElementById("contactKakao");
    const bank = document.getElementById("contactBank");
    if (mail && cfg.contactEmail) {
      mail.textContent = cfg.contactEmail;
      mail.href = `mailto:${cfg.contactEmail}`;
    }
    if (kakao && cfg.contactKakao) kakao.textContent = cfg.contactKakao;
    if (bank && cfg.contactBank) bank.textContent = cfg.contactBank;
  }

  function syncPayButtons() {
    document.querySelectorAll("[data-pay]").forEach((node) => {
      const on = node.getAttribute("data-pay") === selectedPay;
      node.classList.toggle("is-active", on);
      node.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function selectPlan(plan) {
    if (!planSelect || !cfg.plans?.[plan]) return;
    planSelect.value = plan;
    document.getElementById("buy")?.scrollIntoView({ behavior: "smooth", block: "start" });
    showToast(`${cfg.plans[plan].label}을 골랐습니다.`);
    updatePayHint();
  }

  function won(amount) {
    return `${Number(amount || 0).toLocaleString("ko-KR")}원`;
  }

  function mallChoice() {
    const packs = Math.max(0, Number(document.getElementById("mallPacks")?.value || 0));
    const rule = cfg.mallAccounts || {};
    const monthly = packs * Number(rule.packMonthly || 0);
    const count = Number(rule.freeCount || 20) + packs * Number(rule.packSize || 10);
    return { packs, monthly, count, label: `쇼핑몰 아이디 ${count}개` };
  }

  function supplierChoice() {
    const packs = Math.max(0, Number(document.getElementById("supplierPacks")?.value || 0));
    const ownerclan = Boolean(document.getElementById("ownerclan")?.checked);
    const rule = cfg.supplier || {};
    const monthly = packs * Number(rule.packMonthly || 0) + (ownerclan ? Number(rule.ownerclanMonthly || 0) : 0);
    const count = Number(rule.freeCount || 10) + packs * Number(rule.packSize || 10);
    const bits = [`공급사 ${count}개`];
    if (ownerclan) bits.push("오너클랜 전체");
    return { packs, ownerclan, monthly, count, label: bits.join(" · ") };
  }

  function paymentQuote() {
    const plan = planSelect?.value || "m3";
    const info = cfg.plans?.[plan] || { label: plan, price: "", amount: 0, months: 0 };
    if (info.ownerclanOnly) {
      return {
        plan,
        info,
        extra: { label: "오너클랜 전체", monthly: Number(info.amount || 0), packs: 0, ownerclan: true, count: 0 },
        months: 1,
        supplierAmount: 0,
        amount: Number(info.amount || 0),
      };
    }
    const extra = supplierChoice();
    const mall = mallChoice();
    const months = Number(info.months || 0);
    const supplierAmount = extra.monthly * months;
    const mallAmount = mall.monthly * months;
    return {
      plan,
      info,
      extra,
      mall,
      months,
      supplierAmount,
      mallAmount,
      amount: Number(info.amount || 0) + supplierAmount + mallAmount,
    };
  }

  function syncAddonFields() {
    const only = Boolean(cfg.plans?.[planSelect?.value || ""]?.ownerclanOnly);
    const packs = document.getElementById("supplierPacks");
    const malls = document.getElementById("mallPacks");
    const box = document.getElementById("ownerclan");
    if (packs) packs.disabled = only;
    if (malls) {
      malls.disabled = only;
      if (only) malls.value = "0";
    }
    if (box) {
      box.disabled = only;
      if (only) box.checked = false;
    }
  }

  function updatePayHint() {
    syncAddonFields();
    const quote = paymentQuote();
    const button = document.getElementById("paySubmit");
    if (!quote.amount) {
      if (button) button.textContent = "무료 신청";
      setPayStatus("무료 체험은 결제 없이 신청됩니다. 쇼핑몰 아이디와 공급사 추가 요금은 유료 기간에 월 단위로 붙습니다.");
      return;
    }
    const parts = [`${quote.info.label} ${quote.info.price || won(quote.info.amount)}`];
    if (quote.mallAmount) parts.push(`${quote.mall.label} ${won(quote.mallAmount)}`);
    if (quote.supplierAmount) parts.push(`${quote.extra.label} ${won(quote.supplierAmount)}`);
    if (button) button.textContent = `${won(quote.amount)} 결제하기`;
    const total = `${parts.join(" + ")} · 합계 ${won(quote.amount)}`;
    if (!cfg.portoneImpCode) {
      setPayStatus(`${total}. 가맹 연결 전에는 신청 메일이 열립니다.`);
      return;
    }
    setPayStatus(`${total} · ${cfg.payMethods?.[selectedPay]?.label || "페이"}로 결제`);
  }

  // 결제사: config.js 의 pg.use 로 이니시스(기본)·KPN(예비)을 고릅니다.
  function pgCode() {
    const pg = cfg.pg || {};
    if (pg.use === "kpn") return pg.kpnMid ? `kpn.${pg.kpnMid}` : "kpn";
    return pg.inicisMid ? `html5_inicis.${pg.inicisMid}` : "html5_inicis";
  }

  function ensurePortone() {
    if (!cfg.portoneImpCode) return false;
    if (typeof window.IMP === "undefined") {
      showToast("결제 모듈을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
      return false;
    }
    if (!portoneReady) {
      window.IMP.init(cfg.portoneImpCode);
      portoneReady = true;
    }
    return true;
  }

  function openInquiryMail({ planInfo, name, email, phone, message, payLabel }) {
    const to = cfg.contactEmail || "modumoduai@gmail.com";
    const subject = `[모두모두AI] ${planInfo.label} 문의 - ${name}`;
    const body = [
      "모두모두AI 이용 문의입니다.",
      "",
      `요금: ${planInfo.label} (${planInfo.price})`,
      `쇼핑몰 아이디: ${planInfo.mallLabel || "-"}`,
      `공급사: ${planInfo.supplierLabel || "-"}`,
      `합계: ${planInfo.totalLabel || planInfo.price}`,
      `결제수단: ${payLabel || "-"}`,
      `이름: ${name}`,
      `이메일: ${email}`,
      `연락처: ${phone || "-"}`,
      "",
      "남길 말:",
      message || "-",
    ].join("\n");
    window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  function showIssuedKey(boxId, fieldId, serial) {
    const box = document.getElementById(boxId);
    const field = document.getElementById(fieldId);
    if (!serial || !box || !field) return;
    field.value = serial;
    box.hidden = false;
  }

  function extendPaidKey({ loginId, password, plan, email, impUid }) {
    const api = String(cfg.memberApi || "").replace(/\/+$/, "");
    if (!api) return Promise.reject(new Error("회원가입 주소가 아직 없습니다."));
    return fetch(`${api}/api/account/extend`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login_id: loginId, password, plan, email, imp_uid: impUid }),
    }).then(async (response) => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.detail || "사용기한을 늘리지 못했습니다.");
      return result;
    });
  }

  function requestPay({ plan, planInfo, name, email, phone, payKey, loginId, password }) {
    const method = cfg.payMethods?.[payKey];
    if (!method) {
      showToast("결제 수단을 다시 골라 주세요.");
      return;
    }
    // inicis-std1: 회원 서버에 이니시스 직접 결제가 켜져 있으면 이니시스 결제창 (포트원 코드가 없을 때만)
    if (!cfg.portoneImpCode && window.MODUMODU_INICIS?.ready) {
      payWithInicis({ plan, planInfo, name, email, phone, payKey, loginId, password, method });
      return;
    }
    if (!ensurePortone()) {
      openInquiryMail({
        planInfo,
        name,
        email,
        phone,
        message: form?.elements?.message?.value || "",
        payLabel: method.label,
      });
      showToast("가맹 연결 전이어서 문의 메일을 엽니다.");
      return;
    }

    const merchantUid = `modumodu_${plan}_${Date.now()}`;
    const payButton = document.getElementById("paySubmit");
    if (payButton) payButton.disabled = true;
    setPayStatus(`${method.label} 결제창을 여는 중…`);

    window.IMP.request_pay(
      {
        pg: pgCode(),
        pay_method: method.method || "card",
        merchant_uid: merchantUid,
        name: `모두모두AI ${planInfo.label}${planInfo.mallLabel ? ` + ${planInfo.mallLabel}` : ""}${planInfo.supplierLabel ? ` + ${planInfo.supplierLabel}` : ""}`,
        amount: planInfo.amount,
        buyer_email: email,
        buyer_name: name,
        buyer_tel: phone || "01000000000",
        m_redirect_url: `${window.location.origin}${window.location.pathname}#buy`,
      },
      (response) => {
        if (payButton) payButton.disabled = false;
        if (response?.success || response?.imp_success) {
          setPayStatus("결제가 완료되었습니다. 사용기한을 늘리는 중입니다.");
          showToast("결제가 완료되었습니다.");
          extendPaidKey({ loginId, password, plan, email, impUid: response.imp_uid })
            .then((result) => {
              const serial = String(result.serial || "").trim();
              showIssuedKey("paySerialBox", "paySerial", serial);
              const mailed = result.emailed
                ? "새 시리얼키를 이메일로도 보냈습니다."
                : "이메일은 보내지 못했습니다. 화면에 나온 키를 복사해 두세요.";
              setPayStatus(`사용기한 ${result.expires_at || ""}. ${mailed}${result.referral_months ? " 추천 혜택으로 나와 추천인 모두 한 달이 더해졌습니다." : ""}`);
            })
            .catch((error) => {
              const detail = error?.message || "사용기한을 늘리지 못했습니다.";
              setPayStatus(detail);
              openInquiryMail({
                planInfo,
                name,
                email,
                phone,
                message: [
                  form?.elements?.message?.value || "",
                  "",
                  "[결제완료, 사용기한 연장 실패]",
                  detail,
                  `imp_uid: ${response.imp_uid || "-"}`,
                  `merchant_uid: ${response.merchant_uid || merchantUid}`,
                ].join("\n"),
                payLabel: method.label,
              });
            });
          return;
        }
        const reason = response?.error_msg || response?.error_msg || "결제가 취소되었거나 실패했습니다.";
        setPayStatus(reason);
        showToast(reason);
      }
    );
  }

  // inicis-std1: 이니시스 직접 결제 (website/inicis-std.js). 결과는 회원 서버가 승인한 뒤에만 옵니다.
  function payWithInicis({ plan, planInfo, name, email, phone, payKey, loginId, password, method }) {
    const payButton = document.getElementById("paySubmit");
    if (payButton) payButton.disabled = true;
    setPayStatus(`${method.label} 결제창을 여는 중…`);
    window.MODUMODU_INICIS.pay(
      {
        purpose: "program",
        login_id: loginId,
        password,
        plan,
        amount: planInfo.amount,
        pay_method: payKey,
        name,
        email,
        phone,
        goodname: `모두모두AI ${planInfo.label}`,
        signup: true, // pay-signup1: 가입 안 한 이메일이면 결제와 함께 회원가입
        referrer: new URLSearchParams(window.location.search).get("ref") || "",
      },
      (result) => {
        if (payButton) payButton.disabled = false;
        if (!result.ok) {
          setPayStatus(result.message || "결제가 취소되었거나 실패했습니다.");
          showToast(result.message || "결제가 취소되었거나 실패했습니다.");
          return;
        }
        showIssuedKey("paySerialBox", "paySerial", String(result.serial || "").trim());
        const mailed = result.serial ? (result.emailed ? " 새 시리얼키를 이메일로도 보냈습니다." : " 화면에 나온 키를 복사해 두세요.") : "";
        setPayStatus(`${result.message || "결제가 완료되었습니다."}${mailed}${result.referral_months ? " 추천 혜택으로 나와 추천인 모두 한 달이 더해졌습니다." : ""}`);
        showToast("결제가 완료되었습니다.");
      }
    )
      .then((prepared) => {
        if (payButton) payButton.disabled = false;
        if (prepared?.signed_up) setPayStatus("회원가입이 됐습니다. 결제창에서 결제를 마쳐 주세요. (가입 이메일과 방금 정한 비밀번호로 로그인합니다)");
      })
      .catch((error) => {
        if (payButton) payButton.disabled = false;
        setPayStatus(error?.message || "결제를 준비하지 못했습니다.");
        showToast(error?.message || "결제를 준비하지 못했습니다.");
      });
  }

  document.querySelectorAll("[data-plan]").forEach((node) => {
    node.addEventListener("click", (event) => {
      const plan = node.getAttribute("data-plan");
      if (!plan || !cfg.plans?.[plan]) return;
      if (node.tagName === "A") event.preventDefault();
      selectPlan(plan);
    });
  });

  document.querySelectorAll("[data-pay]").forEach((node) => {
    node.addEventListener("click", () => {
      selectedPay = node.getAttribute("data-pay") || "card";
      syncPayButtons();
      updatePayHint();
    });
  });

  planSelect?.addEventListener("change", updatePayHint);
  document.getElementById("supplierPacks")?.addEventListener("change", updatePayHint);
  document.getElementById("mallPacks")?.addEventListener("change", updatePayHint);
  document.getElementById("ownerclan")?.addEventListener("change", updatePayHint);

  document.getElementById("refundAgree")?.addEventListener("change", (event) => {
    if (event.target.checked) {
      event.target.closest("label")?.classList.remove("need-agree");
      setPayStatus("");
    }
  });

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const quote = paymentQuote();
    const planInfo = {
      ...quote.info,
      amount: quote.amount,
      mallLabel: quote.mall?.label || "",
      supplierLabel: quote.extra.label,
      totalLabel: won(quote.amount),
    };
    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    // pay-signup1: 이니시스 결제가 켜져 있으면 처음 오는 사람은 아래 '이메일'로 결제와 함께 가입됩니다.
    const loginId = String(data.get("login_id") || "").trim() || (window.MODUMODU_INICIS?.ready ? email : "");
    const password = String(data.get("password") || "");
    const message = String(data.get("message") || "").trim();
    const payLabel = cfg.payMethods?.[selectedPay]?.label || selectedPay;

    if (!quote.amount) {
      openInquiryMail({ planInfo, name, email, phone, message, payLabel: "무료 체험" });
      showToast("무료 체험 신청 메일을 열었습니다.");
      return;
    }
    // refund-agree1: 유료 결제는 해지·환불 규정 동의 체크가 있어야 결제창을 엽니다 (무료 체험은 결제가 없어 제외).
    const agree = document.getElementById("refundAgree");
    if (agree && !agree.checked) {
      setPayStatus("해지·환불 규정에 동의해야 결제할 수 있습니다. 결제하기 버튼 위 체크칸을 눌러 주세요.");
      showToast("해지·환불 규정 동의에 체크해 주세요.");
      agree.closest("label")?.classList.add("need-agree");
      agree.focus();
      return;
    }
    if (!loginId || !password) {
      setPayStatus("가입 아이디와 비밀번호를 넣어야 결제한 기간만큼 사용기한을 늘립니다.");
      showToast("가입 아이디와 비밀번호를 입력해 주세요.");
      return;
    }

    requestPay({ plan: quote.plan, planInfo, name, email, phone, payKey: selectedPay, loginId, password });
  });

  const track = document.getElementById("marketsTrack");
  if (track && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    track.innerHTML += track.innerHTML;
  }

  document.getElementById("jumpTop")?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  document.getElementById("jumpBottom")?.addEventListener("click", () => {
    const bottom = Math.max(
      document.documentElement.scrollHeight,
      document.body.scrollHeight,
    );
    window.scrollTo({ top: bottom, behavior: "smooth" });
  });

  function pageShareUrl(hash) {
    const fixed = String(cfg.siteUrl || "").trim();
    let base;
    if (fixed) {
      base = fixed.replace(/\/+$/, "") + "/";
    } else {
      try {
        const loc = new URL(window.location.href);
        base = loc.origin + loc.pathname.replace(/index\.html$/i, "");
      } catch (_) {
        base = window.location.href.split("#")[0];
      }
    }
    const fragment = hash === undefined
      ? (window.location.hash || "")
      : (hash ? (String(hash).startsWith("#") ? String(hash) : `#${hash}`) : "");
    return `${base}${fragment}`;
  }

  async function copyShareUrl(hash) {
    const url = pageShareUrl(hash);
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return url;
    }
    const area = document.createElement("textarea");
    area.value = url;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    if (!ok) throw new Error("복사 실패");
    return url;
  }

  function shareLabel(hash) {
    const key = String(hash === undefined ? window.location.hash : hash || "")
      .replace(/^#/, "");
    if (key === "faq") return { title: "모두모두AI FAQ", text: "자주 묻는 질문 · AI 없이도 프로그램 이용료만" };
    if (key === "plans") return { title: "모두모두AI 요금", text: "프로그램 이용료 · AI는 쓸 때만" };
    if (key === "compare") return { title: "모두모두AI 비교", text: "일반 등록 도구와 비교" };
    return { title: "모두모두AI", text: "오픈마켓 상품 등록 프로그램 · AI 없이도 프로그램 이용료만" };
  }

  async function sharePage(hash) {
    const url = pageShareUrl(hash);
    const { title, text } = shareLabel(hash);
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        showToast("공유 창을 열었습니다.");
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    await copyShareUrl(hash);
    showToast("링크를 복사했습니다. 카톡·문자에 붙여 넣으세요.");
  }

  function scrollToHashTarget() {
    const id = (window.location.hash || "").replace(/^#/, "");
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  document.getElementById("sharePageLink")?.addEventListener("click", () => {
    sharePage().catch(() => showToast("링크를 복사하지 못했습니다."));
  });
  document.getElementById("sharePageLinkHero")?.addEventListener("click", () => {
    sharePage("").catch(() => showToast("링크를 복사하지 못했습니다."));
  });
  document.getElementById("shareFaqLink")?.addEventListener("click", () => {
    sharePage("faq").catch(() => showToast("FAQ 링크를 복사하지 못했습니다."));
  });

  window.addEventListener("hashchange", scrollToHashTarget);
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", () => {
      window.__modumoduOpenAtTop = false;
    });
  });
  function stayAtTop() {
    if (!window.__modumoduOpenAtTop) return;
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo(0, 0);
    root.style.scrollBehavior = previous;
  }

  window.addEventListener("scroll", stayAtTop, { passive: true });
  window.addEventListener("pageshow", stayAtTop);
  window.addEventListener("wheel", () => { window.__modumoduOpenAtTop = false; }, { passive: true, once: true });
  window.addEventListener("touchstart", () => { window.__modumoduOpenAtTop = false; }, { passive: true, once: true });
  window.addEventListener("keydown", () => { window.__modumoduOpenAtTop = false; }, { once: true });
  window.addEventListener("load", () => {
    if (window.__modumoduOpenAtTop) {
      stayAtTop();
      if (window.__modumoduSavedHash) {
        history.replaceState(null, "", location.pathname + location.search + window.__modumoduSavedHash);
        stayAtTop();
      }
      window.setTimeout(stayAtTop, 60);
      window.setTimeout(stayAtTop, 400);
      window.setTimeout(() => { window.__modumoduOpenAtTop = false; }, 1200);
      return;
    }
    if (window.location.hash) setTimeout(scrollToHashTarget, 80);
  });

  const joinForm = document.getElementById("join");
  const joinStatus = document.getElementById("joinStatus");
  async function copyField(id) {
    const value = document.getElementById(id)?.value || "";
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      showToast("시리얼키를 복사했습니다.");
    } catch (error) {
      showToast("시리얼키를 직접 복사해 주세요.");
    }
  }
  document.getElementById("copyJoinSerial")?.addEventListener("click", () => copyField("joinSerial"));
  document.getElementById("copyJoinReferral")?.addEventListener("click", async () => {
    const value = document.getElementById("joinReferralLink")?.value || "";
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      showToast("추천 링크를 복사했습니다.");
    } catch (error) {
      document.getElementById("joinReferralLink")?.select();
    }
  });
  // referral1: 추천 링크(?ref=아이디)로 들어오면 가입 칸의 추천인을 채워 둡니다.
  try {
    const ref = new URLSearchParams(location.search).get("ref");
    const refInput = joinForm?.elements?.referrer;
    if (ref && refInput && !refInput.value) refInput.value = ref.slice(0, 80);
  } catch (error) {
    /* 주소를 못 읽으면 비워 둡니다 */
  }
  document.getElementById("copyPaySerial")?.addEventListener("click", () => copyField("paySerial"));

  function showDownload() {
    const box = document.getElementById("download");
    const link = document.getElementById("joinDownloadLink");
    const url = String(cfg.downloadUrl || "").trim();
    if (!box || !link || !url) return;
    link.href = url;
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  document.getElementById("downloadAgain")?.addEventListener("click", (event) => {
    event.preventDefault();
    showDownload();
  });

  document.getElementById("openAccountHelp")?.addEventListener("click", (event) => {
    event.preventDefault();
    const panel = document.getElementById("account-help");
    if (!panel) return;
    panel.hidden = false;
    panel.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  async function memberPost(path, body, statusId) {
    const status = document.getElementById(statusId);
    const api = String(cfg.memberApi || "").replace(/\/+$/, "");
    if (!api) return;
    if (status) status.textContent = "처리하는 중입니다.";
    try {
      const response = await fetch(`${api}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (status) status.textContent = data.detail || (response.ok ? "처리했습니다." : "처리하지 못했습니다.");
    } catch (error) {
      if (status) status.textContent = "회원 서버에 연결하지 못했습니다.";
    }
  }
  document.getElementById("resetSend")?.addEventListener("click", () => {
    memberPost("/api/account/reset-password", {
      login_id: document.getElementById("resetId").value.trim(),
      email: document.getElementById("resetEmail").value.trim(),
    }, "resetStatus");
  });
  document.getElementById("changeSend")?.addEventListener("click", () => {
    if (document.getElementById("changeNew").value !== document.getElementById("changeNew2").value) {
      document.getElementById("changeStatus").textContent = "새 비밀번호와 확인이 다릅니다.";
      return;
    }
    memberPost("/api/account/change-password", {
      login_id: document.getElementById("changeId").value.trim(),
      old_password: document.getElementById("changeOld").value,
      new_password: document.getElementById("changeNew").value,
    }, "changeStatus");
  });

  // ----- AI 포인트 충전 -----
  const pointsForm = document.getElementById("pointsForm");
  let pointsPay = "card";
  const pointsSelect = document.getElementById("pointsPack");
  Object.entries(cfg.aiPoints || {}).forEach(([key, item]) => {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = `${item.label} · ${Number(item.amount).toLocaleString("ko-KR")}원`;
    pointsSelect?.append(option);
  });
  document.querySelectorAll("[data-points-pay]").forEach((button) => {
    button.addEventListener("click", () => {
      pointsPay = button.getAttribute("data-points-pay") || "card";
      document.querySelectorAll("[data-points-pay]").forEach((node) => node.classList.toggle("active", node === button));
    });
  });
  pointsForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const status = document.getElementById("pointsStatus");
    const data = new FormData(pointsForm);
    const loginId = String(data.get("login_id") || "").trim();
    const password = String(data.get("password") || "");
    const pack = String(data.get("pack") || "");
    const item = (cfg.aiPoints || {})[pack];
    const method = (cfg.pointsPayMethods || {})[pointsPay];
    const api = String(cfg.memberApi || "").replace(/\/+$/, "");
    if (!item || !method || !api) return;
    // inicis-std1: 이니시스 직접 결제 (AI 포인트 MID, 카드·카카오페이만)
    if (!cfg.portoneImpCode && window.MODUMODU_INICIS?.ready) {
      if (status) status.textContent = `${method.label} 결제창을 여는 중…`;
      window.MODUMODU_INICIS.pay(
        { purpose: "points", login_id: loginId, password, pack, pay_method: pointsPay, name: loginId },
        (result) => {
          if (status) status.textContent = result.message || (result.ok ? "결제가 완료되었습니다." : "결제가 취소되었거나 실패했습니다.");
          if (result.ok) showToast(result.test ? "테스트 결제가 완료되었습니다." : "AI 포인트를 충전했습니다.");
        }
      ).catch((error) => {
        if (status) status.textContent = error?.message || "결제를 준비하지 못했습니다.";
      });
      return;
    }
    if (!ensurePortone()) {
      if (status) status.textContent = "결제 연결 준비 중입니다. 문의해 주시면 포인트를 넣어 드립니다.";
      return;
    }
    const merchantUid = `modumodu_points_${pack}_${Date.now()}`;
    if (status) status.textContent = `${method.label} 결제창을 여는 중…`;
    window.IMP.request_pay(
      {
        pg: pgCode(),
        pay_method: method.method || "card",
        merchant_uid: merchantUid,
        name: `모두모두AI AI포인트 ${item.label}`,
        amount: item.amount,
        buyer_name: loginId,
        m_redirect_url: `${window.location.origin}${window.location.pathname}#points`,
      },
      (response) => {
        if (!(response?.success || response?.imp_success)) {
          if (status) status.textContent = response?.error_msg || "결제가 취소되었거나 실패했습니다.";
          return;
        }
        if (status) status.textContent = "결제가 완료되었습니다. 포인트를 넣는 중입니다.";
        fetch(`${api}/api/account/add-points`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ login_id: loginId, password, pack, imp_uid: response.imp_uid }),
        })
          .then(async (res) => {
            const result = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(result.detail || "포인트를 넣지 못했습니다.");
            if (status) status.textContent = `${Number(result.added).toLocaleString("ko-KR")}포인트를 넣었습니다. 남은 포인트 ${Number(result.remaining).toLocaleString("ko-KR")}. 프로그램에는 몇 분 안에 자동으로 들어갑니다.`;
            showToast("AI 포인트를 충전했습니다.");
          })
          .catch((error) => {
            if (status) status.textContent = `${error.message} (결제번호 ${response.imp_uid} — 문의해 주시면 바로 처리합니다)`;
          });
      }
    );
  });

  // ----- AI 포인트 충전·차감 내역 -----
  const historyForm = document.getElementById("pointsHistoryForm");
  const pwon = (n) => Number(n || 0).toLocaleString("ko-KR");
  const day = (text) => String(text || "").slice(0, 10).replace(/-/g, ".");
  const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  // points-example1: 그날까지 쓰고 남은 포인트 = 지금 남은 포인트에서 그날 뒤의 충전은 빼고 차감·소멸은 되돌림
  const pointsLeftOn = (data, date) => {
    const after = (text) => String(text || "").slice(0, 10) > String(date || "").slice(0, 10);
    const sum = (rows, key) => (rows || []).filter((row) => after(row[key]) && row.status !== "취소").reduce((total, row) => total + Number(row.points || 0), 0);
    return Math.max(0, Number(data.remaining || 0) - sum(data.charges, "at") + sum(data.uses, "date") + sum(data.expired, "at"));
  };
  function renderPointsHistory(data, box = document.getElementById("pointsHistory")) {
    if (!box) return;
    const charges = (data.charges || []).map((row) =>
      `<tr><td>${day(row.at)}</td><td>${pwon(row.points)}P</td><td>${pwon(row.price)}원</td><td>${esc(row.method || "카드")}</td><td>${day(row.expires_at)}</td><td>${pwon(row.remaining)}P</td><td>${esc(row.status)}</td></tr>`
    ).join("") || '<tr><td colspan="7">충전 내역이 없습니다.</td></tr>';
    const uses = (data.uses || []).map((row) =>
      `<tr><td>${day(row.date)}</td><td>-${pwon(row.points)}P</td><td>글자 AI ${pwon(row.text)}회 · 이미지 AI ${pwon(row.image)}회</td><td>${pwon(pointsLeftOn(data, row.date))}P</td></tr>`
    ).concat((data.expired || []).map((row) =>
      `<tr><td>${day(row.at)}</td><td>-${pwon(row.points)}P</td><td>사용기간 1년 지나 소멸 (${day(row.charged_at)} 충전분)</td><td>${pwon(pointsLeftOn(data, row.at))}P</td></tr>`
    )).join("") || '<tr><td colspan="4">차감 내역이 없습니다.</td></tr>';
    box.innerHTML =
      `<p class="points-balance">남은 포인트 <b>${pwon(data.remaining)}P</b> <span>(받은 포인트 ${pwon(data.ai_points)} · 쓴 포인트 ${pwon(data.ai_used)})</span></p>` +
      `<h3>충전 내역</h3><div class="table-wrap"><table class="points-log"><thead><tr><th>충전일</th><th>포인트</th><th>결제 금액</th><th>결제 수단</th><th>사용기한</th><th>남은 포인트</th><th>상태</th></tr></thead><tbody>${charges}</tbody></table></div>` +
      `<h3>차감 내역</h3><div class="table-wrap"><table class="points-log"><thead><tr><th>날짜</th><th>차감</th><th>내용</th><th>차감 후 남은 포인트</th></tr></thead><tbody>${uses}</tbody></table></div>`;
    box.hidden = false;
  }
  // points-example1 (KG이니시스 심사 요청 2026-12-29): 내역이 어떻게 나오는지 예시. 실제 회원·거래가 아니며 서버에 저장하지 않음
  const examplePanel = document.getElementById("pointsExample");
  const exampleBox = document.getElementById("pointsExampleTable");
  if (exampleBox) {
    renderPointsHistory({
      remaining: 945, ai_points: 1000, ai_used: 55,
      charges: [{ at: "2026-12-21", points: 1000, price: 9900, method: "카드", expires_at: "2027-12-21", remaining: 945, status: "사용 중" }],
      uses: [
        { date: "2026-12-23", points: 40, text: 20, image: 2 },
        { date: "2026-12-22", points: 5, text: 5, image: 0 },
        { date: "2026-12-21", points: 10, text: 0, image: 1 },
      ],
    }, exampleBox);
  }
  historyForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const status = document.getElementById("pointsHistoryStatus");
    const data = new FormData(historyForm);
    const api = String(cfg.memberApi || "").replace(/\/+$/, "");
    if (!api) return;
    if (status) status.textContent = "내역을 불러오는 중…";
    fetch(`${api}/api/account/points-history`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login_id: String(data.get("login_id") || "").trim(), password: String(data.get("password") || "") }),
    })
      .then(async (res) => {
        const result = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(result.detail || "내역을 불러오지 못했습니다.");
        if (status) status.textContent = "";
        renderPointsHistory(result);
        if (examplePanel) examplePanel.hidden = Boolean((result.charges || []).length || (result.uses || []).length);
      })
      .catch((error) => {
        if (status) status.textContent = error.message;
      });
  });

  joinForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(joinForm);
    const loginId = String(data.get("email") || "").trim();
    const password = String(data.get("password") || "");
    if (password !== String(data.get("password2") || "")) {
      if (joinStatus) joinStatus.textContent = "비밀번호와 비밀번호 확인이 다릅니다.";
      showToast("비밀번호와 비밀번호 확인이 다릅니다.");
      return;
    }
    const email = String(data.get("email") || "").trim();
    const phone = String(data.get("phone") || "").trim();
    const name = String(data.get("name") || "").trim();
    const referrer = String(data.get("referrer") || "").trim(); // referral1
    if (!name) {
      if (joinStatus) joinStatus.textContent = "이름을 입력해 주세요.";
      showToast("이름을 입력해 주세요.");
      return;
    }
    const api = String(cfg.memberApi || "").replace(/\/+$/, "");
    if (!api) {
      showToast("회원가입 주소가 아직 없습니다.");
      return;
    }
    if (joinStatus) joinStatus.textContent = "가입하는 중입니다.";
    fetch(`${api}/api/account/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ login_id: "", password, phone, email, name, referrer }),
    })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          const detail = result.detail || "가입하지 못했습니다.";
          if (joinStatus) joinStatus.textContent = detail;
          showToast(detail);
          return;
        }
        const serial = String(result.serial || "").trim();
        joinForm.reset();
        const box = document.getElementById("joinSerialBox");
        const field = document.getElementById("joinSerial");
        if (serial && field && box) {
          field.value = serial;
          box.hidden = false;
          const mailed = result.emailed
            ? "이메일로도 보냈습니다."
            : "이메일은 보내지 못했습니다. 화면에 나온 키를 복사해 두세요.";
          if (joinStatus) joinStatus.textContent = `${loginId} 님, 가입되었습니다. 사용기한 ${result.expires_at || ""}. ${mailed} 테스트 주소에서는 아이디와 비밀번호만 입력합니다.`;
        } else if (joinStatus) {
          joinStatus.textContent = `${loginId} 님, 가입되었습니다. 테스트 주소에서 같은 아이디와 비밀번호로 들어가세요.`;
        }
        showDownload();
        if (joinStatus) joinStatus.textContent = `${loginId} 님, 가입되었습니다. 15일 무료 체험이 시작되었습니다 (사용기한 ${result.expires_at || ""}). 아래에서 프로그램을 내려받으세요.`;
        if (result.referrer && joinStatus) {
          joinStatus.textContent += " 추천인이 확인되었습니다. 처음 결제하면 나와 추천인 모두 사용기간 한 달이 더해집니다.";
        }
        const refBox = document.getElementById("joinReferralBox");
        const refField = document.getElementById("joinReferralLink");
        if (result.referral_link && refBox && refField) {
          refField.value = result.referral_link;
          refBox.hidden = false;
        }
        showToast("회원가입이 되었습니다. 프로그램을 내려받으세요.");
      })
      .catch(() => {
        if (joinStatus) joinStatus.textContent = "가입 서버에 연결하지 못했습니다.";
      });
  });

  applyContact();
  syncPayButtons();
  updatePayHint();
  if (window.location.hash && !window.__modumoduOpenAtTop) scrollToHashTarget();
})();

/* core-video1: 핵심 기능 영상은 화면에 보일 때만 재생합니다 (데이터·배터리 절약). */
(() => {
  const videos = [...document.querySelectorAll(".core-video")];
  if (!videos.length) return;
  const play = (video) => {
    if (video.preload !== "auto") video.preload = "auto";
    const result = video.play();
    if (result && typeof result.catch === "function") result.catch(() => {});
  };
  if (!("IntersectionObserver" in window)) {
    videos.forEach((video) => { video.controls = true; });
    return;
  }
  const watcher = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting && entry.intersectionRatio >= 0.35) play(entry.target);
      else entry.target.pause();
    });
  }, { threshold: [0, 0.35, 0.7] });
  videos.forEach((video) => watcher.observe(video));
})();

/* core-video2: 영상을 누르면 크게(전체 화면) 봅니다. */
(() => {
  document.querySelectorAll(".core-video").forEach((video) => {
    video.title = "누르면 크게 봅니다";
    video.addEventListener("click", () => {
      const open = video.requestFullscreen || video.webkitRequestFullscreen || video.webkitEnterFullscreen;
      if (open) {
        try { open.call(video); } catch (error) { /* 크게 보기를 못 하면 그대로 둡니다 */ }
      }
      const result = video.play();
      if (result && typeof result.catch === "function") result.catch(() => {});
    });
  });
})();
