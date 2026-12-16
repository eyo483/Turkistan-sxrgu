const JSONBIN_BIN_ID = "6b1b19b19ae09061bba645d0";
const JSONBIN_MASTER_KEY = "$2a$10$p1Dx7KeL0zU1p1l6/rSL3.phSMiou0HIeGZp5FMlpg92UMRPHthou";
const JSONBIN_URL = `https://api.jsonbin.io/v3/b/${JSONBIN_BIN_ID}`;

const AUTH_WEBHOOK_URL = "https://discord.com/api/webhooks/1582825308392919170/kU-N-IFhG-7NSYdfe3YE4Fv2iaq0yFxCqkN-E3jmca2P06o9T_MkVn-cixt2kUEH9Ip6";
const LOG_WEBHOOK_URL = "https://discord.com/api/webhooks/1582825818931994774/_I5x7ccQbREXEB9L7uSrxY7u1JC-Zf6hSI9rslJO_rkWpLc1NfbaFE0ssX4giH_zLmmI";

let binState = null;
let authMode = "login";
let pendingAuth = null;
let currentUser = null;
let clientIpCache = "Bilinmiyor";
let lastTop10Items = [];

function defaultBinData() {
  return {
    site: {
      name: "TÜRKİSTAN SYSTEMS",
      support_discord: "https://discord.gg/vM8wRuW8DS",
      announcement: "🎄 TÜRKİSTAN SYSTEMS Noel Sürümü Aktif!"
    },
    users: {},
    discord_ids: {},
    tiktok_cache: {}
  };
}

async function getClientIp() {
  try {
    const r = await fetch("https://api.ipify.org?format=json");
    const j = await r.json();
    if (j.ip) clientIpCache = j.ip;
  } catch (_) {}
  return clientIpCache;
}

async function hashText(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeBinPayload(raw) {
  const root = raw && typeof raw === "object" && raw.record ? raw.record : raw;
  const safe = root && typeof root === "object" ? root : {};
  return {
    ...defaultBinData(),
    ...safe,
    site: { ...defaultBinData().site, ...(safe.site || {}) },
    users: safe.users || {},
    discord_ids: safe.discord_ids || {},
    tiktok_cache: safe.tiktok_cache || {}
  };
}

async function fetchBinData() {
  const res = await fetch(`${JSONBIN_URL}/latest?meta=false`, {
    method: "GET",
    headers: { "X-Master-Key": JSONBIN_MASTER_KEY }
  });
  if (!res.ok) throw new Error("JSONBin okuma hatası: " + res.status);
  const data = await res.json();
  binState = normalizeBinPayload(data);
  applySiteSettings();
  return binState;
}

async function saveBinData() {
  if (!binState) binState = defaultBinData();
  const res = await fetch(JSONBIN_URL, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Master-Key": JSONBIN_MASTER_KEY
    },
    body: JSON.stringify(binState)
  });
  if (!res.ok) throw new Error("JSONBin kayıt hatası: " + res.status);
  return true;
}

async function sendWebhook(url, title, description, color = 15158332) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      embeds: [
        {
          title,
          description,
          color,
          timestamp: new Date().toISOString()
        }
      ]
    })
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Webhook hatası (${res.status}): ${errText || "İstek reddedildi"}`);
  }
  return true;
}

// KAYIT WEBHOOK: SADECE KİM, NE ZAMAN GİRDİ/ÇIKTI VE IP ADRESİ
async function logSessionEvent(eventType) {
  const actor = currentUser ? currentUser.username : "Misafir";
  const ip = await getClientIp();
  const nowStr = new Date().toLocaleString("tr-TR");
  try {
    await sendWebhook(
      LOG_WEBHOOK_URL,
      "🎄 Giriş / Çıkış Kaydı",
      `**Kullanıcı:** \`${actor}\`\n**İşlem:** ${eventType}\n**Zaman:** ${nowStr}\n**IP Adresi:** \`${ip}\``,
      3066993
    );
  } catch (_) {}
}

function applySiteSettings() {
  if (!binState) return;
  const annEl = document.getElementById("announcementBar");
  const supportTop = document.getElementById("supportLinkTop");
  if (annEl) annEl.textContent = binState.site.announcement || "🎄 TÜRKİSTAN SYSTEMS";
  if (supportTop) supportTop.href = "https://discord.gg/vM8wRuW8DS";
}

function checkBanStatus(username) {
  if (!binState || !username || !binState.users[username]) return false;
  const u = binState.users[username];
  if (u.banned) {
    document.getElementById("banReasonText").textContent =
      u.ban_reason ? `Sebep: ${u.ban_reason}` : "Sistem yönetimi tarafından banlandınız.";
    document.getElementById("banScreen").classList.remove("hidden");
    return true;
  }
  document.getElementById("banScreen").classList.add("hidden");
  return false;
}

function syncSessionUI() {
  const authSection = document.getElementById("authSection");
  const dashSection = document.getElementById("dashboardSection");
  const sessionBox = document.getElementById("sessionBox");
  const userBadge = document.getElementById("currentUserBadge");
  const roleBadge = document.getElementById("roleBadge");
  const adminNavGroup = document.getElementById("adminNavGroup");

  if (!currentUser) {
    authSection.classList.remove("hidden");
    dashSection.classList.add("hidden");
    sessionBox.classList.add("hidden");
    return;
  }

  if (checkBanStatus(currentUser.username)) return;

  authSection.classList.add("hidden");
  dashSection.classList.remove("hidden");
  sessionBox.classList.remove("hidden");
  userBadge.textContent = currentUser.username;

  roleBadge.className = "role-pill";
  if (currentUser.role === "admin") {
    roleBadge.textContent = "ADMİN + PREMİUM";
    roleBadge.classList.add("admin");
  } else if (currentUser.premium) {
    roleBadge.textContent = "PREMİUM";
    roleBadge.classList.add("premium");
  } else {
    roleBadge.textContent = "STANDART ÜYE";
  }

  const isPremium = Boolean(currentUser.premium || currentUser.role === "admin");
  const isAdmin = currentUser.role === "admin";

  document.getElementById("codeGenLock").classList.toggle("hidden", isPremium);
  document.getElementById("codeGenForm").classList.toggle("hidden", !isPremium);
  document.getElementById("learnBotLock").classList.toggle("hidden", isPremium);
  document.getElementById("learnBotBody").classList.toggle("hidden", !isPremium);
  document.getElementById("learnSiteLock").classList.toggle("hidden", isPremium);
  document.getElementById("learnSiteBody").classList.toggle("hidden", !isPremium);
  document.getElementById("premGeoLock").classList.toggle("hidden", isPremium);
  document.getElementById("premGeoBody").classList.toggle("hidden", !isPremium);
  document.getElementById("premNickLock").classList.toggle("hidden", isPremium);
  document.getElementById("premNickBody").classList.toggle("hidden", !isPremium);

  adminNavGroup.classList.toggle("hidden", !isAdmin);
  document.getElementById("adminIdLock").classList.toggle("hidden", isAdmin);
  document.getElementById("adminIdForm").classList.toggle("hidden", !isAdmin);
  document.getElementById("adminTiktokLock").classList.toggle("hidden", isAdmin);
  document.getElementById("adminTiktokForm").classList.toggle("hidden", !isAdmin);
  document.getElementById("adminUsersLock").classList.toggle("hidden", isAdmin);
  document.getElementById("adminUsersForm").classList.toggle("hidden", !isAdmin);
}

function selectMenu(targetMenu) {
  document.querySelectorAll(".nav-item").forEach((b) => {
    b.classList.toggle("active", b.dataset.menu === targetMenu);
  });
  document.querySelectorAll(".panel-view").forEach((view) => {
    view.classList.toggle("active", view.id === `menu-${targetMenu}`);
  });
  document.getElementById("topDropdownMenu")?.classList.add("hidden");
}

// SAĞ ÜST 3 ÇİZGİ MENÜ
document.getElementById("menuToggleBtn").addEventListener("click", () => {
  const drop = document.getElementById("topDropdownMenu");
  const items = Array.from(document.querySelectorAll(".nav-item")).filter(
    (btn) => !btn.closest("#adminNavGroup")?.classList.contains("hidden")
  );
  drop.innerHTML = items
    .map(
      (btn) =>
        `<button type="button" class="dropdown-item-btn" data-jump="${btn.dataset.menu}">${btn.textContent.trim()}</button>`
    )
    .join("");
  drop.querySelectorAll(".dropdown-item-btn").forEach((b) => {
    b.addEventListener("click", () => selectMenu(b.dataset.jump));
  });
  drop.classList.toggle("hidden");
});

document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => selectMenu(btn.dataset.menu));
});

// GİRİŞ / KAYIT
function setAuthMode(mode) {
  authMode = mode;
  document.getElementById("tabLogin").classList.toggle("active", mode === "login");
  document.getElementById("tabRegister").classList.toggle("active", mode === "register");
  document.getElementById("sendCodeBtn").textContent =
    mode === "login" ? "Giriş Doğrulama Kodu Gönder" : "Kayıt Doğrulama Kodu Gönder";
  document.getElementById("authMessage").textContent = "";
}

document.getElementById("tabLogin").addEventListener("click", () => setAuthMode("login"));
document.getElementById("tabRegister").addEventListener("click", () => setAuthMode("register"));

document.getElementById("authCredentialsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById("authMessage");
  const username = document.getElementById("authUsername").value.trim().toLowerCase();
  const password = document.getElementById("authPassword").value;
  msgEl.textContent = "Doğrulama kodu gönderiliyor...";

  try {
    const passHash = await hashText(password);
    let existing = null;

    try {
      await fetchBinData();
      existing = binState.users[username] || null;
    } catch (binErr) {
      msgEl.textContent = "JSONBin okunamadı (" + binErr.message + "), kod gönderiliyor...";
    }

    if (existing && existing.banned) {
      checkBanStatus(username);
      return;
    }

    if (authMode === "login" && existing && existing.password_hash !== passHash) {
      msgEl.textContent = "Kullanıcı adı veya şifre hatalı.";
      return;
    }

    if (authMode === "register" && existing) {
      msgEl.textContent = "Bu kullanıcı adı zaten kayıtlı.";
      return;
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    pendingAuth = { username, passHash, code, mode: authMode };

    await sendWebhook(
      AUTH_WEBHOOK_URL,
      `${username} nun doğrulama kodu`,
      `**İşlem:** ${authMode === "login" ? "Giriş" : "Kayıt"}\n**Kullanıcı:** \`${username}\`\n**Doğrulama Kodu:** \`${code}\``,
      15158332
    );

    document.getElementById("pendingUserLabel").textContent = `${username} nun doğrulama kodu`;
    document.getElementById("authCredentialsForm").classList.add("hidden");
    document.getElementById("authVerifyForm").classList.remove("hidden");
    msgEl.textContent = "Doğrulama kodu gönderildi!";
  } catch (err) {
    msgEl.textContent = "Kod gönderilemedi: " + err.message;
  }
});

document.getElementById("backToCredsBtn").addEventListener("click", () => {
  pendingAuth = null;
  document.getElementById("authVerifyForm").classList.add("hidden");
  document.getElementById("authCredentialsForm").classList.remove("hidden");
});

document.getElementById("authVerifyForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msgEl = document.getElementById("authMessage");
  const enteredCode = document.getElementById("verifyCodeInput").value.trim();

  if (!pendingAuth || enteredCode !== pendingAuth.code) {
    msgEl.textContent = "Doğrulama kodu yanlış!";
    return;
  }

  try {
    await fetchBinData();
    const authData = pendingAuth;
    if (authData.mode === "register") {
      binState.users[authData.username] = {
        password_hash: authData.passHash,
        role: "member",
        premium: false,
        banned: false,
        ban_reason: ""
      };
      await saveBinData();
    }

    const userObj = binState.users[authData.username];
    currentUser = {
      username: authData.username,
      role: userObj.role || "member",
      premium: Boolean(userObj.premium)
    };
    localStorage.setItem("turkistan_session_user", currentUser.username);
    pendingAuth = null;

    document.getElementById("authVerifyForm").classList.add("hidden");
    document.getElementById("authCredentialsForm").classList.remove("hidden");
    document.getElementById("verifyCodeInput").value = "";
    syncSessionUI();
    await logSessionEvent(`Girdi (${authData.mode})`);
  } catch (err) {
    msgEl.textContent = "Hata: " + err.message;
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await logSessionEvent("Çıktı");
  currentUser = null;
  localStorage.removeItem("turkistan_session_user");
  syncSessionUI();
});

// 1. IP & KONUM
async function runIpLookup(customIp = "") {
  const resBox = document.getElementById("ipResult");
  resBox.innerHTML = "Sorgulanıyor...";
  try {
    let targetIp = customIp.trim();
    if (!targetIp) {
      targetIp = await getClientIp();
    }
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(targetIp)}`);
    const d = await r.json();
    if (!d.success) {
      resBox.innerHTML = `IP bulunamadı: ${targetIp}`;
      return;
    }
    resBox.innerHTML = `
      <strong>IP:</strong> ${d.ip}<br>
      <strong>Konum:</strong> ${d.country || "-"} / ${d.region || "-"} / ${d.city || "-"}<br>
      <strong>Koordinat:</strong> ${d.latitude}, ${d.longitude} — <a href="https://www.google.com/maps/@${d.latitude},${d.longitude},11z" target="_blank" style="color:#ffd166;">Haritada Aç</a><br>
      <strong>Sağlayıcı / ASN:</strong> ${d.connection?.isp || "-"} / ${d.connection?.asn || "-"}
    `;
  } catch (err) {
    resBox.innerHTML = "Hata: " + err.message;
  }
}
document.getElementById("ipSearchBtn").addEventListener("click", () => runIpLookup(document.getElementById("ipInput").value));
document.getElementById("myIpBtn").addEventListener("click", () => {
  document.getElementById("ipInput").value = "";
  runIpLookup("");
});

// 2. TELEFON & BÖLGE
document.getElementById("phoneSearchBtn").addEventListener("click", () => {
  const raw = document.getElementById("phoneInput").value.trim().replace(/[^\d+]/g, "");
  const box = document.getElementById("phoneResult");
  if (!raw || raw.length < 7) {
    box.innerHTML = "Geçerli bir numara girin.";
    return;
  }
  const map = {
    "90": "Türkiye (Europe/Istanbul)",
    "62": "Endonezya (Asia/Jakarta)",
    "1": "ABD / Kanada (America/New_York)",
    "49": "Almanya (Europe/Berlin)",
    "44": "Birleşik Krallık (Europe/London)"
  };
  const digits = raw.replace(/^\+/, "");
  const code = Object.keys(map).sort((a, b) => b.length - a.length).find((p) => digits.startsWith(p));
  box.innerHTML = `<strong>Numara:</strong> +${digits}<br><strong>Ülke / Saat:</strong> ${code ? map[code] : "Bilinmiyor"}`;
});

// 3. VİDEO & #ETİKET TARAMA
document.getElementById("usernameSearchBtn").addEventListener("click", async () => {
  const raw = document.getElementById("usernameSearchInput").value.trim();
  const box = document.getElementById("usernameResult");
  if (!raw) return;
  const clean = raw.replace(/^#/, "").trim();
  const tag = `#${clean.replace(/\s+/g, "")}`;
  box.innerHTML = `"${raw}" taranıyor...`;
  const list = [];

  try {
    const r = await fetch(`https://www.reddit.com/search.json?q=${encodeURIComponent(clean + " video")}&limit=5`);
    if (r.ok) {
      const j = await r.json();
      (j?.data?.children || []).forEach((p) => {
        const d = p.data || {};
        list.push({
          platform: "Reddit",
          title: d.title || "-",
          tags: (d.title?.match(/#[A-Za-z0-9_]+/g) || []).join(", ") || tag,
          url: `https://www.reddit.com${d.permalink || ""}`
        });
      });
    }
  } catch (_) {}

  list.push(
    { platform: "YouTube", title: `${clean} ${tag} videoları`, tags: tag, url: `https://www.youtube.com/results?search_query=${encodeURIComponent(clean + " " + tag)}` },
    { platform: "TikTok", title: `${tag} etiket videoları`, tags: tag, url: `https://www.tiktok.com/tag/${encodeURIComponent(clean.replace(/\s+/g, ""))}` }
  );

  box.innerHTML = list
    .map((x, i) => `<div class="code-item-card"><strong>#${i + 1} (${x.platform}):</strong> ${x.title}<br><strong>Etiketler:</strong> <code>${x.tags}</code><br><a href="${x.url}" target="_blank" style="color:#ffd166;">Aç</a></div>`)
    .join("");
});

// 4. TEKİL ID SORGU
function snowflakeCreatedDate(idStr) {
  try {
    const idBig = BigInt(idStr);
    const ms = Number((idBig >> 22n) + 1420070400000n);
    return Number.isNaN(ms) ? null : new Date(ms);
  } catch (_) {
    return null;
  }
}

document.getElementById("discordIdSearchBtn").addEventListener("click", async () => {
  const idVal = document.getElementById("discordIdInput").value.trim();
  const box = document.getElementById("discordIdResult");
  if (!/^\d{17,20}$/.test(idVal)) {
    box.innerHTML = "17-20 haneli geçerli bir Discord ID girin.";
    return;
  }
  try { await fetchBinData(); } catch (_) {}
  const dt = snowflakeCreatedDate(idVal);
  const rec = binState?.discord_ids?.[idVal] || {};
  box.innerHTML = `
    <strong>Discord ID:</strong> ${idVal}<br>
    <strong>Profil Açılış Tarihi:</strong> ${dt ? dt.toLocaleString("tr-TR") : "-"}<br>
    <strong>Nitro Durumu:</strong> ${rec.nitro || "Kayıtlı veri yok"}<br>
    <strong>E-posta:</strong> ${rec.email || "Kayıtlı veri yok"}<br>
    <strong>Konum / Ülke / Şehir:</strong> ${rec.location || "Kayıtlı veri yok"}<br>
    <strong>Bağlı Hesaplar (Spotify/Steam/vb.):</strong> ${rec.connections || "Kayıtlı veri yok"}<br>
    <strong>Diğer Bilgiler / Not:</strong> ${rec.notes || "Kayıtlı veri yok"}
  `;
});

// 5. TEKİL TİKTOK SORGU
async function renderTiktokCard(raw) {
  const u = raw.trim().replace(/^@/, "").toLowerCase();
  try { await fetchBinData(); } catch (_) {}
  const c = binState?.tiktok_cache?.[u] || {};
  let nick = c.nickname || u;
  let bio = c.bio || "Biyografi/ülke verisi gizli veya tarayıcı kısıtlı olabilir.";
  let avatar = c.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(u)}&background=143b2f&color=ffd166&size=150`;

  try {
    const oRes = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(`https://www.tiktok.com/@${u}`)}`);
    if (oRes.ok) {
      const oData = await oRes.json();
      if (!c.nickname && oData.author_name) nick = oData.author_name;
      if (!c.bio && oData.title) bio = oData.title;
      if (!c.avatar && oData.thumbnail_url) avatar = oData.thumbnail_url;
    }
  } catch (_) {}

  return `
    <div class="tt-card">
      <div class="tt-top">
        <img src="${avatar}" alt="Avatar" class="tt-avatar" />
        <div>
          <h3>${nick}</h3>
          <div style="color:#b7d4c8;">@${u}</div>
          <div><strong>Ülke / Bölge:</strong> ${c.country || "Bilinmiyor"}</div>
          <div><strong>Dil:</strong> ${c.language || "-"}</div>
        </div>
      </div>
      <div><strong>Biyografi:</strong><br>${bio}</div>
      <div class="tt-stats">
        <div class="stat-tile"><strong>${c.followers || "-"}</strong><div>Followers</div></div>
        <div class="stat-tile"><strong>${c.following || "-"}</strong><div>Following</div></div>
      </div>
      <div><a href="https://www.tiktok.com/@${encodeURIComponent(u)}" target="_blank" class="btn btn-ghost btn-sm">Profili Aç</a></div>
    </div>
  `;
}

document.getElementById("tiktokSearchBtn").addEventListener("click", async () => {
  const val = document.getElementById("tiktokInput").value.trim();
  const box = document.getElementById("tiktokResult");
  if (!val) return;
  box.innerHTML = "TikTok verisi getiriliyor...";
  box.innerHTML = await renderTiktokCard(val);
});

// 6. TEKİL E-POSTA SORGU
document.getElementById("emailLookupBtn").addEventListener("click", async () => {
  const mail = document.getElementById("emailLookupInput").value.trim();
  const box = document.getElementById("emailLookupResult");
  if (!mail.includes("@")) {
    box.innerHTML = "Geçerli bir e-posta girin.";
    return;
  }
  const [userPart, domainPart] = mail.split("@");
  const hash = await hashText(mail.toLowerCase());
  box.innerHTML = `
    <strong>E-posta:</strong> ${mail}<br>
    <strong>Kullanıcı Kısmı:</strong> ${userPart}<br>
    <strong>Alan Adı / Sağlayıcı:</strong> ${domainPart}<br>
    <strong>Gravatar:</strong> <a href="https://www.gravatar.com/avatar/${hash}" target="_blank" style="color:#ffd166;">Avatar Bağlantısı</a>
  `;
});

// 7. KİŞİ ŞEHİR & HARİTA SORGU
document.getElementById("personCityBtn").addEventListener("click", async () => {
  const q = document.getElementById("personCityInput").value.trim();
  const box = document.getElementById("personCityResult");
  if (!q) return;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(q)) {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(q)}`);
    const d = await r.json();
    box.innerHTML = d.success
      ? `<strong>Konum:</strong> ${d.country} / ${d.region} / ${d.city} (${d.latitude}, ${d.longitude}) — <a href="https://www.google.com/maps/@${d.latitude},${d.longitude},11z" target="_blank" style="color:#ffd166;">Haritada Aç</a>`
      : "IP bulunamadı.";
    return;
  }
  box.innerHTML = `<strong>Konum Arama:</strong> ${q} — <a href="https://www.google.com/maps/search/${encodeURIComponent(q)}" target="_blank" style="color:#ffd166;">Google Haritalar'da Aç</a>`;
});

// 8. KİŞİ SOSYAL İZ SORGU
document.getElementById("personSocialBtn").addEventListener("click", async () => {
  const nick = document.getElementById("personSocialInput").value.trim().replace(/^@/, "");
  const box = document.getElementById("personSocialResult");
  if (!nick) return;
  const links = [
    ["GitHub", `https://github.com/${encodeURIComponent(nick)}`],
    ["Reddit", `https://www.reddit.com/user/${encodeURIComponent(nick)}/`],
    ["YouTube", `https://www.youtube.com/@${encodeURIComponent(nick)}`],
    ["TikTok", `https://www.tiktok.com/@${encodeURIComponent(nick)}`]
  ];
  box.innerHTML = links.map(([n, u]) => `• <strong>${n}:</strong> <a href="${u}" target="_blank" style="color:#ffd166;">${u}</a>`).join("<br>");
});

// 9. DİSCORD DAVET KONTROL
document.getElementById("inviteSearchBtn").addEventListener("click", async () => {
  const code = document.getElementById("inviteInput").value.trim().replace(/^.*discord\.gg\//i, "");
  const box = document.getElementById("inviteResult");
  if (!code) return;
  try {
    const r = await fetch(`https://discord.com/api/v9/invites/${encodeURIComponent(code)}?with_counts=true`);
    if (r.status === 200) {
      const d = await r.json();
      box.innerHTML = `<strong>Sunucu:</strong> ${d.guild?.name || "-"}<br><strong>Üye:</strong> ${d.approximate_member_count ?? "-"}<br><strong>Boost:</strong> ${d.guild?.premium_subscription_count ?? 0}`;
    } else {
      box.innerHTML = `Davet durumu: ${r.status}`;
    }
  } catch (e) {
    box.innerHTML = "Hata: " + e.message;
  }
});

// 10. WEBHOOK SPAM
document.getElementById("runWebhookSpamBtn").addEventListener("click", async () => {
  const url = document.getElementById("spamWebhookUrl").value.trim();
  const msg = document.getElementById("spamWebhookMsg").value.trim();
  const count = Math.min(25, Math.max(1, Number(document.getElementById("spamWebhookCount").value) || 1));
  const box = document.getElementById("webhookSpamResult");
  if (!url.startsWith("https://discord.com/api/webhooks/") || !msg) {
    box.innerHTML = "Geçerli Webhook URL ve mesaj girin.";
    return;
  }
  let sent = 0;
  for (let i = 1; i <= count; i++) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embeds: [
            {
              title: "🎄 TÜRKİSTAN SYSTEMS | WEBHOOK SPAM",
              description: `> ${msg}\n\n**Mesaj:** \`${i} / ${count}\``,
              color: 15158332,
              timestamp: new Date().toISOString()
            }
          ]
        })
      });
      if (r.ok) sent++;
    } catch (_) {}
  }
  box.innerHTML = `<strong>${sent} / ${count}</strong> mesaj gönderildi.`;
});

// PREMİUM: İSTEDİĞİNİZ KODLAR (DİL DÖNÜŞTÜRME + AYRI .TXT)
function convertSnippetToTargetLang(repo, targetLang, wantDesc) {
  const lang = (targetLang || repo.language || "text").toLowerCase();
  const title = repo.full_name;
  const desc = repo.description || wantDesc || "Genel amaçlı kod şablonu";

  if (lang.includes("py")) {
    return `# ${title} (${wantDesc || desc})\nimport requests\n\ndef calistir():\n    print("${desc.replace(/"/g, "'")}")\n    # Kaynak: ${repo.html_url}\n\nif __name__ == "__main__":\n    calistir()\n`;
  }
  if (lang.includes("js") || lang.includes("node")) {
    return `// ${title} (${wantDesc || desc})\nasync function calistir() {\n  console.log("${desc.replace(/"/g, "'")}");\n  // Kaynak: ${repo.html_url}\n}\ncalistir();\n`;
  }
  if (lang.includes("html")) {
    return `<!DOCTYPE html>\n<html lang="tr">\n<head><meta charset="UTF-8"><title>${wantDesc || title}</title></head>\n<body>\n  <h3>${wantDesc || title}</h3>\n  <p>${desc}</p>\n</body>\n</html>\n`;
  }
  return `/* ${title} - Dil: ${targetLang || "Genel"} */\n/* Amaç: ${desc} */\n// Kaynak: ${repo.html_url}\n`;
}

window.downloadConvertedCodeTxt = function (idx) {
  const item = lastTop10Items[idx];
  if (!item) return;
  const targetLang = document.getElementById("codeTargetLang").value.trim() || item.language || "kod";
  const wantDesc = document.getElementById("codeWantDesc").value.trim();
  const codeText = convertSnippetToTargetLang(item, targetLang, wantDesc);
  const fileName = `${idx + 1}_${(item.name || "kod").replace(/[^a-zA-Z0-9_-]/g, "_")}.txt`;

  const blob = new Blob([codeText], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

document.getElementById("fetchTop10TxtBtn").addEventListener("click", async () => {
  if (!currentUser?.premium && currentUser?.role !== "admin") return;
  const targetLang = document.getElementById("codeTargetLang").value.trim();
  const wantDesc = document.getElementById("codeWantDesc").value.trim();
  const box = document.getElementById("codeGenResult");

  if (!targetLang && !wantDesc) {
    box.innerHTML = "Lütfen dil veya ne kodu istediğini yaz.";
    return;
  }

  box.innerHTML = "GitHub'dan en iyi 10 kod getiriliyor...";
  const q = encodeURIComponent([wantDesc, targetLang ? `language:${targetLang}` : ""].filter(Boolean).join(" "));
  try {
    const r = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=10`);
    const j = await r.json();
    lastTop10Items = Array.isArray(j.items) ? j.items.slice(0, 10) : [];
    if (!lastTop10Items.length) {
      box.innerHTML = "Sonuç bulunamadı.";
      return;
    }

    box.innerHTML = lastTop10Items
      .map((repo, idx) => {
        const converted = convertSnippetToTargetLang(repo, targetLang, wantDesc);
        return `
          <div class="code-item-card">
            <div><strong>#${idx + 1} — ${repo.full_name}</strong> (⭐ ${repo.stargazers_count ?? 0})</div>
            <div><strong>Ne İşe Yarar:</strong> ${repo.description || wantDesc || "-"}</div>
            <pre class="code-preview-pre">${converted.replace(/</g, "&lt;")}</pre>
            <div style="margin-top:8px;">
              <button type="button" class="btn btn-primary btn-sm" onclick="downloadConvertedCodeTxt(${idx})">
                Bu Kodu .TXT İndir
              </button>
            </div>
          </div>`;
      })
      .join("");
  } catch (e) {
    box.innerHTML = "Hata: " + e.message;
  }
});

// PREMİUM KİŞİ SORGULARI
document.getElementById("pGeoBtn").addEventListener("click", async () => {
  if (!currentUser?.premium && currentUser?.role !== "admin") return;
  const q = document.getElementById("pGeoInput").value.trim();
  const box = document.getElementById("pGeoResult");
  if (!q) return;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(q)) {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(q)}`);
    const d = await r.json();
    box.innerHTML = d.success
      ? `<strong>IP:</strong> ${d.ip} | <strong>Konum:</strong> ${d.country} / ${d.region} / ${d.city} | <strong>ISP:</strong> ${d.connection?.isp || "-"}`
      : "IP bulunamadı.";
  } else {
    box.innerHTML = `<strong>Harita Aramasi:</strong> <a href="https://www.google.com/maps/search/${encodeURIComponent(q)}" target="_blank" style="color:#ffd166;">${q} Konumunu Aç</a>`;
  }
});

document.getElementById("pNickBtn").addEventListener("click", () => {
  if (!currentUser?.premium && currentUser?.role !== "admin") return;
  const base = document.getElementById("pNickInput").value.trim().replace(/^@/, "");
  const box = document.getElementById("pNickResult");
  if (!base) return;
  const vars = [base, `${base}_tr`, `${base}1`, `${base}_official`];
  box.innerHTML = vars
    .map((v) => `• <code>${v}</code> — <a href="https://github.com/${encodeURIComponent(v)}" target="_blank" style="color:#ffd166;">GitHub</a> | <a href="https://www.tiktok.com/@${encodeURIComponent(v)}" target="_blank" style="color:#ffd166;">TikTok</a>`)
    .join("<br>");
});

// ADMİN 1: ID KAYIT & BAĞLANTI EKLE
document.getElementById("saveDiscordIdBtn").addEventListener("click", async () => {
  if (!currentUser || currentUser.role !== "admin") return;
  const idVal = document.getElementById("adminTargetId").value.trim();
  const box = document.getElementById("adminIdResult");
  if (!idVal) return;

  try {
    await fetchBinData();
    binState.discord_ids[idVal] = {
      nitro: document.getElementById("adminTargetNitro").value.trim() || "-",
      email: document.getElementById("adminTargetEmail").value.trim() || "-",
      location: document.getElementById("adminTargetLocation").value.trim() || "-",
      connections: document.getElementById("adminTargetConnections").value.trim() || "-",
      notes: document.getElementById("adminTargetNotes").value.trim() || "-"
    };
    await saveBinData();
    box.innerHTML = `<code>${idVal}</code> kaydı güncellendi.`;
  } catch (e) {
    box.innerHTML = "Hata: " + e.message;
  }
});

// ADMİN 2: TİKTOK VERİ EKLE
document.getElementById("saveTiktokCacheBtn").addEventListener("click", async () => {
  if (!currentUser || currentUser.role !== "admin") return;
  const u = document.getElementById("admTtUser").value.trim().replace(/^@/, "").toLowerCase();
  const box = document.getElementById("adminTiktokResult");
  if (!u) return;

  try {
    await fetchBinData();
    binState.tiktok_cache[u] = {
      username: u,
      nickname: document.getElementById("admTtNick").value.trim() || u,
      country: document.getElementById("admTtCountry").value.trim() || "-",
      language: document.getElementById("admTtLang").value.trim() || "-",
      followers: document.getElementById("admTtFollowers").value.trim() || "-",
      following: document.getElementById("admTtFollowing").value.trim() || "-",
      bio: document.getElementById("admTtBio").value.trim() || "-"
    };
    await saveBinData();
    box.innerHTML = `@${u} TikTok verisi kaydedildi.`;
  } catch (e) {
    box.innerHTML = "Hata: " + e.message;
  }
});

// ADMİN 3: ÜYE YETKİ & BAN
document.getElementById("saveUserManageBtn").addEventListener("click", async () => {
  if (!currentUser || currentUser.role !== "admin") return;
  const target = document.getElementById("admUserTarget").value.trim().toLowerCase();
  const box = document.getElementById("adminUsersResult");
  if (!target) return;

  try {
    await fetchBinData();
    if (!binState.users[target]) {
      box.innerHTML = "Kullanıcı bulunamadı.";
      return;
    }
    const role = document.getElementById("admUserRole").value;
    const prem = document.getElementById("admUserPrem").value === "true";
    const banned = document.getElementById("admUserBan").value === "true";
    const reason = document.getElementById("admUserBanReason").value.trim() || "Yönetim kararı";

    binState.users[target].role = role;
    binState.users[target].premium = role === "admin" ? true : prem;
    binState.users[target].banned = banned;
    binState.users[target].ban_reason = banned ? reason : "";
    await saveBinData();
    box.innerHTML = `<code>${target}</code> güncellendi.`;
  } catch (e) {
    box.innerHTML = "Hata: " + e.message;
  }
});

// BAŞLANGIÇ
(async function initApp() {
  await getClientIp();
  try {
    await fetchBinData();
    const savedUser = localStorage.getItem("turkistan_session_user");
    if (savedUser && binState.users[savedUser]) {
      const u = binState.users[savedUser];
      currentUser = {
        username: savedUser,
        role: u.role || "member",
        premium: Boolean(u.premium)
      };
    }
  } catch (_) {}
  syncSessionUI();
})();
