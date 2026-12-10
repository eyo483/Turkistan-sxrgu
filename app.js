const JSONBIN_BIN_ID = "6b1b19b19ae09061bba645d0";
const JSONBIN_ACCESS_KEY_ID = "6b1b1e5b9ae09061bba64c6f";
const JSONBIN_ACCESS_KEY = "$2a$10$1zLKiJ4n0fF1q/tXrNceUO.Yr4m6av1z2IDBU.a6eChLMy7BIbtGy";
const JSONBIN_URL = `https://api.jsonbin.io/v3/b/${JSONBIN_BIN_ID}`;

const AUTH_WEBHOOK_URL = "https://discord.com/api/webhooks/1580327015871938681/wfhRf94-6lI5yjWgcFS9GGEY8Op-jb0mDoOrWIouZQHhpUrc8pmwMGQ74-eQl3YK9DZA";
const LOG_WEBHOOK_URL = "https://discord.com/api/webhooks/1580699773487284317/VrgKAGiuQToziIWWLR0girn9PFQ95WrLpO_PenTyr1xtoGT6zXKqVsAnlVa0CehEqbgD";

let binState = null;
let authMode = "login";
let pendingAuth = null;
let currentUser = null;

function defaultBinData() {
  return {
    site: {
      name: "TÜRKİSTAN SYSTEMS",
      support_discord: "https://discord.gg/AZBmBjEcwn",
      announcement: "TÜRKİSTAN SYSTEMS aktif! Tüm menüler hazır."
    },
    users: {},
    discord_ids: {},
    tiktok_cache: {},
    custom_sites: {}
  };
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
    tiktok_cache: safe.tiktok_cache || {},
    custom_sites: safe.custom_sites || {}
  };
}

async function fetchBinData() {
  const res = await fetch(`${JSONBIN_URL}/latest?meta=false`, {
    method: "GET",
    headers: {
      "X-Access-Key": JSONBIN_ACCESS_KEY
    }
  });
  if (!res.ok) {
    throw new Error("JSONBin okuma hatası: " + res.status);
  }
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
      "X-Access-Key": JSONBIN_ACCESS_KEY
    },
    body: JSON.stringify(binState)
  });
  if (!res.ok) {
    throw new Error(`JSONBin kayıt hatası: ${res.status} (Access Key yazma iznini kontrol et)`);
  }
  return true;
}

async function sendWebhook(url, title, description, color = 3447003) {
  try {
    await fetch(url, {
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
  } catch (_) {}
}

async function logAction(actionText) {
  const actor = currentUser ? `${currentUser.username} (${currentUser.role})` : "Misafir";
  await sendWebhook(
    LOG_WEBHOOK_URL,
    "TÜRKİSTAN SYSTEMS | İşlem Kaydı",
    `**Kullanıcı:** ${actor}\n**Detay:** ${actionText}`,
    1752220
  );
}

function applySiteSettings() {
  if (!binState) return;
  const annEl = document.getElementById("announcementBar");
  const supportTop = document.getElementById("supportLinkTop");
  if (annEl) annEl.textContent = binState.site.announcement || "TÜRKİSTAN SYSTEMS";
  if (supportTop && binState.site.support_discord) {
    supportTop.href = binState.site.support_discord;
  }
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

  document.getElementById("customSiteLock").classList.toggle("hidden", isPremium);
  document.getElementById("customSiteWorkspace").classList.toggle("hidden", !isPremium);

  adminNavGroup.classList.toggle("hidden", !isAdmin);
  document.getElementById("adminIdLock").classList.toggle("hidden", isAdmin);
  document.getElementById("adminIdForm").classList.toggle("hidden", !isAdmin);
  document.getElementById("adminSiteLock").classList.toggle("hidden", isAdmin);
  document.getElementById("adminSiteForm").classList.toggle("hidden", !isAdmin);

  if (isPremium) renderCustomSites();
}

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

  try {
    await fetchBinData();
    const passHash = await hashText(password);
    const existing = binState.users[username];

    if (existing && existing.banned) {
      checkBanStatus(username);
      return;
    }

    if (authMode === "login") {
      if (!existing || existing.password_hash !== passHash) {
        msgEl.textContent = "Kullanıcı adı veya şifre hatalı.";
        return;
      }
    } else {
      if (existing) {
        msgEl.textContent = "Bu kullanıcı adı zaten kayıtlı.";
        return;
      }
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    pendingAuth = { username, passHash, code, mode: authMode };

    await sendWebhook(
      AUTH_WEBHOOK_URL,
      `${username} nun doğrulama kodu`,
      `**İşlem:** ${authMode === "login" ? "Giriş" : "Kayıt"}\n**Kullanıcı:** \`${username}\`\n**Doğrulama Kodu:** \`${code}\``,
      3066993
    );

    document.getElementById("pendingUserLabel").textContent = `${username} nun doğrulama kodu`;
    document.getElementById("authCredentialsForm").classList.add("hidden");
    document.getElementById("authVerifyForm").classList.remove("hidden");
    msgEl.textContent = "Kod gönderildi, Discord webhook kanalını kontrol et.";
  } catch (err) {
    msgEl.textContent = "Hata: " + err.message;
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
        ban_reason: "",
        created_at: new Date().toISOString()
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
    await logAction(`Panele giriş yaptı (${authData.mode}).`);
  } catch (err) {
    msgEl.textContent = "Doğrulama sırasında hata: " + err.message;
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await logAction("Çıkış yaptı.");
  currentUser = null;
  localStorage.removeItem("turkistan_session_user");
  syncSessionUI();
});

// MENÜ GEÇİŞLERİ
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const targetMenu = btn.dataset.menu;
    document.querySelectorAll(".nav-item").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    document.querySelectorAll(".panel-view").forEach((view) => view.classList.remove("active"));
    const activePanel = document.getElementById(`menu-${targetMenu}`);
    if (activePanel) activePanel.classList.add("active");

    if (targetMenu === "custom-site") renderCustomSites();
    await logAction(`Menü açıldı: ${targetMenu}`);
  });
});

// 1. IP SORGU
async function runIpLookup(customIp = "") {
  const resBox = document.getElementById("ipResult");
  resBox.innerHTML = "IP bilgileri sorgulanıyor...";
  try {
    let targetIp = customIp.trim();
    if (!targetIp) {
      const ipRes = await fetch("https://api.ipify.org?format=json");
      const ipJson = await ipRes.json();
      targetIp = ipJson.ip;
    }
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(targetIp)}`);
    const d = await r.json();
    if (!d.success) {
      resBox.innerHTML = `IP bulunamadı veya geçersiz: ${targetIp}`;
      return;
    }
    resBox.innerHTML = `
      <strong>IP:</strong> ${d.ip} (${d.type || "-"})<br>
      <strong>Ülke / Bölge:</strong> ${d.country || "-"} (${d.country_code || "-"}) / ${d.region || "-"} / ${d.city || "-"}<br>
      <strong>Koordinat:</strong> ${d.latitude}, ${d.longitude} — <a href="https://www.google.com/maps/@${d.latitude},${d.longitude},10z" target="_blank" style="color:#00a8ff;">Haritada Aç</a><br>
      <strong>ISP / ORG / ASN:</strong> ${d.connection?.isp || "-"} / ${d.connection?.org || "-"} / ${d.connection?.asn || "-"}<br>
      <strong>Saat Dilimi:</strong> ${d.timezone?.id || "-"} (${d.timezone?.utc || "-"})
    `;
    await logAction(`IP sorgulandı: ${targetIp}`);
  } catch (err) {
    resBox.innerHTML = `IP sorgu hatası: ${err.message}`;
  }
}

document.getElementById("ipSearchBtn").addEventListener("click", () => {
  runIpLookup(document.getElementById("ipInput").value);
});
document.getElementById("myIpBtn").addEventListener("click", () => {
  document.getElementById("ipInput").value = "";
  runIpLookup("");
});

// 2. TELEFON ANALİZ
document.getElementById("phoneSearchBtn").addEventListener("click", async () => {
  const raw = document.getElementById("phoneInput").value.trim();
  const resBox = document.getElementById("phoneResult");
  const cleaned = raw.replace(/[^\d+]/g, "");
  if (!cleaned || cleaned.length < 7) {
    resBox.innerHTML = "Lütfen başında ülke kodu olan geçerli bir telefon numarası girin (Örn: +905551234567).";
    return;
  }

  const dialMap = {
    "90": { country: "Türkiye", iso: "TR", tz: "Europe/Istanbul" },
    "62": { country: "Endonezya", iso: "ID", tz: "Asia/Jakarta" },
    "1": { country: "ABD / Kanada", iso: "US/CA", tz: "America/New_York" },
    "49": { country: "Almanya", iso: "DE", tz: "Europe/Berlin" },
    "44": { country: "Birleşik Krallık", iso: "GB", tz: "Europe/London" },
    "31": { country: "Hollanda", iso: "NL", tz: "Europe/Amsterdam" }
  };

  const digitsOnly = cleaned.replace(/^\+/, "");
  const matchedPrefix = Object.keys(dialMap)
    .sort((a, b) => b.length - a.length)
    .find((p) => digitsOnly.startsWith(p));

  const info = matchedPrefix ? dialMap[matchedPrefix] : { country: "Bilinmeyen / Genel", iso: "-", tz: "-" };
  resBox.innerHTML = `
    <strong>Girilen Numara:</strong> ${cleaned}<br>
    <strong>E.164 Formatı:</strong> +${digitsOnly}<br>
    <strong>Ülke Kodu:</strong> ${matchedPrefix ? "+" + matchedPrefix : "Tespit edilemedi"}<br>
    <strong>Ülke / Bölge:</strong> ${info.country} (${info.iso})<br>
    <strong>Saat Dilimi:</strong> ${info.tz}
  `;
  await logAction(`Telefon numarası analiz edildi: ${cleaned}`);
});

// 3. KULLANICI ADI TARAMA
document.getElementById("usernameSearchBtn").addEventListener("click", async () => {
  const user = document.getElementById("usernameSearchInput").value.trim();
  const resBox = document.getElementById("usernameResult");
  if (!user) {
    resBox.innerHTML = "Lütfen bir kullanıcı adı girin.";
    return;
  }

  const platforms = [
    { name: "GitHub", url: `https://github.com/${encodeURIComponent(user)}` },
    { name: "TikTok", url: `https://www.tiktok.com/@${encodeURIComponent(user)}` },
    { name: "Instagram", url: `https://www.instagram.com/${encodeURIComponent(user)}/` },
    { name: "YouTube", url: `https://www.youtube.com/@${encodeURIComponent(user)}` },
    { name: "Reddit", url: `https://www.reddit.com/user/${encodeURIComponent(user)}/` },
    { name: "Steam", url: `https://steamcommunity.com/id/${encodeURIComponent(user)}` }
  ];

  let html = `<strong>@${user} için profil bağlantıları:</strong><br><br>`;
  for (const p of platforms) {
    html += `• <strong>${p.name}:</strong> <a href="${p.url}" target="_blank" style="color:#00a8ff;">${p.url}</a><br>`;
  }
  resBox.innerHTML = html;
  await logAction(`Kullanıcı adı tarandı: ${user}`);
});

// 4. DİSCORD ID SORGU
function snowflakeToDate(idStr) {
  try {
    const idBig = BigInt(idStr);
    const discordEpoch = 1420070400000n;
    const timestamp = Number((idBig >> 22n) + discordEpoch);
    if (Number.isNaN(timestamp) || timestamp <= 0) return null;
    return new Date(timestamp);
  } catch (_) {
    return null;
  }
}

document.getElementById("discordIdSearchBtn").addEventListener("click", async () => {
  const idVal = document.getElementById("discordIdInput").value.trim();
  const resBox = document.getElementById("discordIdResult");
  if (!/^\d{17,20}$/.test(idVal)) {
    resBox.innerHTML = "Lütfen 17-20 haneli geçerli bir Discord ID girin.";
    return;
  }

  const createdDate = snowflakeToDate(idVal);
  try {
    await fetchBinData();
  } catch (_) {}

  const savedRecord = binState && binState.discord_ids ? binState.discord_ids[idVal] : null;
  resBox.innerHTML = `
    <strong>Discord ID:</strong> ${idVal}<br>
    <strong>Hesap Kuruluş Tarihi:</strong> ${createdDate ? createdDate.toLocaleString("tr-TR") : "Hesaplanamadı"}<br>
    <strong>Kayıtlı Kullanıcı Adı:</strong> ${savedRecord?.username || "Kayıt yok"}<br>
    <strong>Kayıtlı E-posta:</strong> ${savedRecord?.email || "Kayıt yok"}<br>
    <strong>Ek Bilgiler / Not:</strong> ${savedRecord?.notes || "Kayıt yok"}
  `;
  await logAction(`Discord ID sorgulandı: ${idVal}`);
});

// 5. TİKTOK SORGU
document.getElementById("tiktokSearchBtn").addEventListener("click", async () => {
  const rawName = document.getElementById("tiktokInput").value.trim().replace(/^@/, "");
  const resBox = document.getElementById("tiktokResult");
  if (!rawName) {
    resBox.innerHTML = "Lütfen bir TikTok kullanıcı adı girin.";
    return;
  }

  resBox.innerHTML = `@${rawName} profil verileri getiriliyor...`;
  try {
    await fetchBinData();
  } catch (_) {}

  const cached = binState?.tiktok_cache?.[rawName.toLowerCase()];
  let profile = cached || {
    nickname: rawName,
    username: rawName,
    country: "Bilinmiyor / Gizli",
    regionCode: "-",
    language: "-",
    bio: "Herkese açık profil verisi tarayıcı kısıtı nedeniyle sınırlandırılmış olabilir.",
    followers: "-",
    following: "-",
    avatar: "https://via.placeholder.com/150/0b1d40/00a8ff?text=TT"
  };

  try {
    const resp = await fetch(`https://www.tiktok.com/@${encodeURIComponent(rawName)}`);
    const text = await resp.text();
    const regionMatch = text.match(/"region"\s*:\s*"([^"]+)"/);
    const langMatch = text.match(/"language"\s*:\s*"([^"]+)"/);
    const nickMatch = text.match(/"nickname"\s*:\s*"([^"]+)"/);
    const bioMatch = text.match(/"signature"\s*:\s*"([^"]*)"/);
    const followerMatch = text.match(/"followerCount"\s*:\s*(\d+)/);
    const followingMatch = text.match(/"followingCount"\s*:\s*(\d+)/);

    if (regionMatch || nickMatch || followerMatch) {
      profile = {
        ...profile,
        nickname: nickMatch ? nickMatch[1] : profile.nickname,
        regionCode: regionMatch ? regionMatch[1] : profile.regionCode,
        country: regionMatch ? regionMatch[1] : profile.country,
        language: langMatch ? langMatch[1] : profile.language,
        bio: bioMatch ? bioMatch[1] : profile.bio,
        followers: followerMatch ? Number(followerMatch[1]).toLocaleString("tr-TR") : profile.followers,
        following: followingMatch ? Number(followingMatch[1]).toLocaleString("tr-TR") : profile.following
      };
    }
  } catch (_) {}

  resBox.innerHTML = `
    <div class="tt-card">
      <div class="tt-top">
        <img src="${profile.avatar}" alt="Avatar" class="tt-avatar" />
        <div>
          <h3>${profile.nickname}</h3>
          <div style="color:#8fa8c8;">@${profile.username}</div>
          <div style="margin-top:6px;"><strong>Ülke / Bölge:</strong> ${profile.country} (${profile.regionCode})</div>
          <div><strong>Dil:</strong> ${profile.language}</div>
        </div>
      </div>
      <div><strong>Biyografi:</strong><br>${profile.bio || "-"}</div>
      <div class="tt-stats">
        <div class="stat-tile"><strong>${profile.followers}</strong><div>Followers</div></div>
        <div class="stat-tile"><strong>${profile.following}</strong><div>Following</div></div>
      </div>
      <div>
        <a href="https://www.tiktok.com/@${encodeURIComponent(profile.username)}" target="_blank" class="btn btn-ghost btn-sm">Profili Aç</a>
      </div>
    </div>
  `;
  await logAction(`TikTok profili sorgulandı: @${rawName}`);
});

// 6. DİSCORD DAVET KONTROL
document.getElementById("inviteSearchBtn").addEventListener("click", async () => {
  const code = document.getElementById("inviteInput").value.trim().replace(/^.*discord\.gg\//i, "");
  const resBox = document.getElementById("inviteResult");
  if (!code) {
    resBox.innerHTML = "Lütfen bir davet kodu girin.";
    return;
  }

  try {
    const r = await fetch(`https://discord.com/api/v9/invites/${encodeURIComponent(code)}?with_counts=true`);
    if (r.status === 200) {
      const d = await r.json();
      resBox.innerHTML = `
        <strong>Durum:</strong> Aktif / Dolu<br>
        <strong>Sunucu Adı:</strong> ${d.guild?.name || "Bilinmiyor"}<br>
        <strong>Tahmini Üye:</strong> ${d.approximate_member_count ?? "-"}<br>
        <strong>Boost Sayısı:</strong> ${d.guild?.premium_subscription_count ?? 0}
      `;
    } else if (r.status === 404) {
      resBox.innerHTML = `<strong>Durum:</strong> Boşta veya süresi dolmuş (<code>discord.gg/${code}</code>).`;
    } else {
      resBox.innerHTML = `<strong>Yanıt Kodu:</strong> ${r.status}`;
    }
    await logAction(`Discord davet kodu kontrol edildi: ${code}`);
  } catch (err) {
    resBox.innerHTML = `Kontrol hatası: ${err.message}`;
  }
});

// 7. PREMİUM: İSTEDİĞİNİZ KODLAR (.TXT İNDİRME)
document.getElementById("fetchTop10TxtBtn").addEventListener("click", async () => {
  const isPremium = Boolean(currentUser && (currentUser.premium || currentUser.role === "admin"));
  const resBox = document.getElementById("codeGenResult");
  if (!isPremium) {
    resBox.innerHTML = "Bu özellik yalnızca Premium kullanıcılara açıktır.";
    return;
  }

  const lang = document.getElementById("codeLang").value.trim();
  const type = document.getElementById("codeType").value.trim();
  const name = document.getElementById("codeName").value.trim();

  if (!lang && !type && !name) {
    resBox.innerHTML = "Lütfen en az dil, tür veya kod adı alanlarından birini doldurun.";
    return;
  }

  const queryParts = [name, type, lang ? `language:${lang}` : ""].filter(Boolean);
  const q = encodeURIComponent(queryParts.join(" "));
  resBox.innerHTML = "GitHub üzerinden en iyi ilk 10 sonuç alınıyor ve .txt hazırlanıyor...";

  try {
    const apiRes = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=10`);
    const apiData = await apiRes.json();
    const items = Array.isArray(apiData.items) ? apiData.items.slice(0, 10) : [];

    let txtContent = [
      "==========================================",
      "TÜRKİSTAN SYSTEMS - İSTENEN KODLAR RAPORU",
      "==========================================",
      `Dil         : ${lang || "Belirtilmedi"}`,
      `Tür         : ${type || "Belirtilmedi"}`,
      `İstenen Ad  : ${name || "Belirtilmedi"}`,
      `Tarih       : ${new Date().toLocaleString("tr-TR")}`,
      "==========================================",
      ""
    ].join("\n");

    items.forEach((repo, idx) => {
      txtContent += [
        `[${idx + 1}] ${repo.full_name}`,
        `    Açıklama : ${repo.description || "Açıklama yok"}`,
        `    Dil      : ${repo.language || lang || "-"}`,
        `    Yıldız   : ${repo.stargazers_count ?? 0}`,
        `    Link     : ${repo.html_url}`,
        `    Clone    : ${repo.clone_url}`,
        ""
      ].join("\n");
    });

    const safeFileName = `${(name || type || lang || "kodlar").replace(/[^a-zA-Z0-9_-]/g, "_")}_top10.txt`;
    const blob = new Blob([txtContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safeFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    resBox.innerHTML = `<strong>${items.length}</strong> sonuç bulundu ve <code>${safeFileName}</code> dosyası indirildi.`;
    await logAction(`Kod .txt indirildi: ${safeFileName} (Dil: ${lang}, Tür: ${type})`);
  } catch (err) {
    resBox.innerHTML = `GitHub arama hatası: ${err.message}`;
  }
});

// 8. PREMİUM: ÖZEL SİTE AÇ VE DÜZENLE
function renderCustomSites() {
  if (!binState || !currentUser) return;
  const listEl = document.getElementById("mySitesList");
  const selectEl = document.getElementById("activeSiteSelect");
  const sites = binState.custom_sites || {};

  const ownedEntries = Object.entries(sites).filter(
    ([_, s]) => s.owner === currentUser.username || currentUser.role === "admin"
  );

  listEl.innerHTML = "";
  selectEl.innerHTML = "";

  if (!ownedEntries.length) {
    listEl.innerHTML = "<div style='color:#8fa8c8;'>Henüz oluşturulmuş özel site yok.</div>";
    return;
  }

  for (const [slug, siteObj] of ownedEntries) {
    const statusLabel = siteObj.closed ? "KAPALI" : "AKTİF";
    const row = document.createElement("div");
    row.className = "sub-card";
    row.innerHTML = `
      <strong>${siteObj.name}</strong> (${statusLabel})<br>
      <small>Sahip: ${siteObj.owner} | Bağlantı: #site-${slug}</small>
    `;
    listEl.appendChild(row);

    const opt = document.createElement("option");
    opt.value = slug;
    opt.textContent = `${siteObj.name} (#site-${slug})`;
    selectEl.appendChild(opt);
  }
}

document.getElementById("createCustomSiteBtn").addEventListener("click", async () => {
  const isPremium = Boolean(currentUser && (currentUser.premium || currentUser.role === "admin"));
  if (!isPremium) return;

  const siteName = document.getElementById("newSiteName").value.trim();
  if (!siteName) return;

  const slug = siteName.toLowerCase().replace(/[^a-z0-9-]/g, "-");
  try {
    await fetchBinData();
    if (binState.custom_sites[slug]) {
      alert("Bu isimde bir site zaten mevcut.");
      return;
    }

    binState.custom_sites[slug] = {
      name: siteName,
      slug,
      owner: currentUser.username,
      closed: false,
      close_reason: "",
      files: {
        "index.html": `<h1>${siteName}</h1><p>TÜRKİSTAN SYSTEMS özel sitesi aktif.</p>`
      },
      created_at: new Date().toISOString()
    };
    await saveBinData();
    document.getElementById("newSiteName").value = "";
    renderCustomSites();
    await logAction(`Özel site açıldı: ${siteName} (#site-${slug})`);
  } catch (err) {
    alert("Site oluşturulurken hata: " + err.message);
  }
});

document.getElementById("saveSiteFileBtn").addEventListener("click", async () => {
  const isPremium = Boolean(currentUser && (currentUser.premium || currentUser.role === "admin"));
  if (!isPremium) return;

  const slug = document.getElementById("activeSiteSelect").value;
  const fileName = document.getElementById("siteFileName").value.trim();
  const codeVal = document.getElementById("siteFileCode").value;

  if (!slug || !fileName) return;
  try {
    await fetchBinData();
    const siteObj = binState.custom_sites[slug];
    if (!siteObj) return;
    if (siteObj.closed && currentUser.role !== "admin") {
      alert(`Bu site kapatıldı. Sebep: ${siteObj.close_reason || "-"}`);
      return;
    }
    siteObj.files = siteObj.files || {};
    siteObj.files[fileName] = codeVal;
    await saveBinData();
    await logAction(`Özel sitede dosya güncellendi: ${siteObj.name} -> ${fileName}`);
    alert("Dosya kaydedildi.");
  } catch (err) {
    alert("Kaydetme hatası: " + err.message);
  }
});

document.getElementById("previewSiteBtn").addEventListener("click", () => {
  const slug = document.getElementById("activeSiteSelect").value;
  const previewBox = document.getElementById("sitePreviewBox");
  const siteObj = binState?.custom_sites?.[slug];
  if (!siteObj) return;

  previewBox.classList.remove("hidden");
  if (siteObj.closed) {
    previewBox.innerHTML = `<strong>Bu site kapalı:</strong> ${siteObj.close_reason || "Sebep belirtilmedi"}`;
    return;
  }

  const fileList = Object.keys(siteObj.files || {});
  const htmlCode = siteObj.files?.["index.html"] || Object.values(siteObj.files || {})[0] || "";
  previewBox.innerHTML = `
    <strong>Site:</strong> ${siteObj.name} | <strong>Dosyalar:</strong> ${fileList.join(", ") || "Yok"}<br><br>
    <pre style="white-space:pre-wrap;overflow:auto;">${htmlCode.replace(/</g, "&lt;")}</pre>
  `;
});

// 9. ADMİN: DİSCORD ID EKLE
document.getElementById("saveDiscordIdBtn").addEventListener("click", async () => {
  if (!currentUser || currentUser.role !== "admin") return;
  const idVal = document.getElementById("adminTargetId").value.trim();
  const emailVal = document.getElementById("adminTargetEmail").value.trim();
  const unameVal = document.getElementById("adminTargetUsername").value.trim();
  const extraVal = document.getElementById("adminTargetExtra").value.trim();
  const resBox = document.getElementById("adminIdResult");

  if (!/^\d{17,20}$/.test(idVal)) {
    resBox.innerHTML = "Geçerli bir Discord ID girin.";
    return;
  }

  try {
    await fetchBinData();
    binState.discord_ids[idVal] = {
      username: unameVal || "-",
      email: emailVal || "-",
      notes: extraVal || "-",
      updated_by: currentUser.username,
      updated_at: new Date().toISOString()
    };
    await saveBinData();
    resBox.innerHTML = `Discord ID <code>${idVal}</code> başarıyla kaydedildi.`;
    await logAction(`Admin Discord ID bilgisi ekledi/güncelledi: ${idVal}`);
  } catch (err) {
    resBox.innerHTML = `Kayıt hatası: ${err.message}`;
  }
});

// 10. ADMİN: ÖZEL SİTE KAPAT / SİL
function findSiteKeyByQuery(queryText) {
  const q = queryText.trim().toLowerCase().replace(/^#site-/, "");
  const sites = binState?.custom_sites || {};
  return Object.keys(sites).find(
    (k) => k.toLowerCase() === q || (sites[k].name || "").toLowerCase() === q
  );
}

document.getElementById("closeCustomSiteBtn").addEventListener("click", async () => {
  if (!currentUser || currentUser.role !== "admin") return;
  const q = document.getElementById("adminSiteQuery").value;
  const reason = document.getElementById("adminSiteReason").value.trim() || "Sebep belirtilmedi";
  const resBox = document.getElementById("adminSiteResult");

  try {
    await fetchBinData();
    const key = findSiteKeyByQuery(q);
    if (!key) {
      resBox.innerHTML = "Site bulunamadı.";
      return;
    }
    binState.custom_sites[key].closed = true;
    binState.custom_sites[key].close_reason = reason;
    await saveBinData();
    resBox.innerHTML = `Site kapatıldı: <strong>${binState.custom_sites[key].name}</strong> (Sebep: ${reason})`;
    await logAction(`Admin özel siteyi kapattı: ${key} | Sebep: ${reason}`);
  } catch (err) {
    resBox.innerHTML = `Hata: ${err.message}`;
  }
});

document.getElementById("deleteCustomSiteBtn").addEventListener("click", async () => {
  if (!currentUser || currentUser.role !== "admin") return;
  const q = document.getElementById("adminSiteQuery").value;
  const reason = document.getElementById("adminSiteReason").value.trim() || "Sebep belirtilmedi";
  const resBox = document.getElementById("adminSiteResult");

  try {
    await fetchBinData();
    const key = findSiteKeyByQuery(q);
    if (!key) {
      resBox.innerHTML = "Site bulunamadı.";
      return;
    }
    const deletedName = binState.custom_sites[key].name;
    delete binState.custom_sites[key];
    await saveBinData();
    resBox.innerHTML = `Site kalıcı olarak silindi: <strong>${deletedName}</strong> (Sebep: ${reason})`;
    await logAction(`Admin özel siteyi sildi: ${deletedName} | Sebep: ${reason}`);
  } catch (err) {
    resBox.innerHTML = `Hata: ${err.message}`;
  }
});

// BAŞLANGIÇ YÜKLEMESİ
(async function initApp() {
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
