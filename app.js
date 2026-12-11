const JSONBIN_BIN_ID = "6b1b19b19ae09061bba645d0";
const JSONBIN_MASTER_KEY = "$2a$10$p1Dx7KeL0zU1p1l6/rSL3.phSMiou0HIeGZp5FMlpg92UMRPHthou";
const JSONBIN_URL = `https://api.jsonbin.io/v3/b/${JSONBIN_BIN_ID}`;

const AUTH_WEBHOOK_URL = "https://discord.com/api/webhooks/1580327015871938681/wfhRf94-6lI5yjWgcFS9GGEY8Op-jb0mDoOrWIouZQHhpUrc8pmwMGQ74-eQl3YK9DZA";
const LOG_WEBHOOK_URL = "https://discord.com/api/webhooks/1580699773487284317/VrgKAGiuQToziIWWLR0girn9PFQ95WrLpO_PenTyr1xtoGT6zXKqVsAnlVa0CehEqbgD";

let binState = null;
let authMode = "login";
let pendingAuth = null;
let currentUser = null;
let lastTop10Items = [];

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
      "X-Master-Key": JSONBIN_MASTER_KEY
    }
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

  ["premP1", "premP2", "premP3", "premP4", "premP5"].forEach((prefix, idx) => {
    const num = idx + 1;
    document.getElementById(`premP${num}Lock`).classList.toggle("hidden", isPremium);
    document.getElementById(`premP${num}Body`).classList.toggle("hidden", !isPremium);
  });

  adminNavGroup.classList.toggle("hidden", !isAdmin);
  document.getElementById("adminIdLock").classList.toggle("hidden", isAdmin);
  document.getElementById("adminIdForm").classList.toggle("hidden", !isAdmin);
  document.getElementById("adminTiktokLock").classList.toggle("hidden", isAdmin);
  document.getElementById("adminTiktokForm").classList.toggle("hidden", !isAdmin);
  document.getElementById("adminUsersLock").classList.toggle("hidden", isAdmin);
  document.getElementById("adminUsersForm").classList.toggle("hidden", !isAdmin);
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
    if (targetMenu === "notes") {
      document.getElementById("osintNotepad").value = localStorage.getItem("turkistan_osint_notes") || "";
    }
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

// 3. VİDEO, BAŞLIK & # ETİKET TARAMA
document.getElementById("usernameSearchBtn").addEventListener("click", async () => {
  const raw = document.getElementById("usernameSearchInput").value.trim();
  const resBox = document.getElementById("usernameResult");
  if (!raw) {
    resBox.innerHTML = "Lütfen taranacak bir isim, konu veya #etiket girin.";
    return;
  }

  const cleanTerm = raw.replace(/^#/, "").trim();
  const hashtagTerm = `#${cleanTerm.replace(/\s+/g, "")}`;
  resBox.innerHTML = `<strong>"${raw}"</strong> için video başlıkları, içerikler ve <code>${hashtagTerm}</code> etiketleri taranıyor...`;

  const results = [];

  try {
    const rResp = await fetch(
      `https://www.reddit.com/search.json?q=${encodeURIComponent(cleanTerm + " video")}&limit=6`
    );
    if (rResp.ok) {
      const rJson = await rResp.json();
      (rJson?.data?.children || []).forEach((p) => {
        const d = p.data || {};
        const title = d.title || "Başlıksız Video/Gönderi";
        const tags = (title.match(/#[A-Za-z0-9_çğıöşüÇĞİÖŞÜ]+/g) || []).join(", ") || hashtagTerm;
        results.push({
          platform: "Reddit (Video/Gönderi)",
          title,
          tags,
          url: `https://www.reddit.com${d.permalink || ""}`
        });
      });
    }
  } catch (_) {}

  try {
    const gResp = await fetch(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(cleanTerm)}&per_page=5`
    );
    if (gResp.ok) {
      const gJson = await gResp.json();
      (gJson.items || []).forEach((repo) => {
        const topics = Array.isArray(repo.topics) && repo.topics.length
          ? repo.topics.map((t) => `#${t}`).join(", ")
          : hashtagTerm;
        results.push({
          platform: "GitHub (Proje/Başlık)",
          title: `${repo.full_name} — ${repo.description || "Açıklama yok"}`,
          tags: topics,
          url: repo.html_url
        });
      });
    }
  } catch (_) {}

  const directLinks = [
    {
      platform: "YouTube (Video & #Etiket Arama)",
      title: `"${cleanTerm}" ve "${hashtagTerm}" içeren videolar`,
      tags: hashtagTerm,
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanTerm + " " + hashtagTerm)}`
    },
    {
      platform: "TikTok (Video & #Etiket Arama)",
      title: `"${cleanTerm}" ve "${hashtagTerm}" video akışı`,
      tags: hashtagTerm,
      url: `https://www.tiktok.com/tag/${encodeURIComponent(cleanTerm.replace(/\s+/g, ""))}`
    },
    {
      platform: "Instagram (Etiket Akışı)",
      title: `${hashtagTerm} etiket gönderi/video araması`,
      tags: hashtagTerm,
      url: `https://www.instagram.com/explore/tags/${encodeURIComponent(cleanTerm.replace(/\s+/g, ""))}/`
    }
  ];

  const allItems = [...results, ...directLinks];
  resBox.innerHTML = allItems
    .map(
      (item, i) => `
      <div class="code-item-card">
        <div><strong>#${i + 1} — Platform:</strong> ${item.platform}</div>
        <div><strong>Başlık / İçerik:</strong> ${item.title}</div>
        <div><strong>Etiketler (#):</strong> <code>${item.tags}</code></div>
        <div style="margin-top:6px;"><a href="${item.url}" target="_blank" style="color:#00a8ff;">Kaynağı Aç</a></div>
      </div>`
    )
    .join("");

  await logAction(`Video/başlık/etiket taraması yapıldı: ${raw}`);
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

// 5. TİKTOK SORGU (ÖNBELLEK + OEMBED + PROXY YEDEK)
async function buildTiktokProfileCard(rawName) {
  const cleanUser = rawName.trim().replace(/^@/, "");
  try {
    await fetchBinData();
  } catch (_) {}

  const cached = binState?.tiktok_cache?.[cleanUser.toLowerCase()];
  let profile = {
    nickname: cached?.nickname || cleanUser,
    username: cleanUser,
    country: cached?.country || "Bilinmiyor / Gizli",
    regionCode: cached?.regionCode || "-",
    language: cached?.language || "-",
    bio: cached?.bio || "Herkese açık profil biyografisi/ülkesi tarayıcı kısıtlaması veya gizlilik nedeniyle kapalı olabilir.",
    followers: cached?.followers ?? "-",
    following: cached?.following ?? "-",
    avatar:
      cached?.avatar ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanUser)}&background=0b1d40&color=00a8ff&size=150`
  };

  try {
    const oRes = await fetch(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(`https://www.tiktok.com/@${cleanUser}`)}`
    );
    if (oRes.ok) {
      const oData = await oRes.json();
      if (oData.author_name && !cached?.nickname) profile.nickname = oData.author_name;
      if (oData.title && !cached?.bio) profile.bio = oData.title;
      if (oData.thumbnail_url && !cached?.avatar) profile.avatar = oData.thumbnail_url;
    }
  } catch (_) {}

  // AllOrigins açık okuma yedeği ile sayfa meta/JSON alanlarını deneme
  try {
    const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(`https://www.tiktok.com/@${cleanUser}`)}`;
    const pRes = await fetch(proxyUrl);
    if (pRes.ok) {
      const htmlText = await pRes.text();
      const regionMatch = htmlText.match(/"region"\s*:\s*"([^"]+)"/);
      const langMatch = htmlText.match(/"language"\s*:\s*"([^"]+)"/);
      const nickMatch = htmlText.match(/"nickname"\s*:\s*"([^"]+)"/);
      const bioMatch = htmlText.match(/"signature"\s*:\s*"([^"]*)"/);
      const followerMatch = htmlText.match(/"followerCount"\s*:\s*(\d+)/);
      const followingMatch = htmlText.match(/"followingCount"\s*:\s*(\d+)/);

      if (regionMatch && !cached?.country) {
        profile.regionCode = regionMatch[1];
        profile.country = regionMatch[1];
      }
      if (langMatch && !cached?.language) profile.language = langMatch[1];
      if (nickMatch && !cached?.nickname) profile.nickname = nickMatch[1];
      if (bioMatch && bioMatch[1] && !cached?.bio) profile.bio = bioMatch[1];
      if (followerMatch && !cached?.followers) {
        profile.followers = Number(followerMatch[1]).toLocaleString("tr-TR");
      }
      if (followingMatch && !cached?.following) {
        profile.following = Number(followingMatch[1]).toLocaleString("tr-TR");
      }
    }
  } catch (_) {}

  return `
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
      <div><strong>Biyografi / Son İçerik:</strong><br>${profile.bio || "-"}</div>
      <div class="tt-stats">
        <div class="stat-tile"><strong>${profile.followers}</strong><div>Followers</div></div>
        <div class="stat-tile"><strong>${profile.following}</strong><div>Following</div></div>
      </div>
      <div>
        <a href="https://www.tiktok.com/@${encodeURIComponent(profile.username)}" target="_blank" class="btn btn-ghost btn-sm">Profili Aç</a>
      </div>
    </div>
  `;
}

document.getElementById("tiktokSearchBtn").addEventListener("click", async () => {
  const rawName = document.getElementById("tiktokInput").value.trim();
  const resBox = document.getElementById("tiktokResult");
  if (!rawName) {
    resBox.innerHTML = "Lütfen bir TikTok kullanıcı adı girin.";
    return;
  }
  resBox.innerHTML = `@${rawName.replace(/^@/, "")} profil verileri getiriliyor...`;
  resBox.innerHTML = await buildTiktokProfileCard(rawName);
  await logAction(`TikTok profili sorgulandı: @${rawName.replace(/^@/, "")}`);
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

// 7. GENEL WEBHOOK SPAM
document.getElementById("runWebhookSpamBtn").addEventListener("click", async () => {
  const url = document.getElementById("spamWebhookUrl").value.trim();
  const msg = document.getElementById("spamWebhookMsg").value.trim();
  const count = Math.min(25, Math.max(1, Number(document.getElementById("spamWebhookCount").value) || 1));
  const resBox = document.getElementById("webhookSpamResult");

  if (!url.startsWith("https://discord.com/api/webhooks/") || !msg) {
    resBox.innerHTML = "Lütfen geçerli bir Discord Webhook URL ve mesaj girin.";
    return;
  }

  resBox.innerHTML = `${count} adet webhook mesajı gönderiliyor...`;
  let sent = 0;

  for (let i = 1; i <= count; i++) {
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          embeds: [
            {
              title: "⚡ TÜRKİSTAN SYSTEMS | WEBHOOK SPAM",
              description: `> **Mesaj:** ${msg}\n\n**Sıra:** \`#${i} / ${count}\``,
              color: 3901635,
              footer: { text: "TÜRKİSTAN SYSTEMS" },
              timestamp: new Date().toISOString()
            }
          ]
        })
      });
      if (r.ok) sent++;
    } catch (_) {}
  }

  resBox.innerHTML = `<strong>${sent} / ${count}</strong> adet webhook mesajı gönderildi.`;
  await logAction(`Webhook Spam çalıştırıldı (${sent}/${count}) -> "${msg}"`);
});

// 8. OSINT NOT & JSON YEDEK
document.getElementById("saveNotesBtn").addEventListener("click", () => {
  const val = document.getElementById("osintNotepad").value;
  localStorage.setItem("turkistan_osint_notes", val);
  document.getElementById("notesResult").innerHTML = "Notlar tarayıcıya kaydedildi.";
});

document.getElementById("exportJsonBtn").addEventListener("click", async () => {
  try {
    await fetchBinData();
    const blob = new Blob([JSON.stringify(binState, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "turkistan_content_backup.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    document.getElementById("notesResult").innerHTML = "<code>turkistan_content_backup.json</code> indirildi.";
  } catch (err) {
    document.getElementById("notesResult").innerHTML = "Hata: " + err.message;
  }
});

// GENEL 5 KİŞİ SORGUSU
document.getElementById("pGhBtn").addEventListener("click", async () => {
  const u = document.getElementById("pGhInput").value.trim();
  const box = document.getElementById("pGhResult");
  if (!u) return;
  box.innerHTML = "GitHub profili sorgulanıyor...";
  try {
    const r = await fetch(`https://api.github.com/users/${encodeURIComponent(u)}`);
    if (!r.ok) {
      box.innerHTML = "GitHub kullanıcısı bulunamadı.";
      return;
    }
    const d = await r.json();
    box.innerHTML = `
      <strong>Kullanıcı:</strong> ${d.login} (${d.name || "-"})<br>
      <strong>Biyografi:</strong> ${d.bio || "-"}<br>
      <strong>Konum / Blog:</strong> ${d.location || "-"} / ${d.blog || "-"}<br>
      <strong>Repo / Takipçi / Takip:</strong> ${d.public_repos} / ${d.followers} / ${d.following}<br>
      <a href="${d.html_url}" target="_blank" style="color:#00a8ff;">Profili Aç</a>
    `;
    await logAction(`GitHub kişi sorgu: ${u}`);
  } catch (e) {
    box.innerHTML = "Hata: " + e.message;
  }
});

document.getElementById("pYtBtn").addEventListener("click", async () => {
  const q = document.getElementById("pYtInput").value.trim();
  const box = document.getElementById("pYtResult");
  if (!q) return;
  const clean = q.replace(/^@/, "");
  box.innerHTML = `
    <strong>Kanal Bağlantısı:</strong> <a href="https://www.youtube.com/@${encodeURIComponent(clean)}" target="_blank" style="color:#00a8ff;">youtube.com/@${clean}</a><br>
    <strong>İçerik Arama:</strong> <a href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}" target="_blank" style="color:#00a8ff;">YouTube'da Ara</a>
  `;
  await logAction(`YouTube kişi sorgu: ${q}`);
});

document.getElementById("pRdBtn").addEventListener("click", async () => {
  const u = document.getElementById("pRdInput").value.trim().replace(/^u\//i, "");
  const box = document.getElementById("pRdResult");
  if (!u) return;
  box.innerHTML = "Reddit hesabı kontrol ediliyor...";
  try {
    const r = await fetch(`https://www.reddit.com/user/${encodeURIComponent(u)}/about.json`);
    if (r.status === 200) {
      const d = (await r.json())?.data || {};
      const created = d.created_utc ? new Date(d.created_utc * 1000).toLocaleString("tr-TR") : "-";
      box.innerHTML = `
        <strong>Kullanıcı:</strong> u/${d.name || u}<br>
        <strong>Kuruluş:</strong> ${created}<br>
        <strong>Link / Yorum Karma:</strong> ${d.link_karma ?? 0} / ${d.comment_karma ?? 0}<br>
        <a href="https://www.reddit.com/user/${encodeURIComponent(u)}/" target="_blank" style="color:#00a8ff;">Profili Aç</a>
      `;
    } else {
      box.innerHTML = `Hesap bulunamadı veya askıda: u/${u}`;
    }
    await logAction(`Reddit kişi sorgu: ${u}`);
  } catch (e) {
    box.innerHTML = "Hata: " + e.message;
  }
});

document.getElementById("pMailBtn").addEventListener("click", async () => {
  const mail = document.getElementById("pMailInput").value.trim();
  const box = document.getElementById("pMailResult");
  if (!mail.includes("@")) {
    box.innerHTML = "Geçerli bir e-posta adresi girin.";
    return;
  }
  const [localPart, domainPart] = mail.split("@");
  const hash = await hashText(mail.trim().toLowerCase());
  box.innerHTML = `
    <strong>E-posta:</strong> ${mail}<br>
    <strong>Kullanıcı Kısmı:</strong> ${localPart}<br>
    <strong>Sağlayıcı / Alan Adı:</strong> ${domainPart}<br>
    <strong>Gravatar Avatar URL:</strong> <a href="https://www.gravatar.com/avatar/${hash}" target="_blank" style="color:#00a8ff;">Gravatar Görüntüle</a>
  `;
  await logAction(`E-posta kişi iz sorgu: ${mail}`);
});

document.getElementById("pSocBtn").addEventListener("click", async () => {
  const nick = document.getElementById("pSocInput").value.trim().replace(/^@/, "");
  const box = document.getElementById("pSocResult");
  if (!nick) return;
  const links = [
    ["GitHub", `https://github.com/${encodeURIComponent(nick)}`],
    ["TikTok", `https://www.tiktok.com/@${encodeURIComponent(nick)}`],
    ["YouTube", `https://www.youtube.com/@${encodeURIComponent(nick)}`],
    ["Reddit", `https://www.reddit.com/user/${encodeURIComponent(nick)}/`],
    ["Instagram", `https://www.instagram.com/${encodeURIComponent(nick)}/`],
    ["Steam", `https://steamcommunity.com/id/${encodeURIComponent(nick)}`]
  ];
  box.innerHTML = links
    .map(([name, url]) => `• <strong>${name}:</strong> <a href="${url}" target="_blank" style="color:#00a8ff;">${url}</a>`)
    .join("<br>");
  await logAction(`Sosyal kişi sorgu: ${nick}`);
});

// PREMİUM: İSTEDİĞİNİZ KODLAR (LİSTELE + HER BİRİNİ AYRI .TXT İNDİR)
function buildSingleCodeTxt(repo, idx, lang, type, requestedName) {
  const purpose = repo.description || "Açık kaynak kod deposu / şablon projesi";
  const usageNote = `Bu kod/proje "${repo.full_name}" deposuna aittir. ${
    lang ? `Dil: ${lang}. ` : ""
  }${type ? `Tür: ${type}. ` : ""}İndirmek veya incelemek için aşağıdaki depo bağlantılarını kullanabilirsin.`;

  return [
    "==================================================",
    "TÜRKİSTAN SYSTEMS - KOD DETAY DOSYASI (.TXT)",
    "==================================================",
    `Sıra No        : ${idx + 1}`,
    `Kod / Proje Adı: ${repo.full_name}`,
    `İstenen İsim   : ${requestedName || "-"}`,
    `Dil            : ${repo.language || lang || "-"}`,
    `Tür / Kategori : ${type || "-"}`,
    `Yıldız (Stars) : ${repo.stargazers_count ?? 0}`,
    `Ne İşe Yarar   : ${purpose}`,
    `Nasıl Kullanılır: ${usageNote}`,
    `Depo Linki     : ${repo.html_url}`,
    `Clone Linki    : ${repo.clone_url}`,
    "==================================================",
    "",
    `git clone ${repo.clone_url}`,
    `cd ${repo.name || "proje"}`
  ].join("\n");
}

window.downloadSingleCodeTxt = function (idx) {
  const item = lastTop10Items[idx];
  if (!item) return;
  const lang = document.getElementById("codeLang").value.trim();
  const type = document.getElementById("codeType").value.trim();
  const name = document.getElementById("codeName").value.trim();
  const content = buildSingleCodeTxt(item, idx, lang, type, name);
  const cleanName = `${idx + 1}_${(item.name || "kod").replace(/[^a-zA-Z0-9_-]/g, "_")}.txt`;

  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = cleanName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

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
    resBox.innerHTML = "Lütfen dil, tür veya kod adı alanlarından birini doldurun.";
    return;
  }

  const queryParts = [name, type, lang ? `language:${lang}` : ""].filter(Boolean);
  const q = encodeURIComponent(queryParts.join(" "));
  resBox.innerHTML = "En iyi ilk 10 sonuç aranıyor ve listeleniyor...";

  try {
    const apiRes = await fetch(`https://api.github.com/search/repositories?q=${q}&sort=stars&order=desc&per_page=10`);
    const apiData = await apiRes.json();
    lastTop10Items = Array.isArray(apiData.items) ? apiData.items.slice(0, 10) : [];

    if (!lastTop10Items.length) {
      resBox.innerHTML = "Uygun sonuç bulunamadı.";
      return;
    }

    resBox.innerHTML = lastTop10Items
      .map((repo, idx) => {
        const desc = repo.description || "Açıklama belirtilmemiş.";
        const previewTxt = buildSingleCodeTxt(repo, idx, lang, type, name);
        return `
          <div class="code-item-card">
            <div><strong>#${idx + 1} — ${repo.full_name}</strong> (${repo.language || lang || "Genel"} | ⭐ ${repo.stargazers_count ?? 0})</div>
            <div><strong>Ne İşe Yarar:</strong> ${desc}</div>
            <div><strong>Nasıl Kullanılır:</strong> ${repo.html_url} üzerinden inceleyip <code>git clone ${repo.clone_url}</code> ile alabilirsiniz.</div>
            <pre class="code-preview-pre">${previewTxt.replace(/</g, "&lt;")}</pre>
            <div style="margin-top:8px;">
              <button type="button" class="btn btn-primary btn-sm" onclick="downloadSingleCodeTxt(${idx})">
                Bu Kodu .TXT İndir
              </button>
            </div>
          </div>`;
      })
      .join("");

    await logAction(`En iyi 10 kod listelendi (Dil: ${lang}, Tür: ${type}, Ad: ${name})`);
  } catch (err) {
    resBox.innerHTML = `Arama hatası: ${err.message}`;
  }
});

// PREMİUM: ÖZEL SİTE AÇ, LİNK ÜRET & KOD ÇALIŞTIR
function getSiteShareUrl(slug) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?site=${encodeURIComponent(slug)}`;
}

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
    const shareUrl = getSiteShareUrl(slug);
    const fileKeys = Object.keys(siteObj.files || {});
    const row = document.createElement("div");
    row.className = "sub-card";
    row.innerHTML = `
      <strong>${siteObj.name}</strong> (${statusLabel})<br>
      <small>Sahip: ${siteObj.owner} | Dosyalar: ${fileKeys.join(", ") || "-"}</small><br>
      <small>Link: <a href="${shareUrl}" target="_blank" style="color:#00a8ff;">${shareUrl}</a></small>
    `;
    listEl.appendChild(row);

    const opt = document.createElement("option");
    opt.value = slug;
    opt.textContent = `${siteObj.name} (${slug})`;
    selectEl.appendChild(opt);
  }
}

document.getElementById("presetTemplateSelect").addEventListener("change", (e) => {
  const val = e.target.value;
  if (val === "html") {
    document.getElementById("siteFileName").value = "index.html";
    document.getElementById("siteFileCode").value =
      "<!DOCTYPE html><html><body style='font-family:sans-serif;padding:24px;'><h2>Özel Sitem Çalışıyor</h2><button onclick=\"alert('Kod çalıştı!')\">Tıkla</button></body></html>";
  } else if (val === "json") {
    document.getElementById("siteFileName").value = "content.json";
    document.getElementById("siteFileCode").value = JSON.stringify(
      { siteName: "TÜRKİSTAN Özel Site", active: true, modules: ["osint", "tools"] },
      null,
      2
    );
  }
});

document.getElementById("createCustomSiteBtn").addEventListener("click", async () => {
  const isPremium = Boolean(currentUser && (currentUser.premium || currentUser.role === "admin"));
  if (!isPremium) return;

  const siteName = document.getElementById("newSiteName").value.trim();
  if (!siteName) return;

  const slug = siteName.toLowerCase().replace(/[^a-z0-9-]/g, "-") || "ozel-site";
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
        "index.html": `<!DOCTYPE html><html><body style="font-family:sans-serif;background:#071329;color:#fff;padding:24px;"><h1>${siteName}</h1><p>TÜRKİSTAN SYSTEMS özel sitesi aktif.</p></body></html>`,
        "content.json": JSON.stringify({ name: siteName, status: "active" }, null, 2)
      },
      created_at: new Date().toISOString()
    };
    await saveBinData();
    document.getElementById("newSiteName").value = "";
    renderCustomSites();
    await logAction(`Özel site açıldı: ${siteName} (${getSiteShareUrl(slug)})`);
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
    renderCustomSites();
    await logAction(`Özel sitede dosya güncellendi: ${siteObj.name} -> ${fileName}`);
    alert("Dosya kaydedildi ve güncellendi.");
  } catch (err) {
    alert("Kaydetme hatası: " + err.message);
  }
});

function buildRunnableHtml(siteObj) {
  const files = siteObj.files || {};
  let baseHtml =
    files["index.html"] ||
    `<!DOCTYPE html><html><body style="font-family:sans-serif;padding:20px;"><h2>${siteObj.name}</h2><pre id="out"></pre></body></html>`;

  if (files["content.json"] && !baseHtml.includes("content.json")) {
    baseHtml += `<script>window.CUSTOM_CONTENT = ${files["content.json"]};</script>`;
  }
  if (files["script.js"] || files["app.js"]) {
    const jsCode = files["script.js"] || files["app.js"];
    baseHtml += `<script>${jsCode}<\/script>`;
  }
  return baseHtml;
}

document.getElementById("runSiteBtn").addEventListener("click", () => {
  const slug = document.getElementById("activeSiteSelect").value;
  const siteObj = binState?.custom_sites?.[slug];
  if (!siteObj) return;

  const runnerBox = document.getElementById("siteRunnerBox");
  const frame = document.getElementById("siteRunnerFrame");
  const linkBadge = document.getElementById("siteRunnerLinkBadge");
  runnerBox.classList.remove("hidden");

  if (siteObj.closed) {
    frame.srcdoc = `<body style="font-family:sans-serif;padding:24px;color:#b00020;"><h2>Site Kapalı</h2><p>Sebep: ${siteObj.close_reason || "Belirtilmedi"}</p></body>`;
    return;
  }

  linkBadge.textContent = getSiteShareUrl(slug);
  frame.srcdoc = buildRunnableHtml(siteObj);
});

document.getElementById("openStandaloneSiteBtn").addEventListener("click", () => {
  const slug = document.getElementById("activeSiteSelect").value;
  if (!slug) return;
  window.location.href = getSiteShareUrl(slug);
});

document.getElementById("closeStandaloneBtn").addEventListener("click", () => {
  const url = new URL(window.location.href);
  url.searchParams.delete("site");
  window.location.href = url.toString();
});

// PREMİUM 5 KİŞİ SORGUSU
document.getElementById("pp1Btn").addEventListener("click", async () => {
  if (!currentUser?.premium && currentUser?.role !== "admin") return;
  const q = document.getElementById("pp1Input").value.trim().replace(/^@/, "");
  const box = document.getElementById("pp1Result");
  if (!q) return;
  box.innerHTML = `
    <strong>Hedef:</strong> ${q}<br>
    • <strong>GitHub:</strong> <a href="https://github.com/${encodeURIComponent(q)}" target="_blank" style="color:#00a8ff;">Profil</a><br>
    • <strong>TikTok:</strong> <a href="https://www.tiktok.com/@${encodeURIComponent(q)}" target="_blank" style="color:#00a8ff;">Profil</a><br>
    • <strong>Reddit:</strong> <a href="https://www.reddit.com/user/${encodeURIComponent(q)}/" target="_blank" style="color:#00a8ff;">Profil</a><br>
    • <strong>YouTube:</strong> <a href="https://www.youtube.com/@${encodeURIComponent(q)}" target="_blank" style="color:#00a8ff;">Kanal</a>
  `;
  await logAction(`P1 Kişi Derin İz: ${q}`);
});

document.getElementById("pp2Btn").addEventListener("click", async () => {
  if (!currentUser?.premium && currentUser?.role !== "admin") return;
  const q = document.getElementById("pp2Input").value.trim();
  const box = document.getElementById("pp2Result");
  if (!q) return;
  box.innerHTML = await buildTiktokProfileCard(q);
  await logAction(`P2 TikTok Kayıt Sorgu: ${q}`);
});

document.getElementById("pp3Btn").addEventListener("click", async () => {
  if (!currentUser?.premium && currentUser?.role !== "admin") return;
  const idVal = document.getElementById("pp3Input").value.trim();
  const box = document.getElementById("pp3Result");
  if (!/^\d{17,20}$/.test(idVal)) {
    box.innerHTML = "Geçerli bir Discord ID girin.";
    return;
  }
  const dt = snowflakeToDate(idVal);
  try { await fetchBinData(); } catch (_) {}
  const rec = binState?.discord_ids?.[idVal];
  box.innerHTML = `
    <strong>ID:</strong> ${idVal}<br>
    <strong>Kuruluş:</strong> ${dt ? dt.toLocaleString("tr-TR") : "-"}<br>
    <strong>Kayıtlı Kullanıcı:</strong> ${rec?.username || "-"}<br>
    <strong>Kayıtlı E-posta:</strong> ${rec?.email || "-"}<br>
    <strong>Notlar:</strong> ${rec?.notes || "-"}
  `;
  await logAction(`P3 Discord ID Detay: ${idVal}`);
});

document.getElementById("pp4Btn").addEventListener("click", async () => {
  if (!currentUser?.premium && currentUser?.role !== "admin") return;
  const ip = document.getElementById("pp4Input").value.trim();
  const box = document.getElementById("pp4Result");
  if (!ip) return;
  try {
    const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`);
    const d = await r.json();
    box.innerHTML = d.success
      ? `<strong>IP:</strong> ${d.ip} | <strong>Ülke:</strong> ${d.country} | <strong>Şehir:</strong> ${d.city} | <strong>ISP:</strong> ${d.connection?.isp || "-"}`
      : "IP bilgisi alınamadı.";
  } catch (e) {
    box.innerHTML = "Hata: " + e.message;
  }
  await logAction(`P4 IP & Ağ Kişi İz: ${ip}`);
});

document.getElementById("pp5Btn").addEventListener("click", async () => {
  if (!currentUser?.premium && currentUser?.role !== "admin") return;
  const base = document.getElementById("pp5Input").value.trim().replace(/^@/, "");
  const box = document.getElementById("pp5Result");
  if (!base) return;
  const vars = [base, `${base}_tr`, `${base}1`, `${base}_official`, `real_${base}`];
  box.innerHTML = vars
    .map((v) => `• <code>${v}</code> — <a href="https://github.com/${encodeURIComponent(v)}" target="_blank" style="color:#00a8ff;">GitHub</a> | <a href="https://www.tiktok.com/@${encodeURIComponent(v)}" target="_blank" style="color:#00a8ff;">TikTok</a>`)
    .join("<br>");
  await logAction(`P5 Nick Varyasyon Sorgu: ${base}`);
});

// ADMİN 1: DİSCORD ID EKLE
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

// ADMİN 2: TİKTOK VERİ EKLE
document.getElementById("saveTiktokCacheBtn").addEventListener("click", async () => {
  if (!currentUser || currentUser.role !== "admin") return;
  const u = document.getElementById("admTtUser").value.trim().replace(/^@/, "").toLowerCase();
  const nick = document.getElementById("admTtNick").value.trim();
  const country = document.getElementById("admTtCountry").value.trim();
  const lang = document.getElementById("admTtLang").value.trim();
  const followers = document.getElementById("admTtFollowers").value.trim();
  const following = document.getElementById("admTtFollowing").value.trim();
  const bio = document.getElementById("admTtBio").value.trim();
  const box = document.getElementById("adminTiktokResult");

  if (!u) {
    box.innerHTML = "Kullanıcı adı girin.";
    return;
  }

  try {
    await fetchBinData();
    binState.tiktok_cache[u] = {
      username: u,
      nickname: nick || u,
      country: country || "Bilinmiyor",
      regionCode: country || "-",
      language: lang || "-",
      followers: followers || "-",
      following: following || "-",
      bio: bio || "-"
    };
    await saveBinData();
    box.innerHTML = `@${u} TikTok profil verisi JSONBin'e kaydedildi.`;
    await logAction(`Admin TikTok profil kaydı güncelledi: @${u}`);
  } catch (err) {
    box.innerHTML = "Hata: " + err.message;
  }
});

// ADMİN 3: ÜYE YETKİ & BAN
document.getElementById("saveUserManageBtn").addEventListener("click", async () => {
  if (!currentUser || currentUser.role !== "admin") return;
  const target = document.getElementById("admUserTarget").value.trim().toLowerCase();
  const role = document.getElementById("admUserRole").value;
  const prem = document.getElementById("admUserPrem").value === "true";
  const banned = document.getElementById("admUserBan").value === "true";
  const reason = document.getElementById("admUserBanReason").value.trim() || "Yönetim kararı";
  const box = document.getElementById("adminUsersResult");

  if (!target) return;
  try {
    await fetchBinData();
    if (!binState.users[target]) {
      box.innerHTML = `<code>${target}</code> adlı kullanıcı bulunamadı.`;
      return;
    }
    binState.users[target].role = role;
    binState.users[target].premium = role === "admin" ? true : prem;
    binState.users[target].banned = banned;
    binState.users[target].ban_reason = banned ? reason : "";
    await saveBinData();
    box.innerHTML = `<code>${target}</code> güncellendi (Rol: ${role}, Premium: ${binState.users[target].premium}, Ban: ${banned}).`;
    await logAction(`Admin kullanıcı güncelledi: ${target} (rol=${role}, ban=${banned})`);
  } catch (err) {
    box.innerHTML = "Hata: " + err.message;
  }
});

// ADMİN 4: ÖZEL SİTE KAPAT / SİL
function findSiteKeyByQuery(queryText) {
  let q = queryText.trim().toLowerCase();
  const matchParam = q.match(/[?&]site=([^&]+)/);
  if (matchParam) q = decodeURIComponent(matchParam[1]);
  q = q.replace(/^#site-/, "");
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

// BAŞLANGIÇ YÜKLEMESİ & ?site= AÇILIŞ KONTROLÜ
(async function initApp() {
  try {
    await fetchBinData();
    const params = new URLSearchParams(window.location.search);
    const requestedSite = params.get("site");
    if (requestedSite && binState.custom_sites?.[requestedSite]) {
      const sObj = binState.custom_sites[requestedSite];
      document.getElementById("appShell").classList.add("hidden");
      const view = document.getElementById("standaloneCustomSiteView");
      view.classList.remove("hidden");
      document.getElementById("standaloneSiteTitle").textContent = sObj.name;
      document.getElementById("standaloneSiteMeta").textContent = `Sahip: ${sObj.owner}`;
      const bodyEl = document.getElementById("standaloneSiteBody");
      if (sObj.closed) {
        bodyEl.innerHTML = `<div style="padding:28px;background:#1a0c14;color:#ff8ea1;height:100%;"><h2>Bu Özel Site Kapatıldı</h2><p>Sebep: ${sObj.close_reason || "Sebep belirtilmedi"}</p></div>`;
      } else {
        bodyEl.innerHTML = `<iframe sandbox="allow-scripts allow-modals"></iframe>`;
        bodyEl.querySelector("iframe").srcdoc = buildRunnableHtml(sObj);
      }
      return;
    }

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
