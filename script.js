import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, get, set, update, remove, onValue, runTransaction }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyC-P2-H4njaN_I6s8d5HdvSH6pQZ5J08f4",
  authDomain: "coup-game-d3c28.firebaseapp.com",
  databaseURL: "https://coup-game-d3c28-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "coup-game-d3c28",
  storageBucket: "coup-game-d3c28.firebasestorage.app",
  messagingSenderId: "357633553675",
  appId: "1:357633553675:web:8d0537a937636943b55e0e",
  measurementId: "G-40JTG36XE8"
};

const $ = id => document.getElementById(id);
const baoLoi = chu => $("loi").textContent = chu;

let db;
try {
  db = getDatabase(initializeApp(firebaseConfig));
} catch (e) {
  baoLoi("Chưa dán đúng cấu hình Firebase (xem đầu phần script).");
}

// Mỗi tab là một người chơi, tải lại trang vẫn giữ chỗ
let toi = sessionStorage.getItem("id") || Math.random().toString(36).slice(2, 10);
sessionStorage.setItem("id", toi);

let maHienTai = null;
let ngungNghe = null;

const maTuLink = new URLSearchParams(location.search).get("room");
if (maTuLink) $("ma").value = maTuLink;

function layTen() {
  const ten = $("ten").value.trim();
  if (!ten) baoLoi("Bạn nhập tên trước nhé.");
  return ten;
}

function taoMa() {
  const chu = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 5 }, () => chu[Math.floor(Math.random() * chu.length)]).join("");
}

async function taoPhong() {
  const ten = layTen();
  if (!ten) return;
  const ma = taoMa();
  await set(ref(db, "rooms/" + ma), {
    status: "waiting",
    players: { [toi]: { name: ten, joinedAt: Date.now() } }
  });
  moPhong(ma);
}

async function vaoPhong() {
  const ten = layTen();
  if (!ten) return;
  const ma = $("ma").value.trim().toUpperCase();
  if (!/^[A-Z0-9]{5}$/.test(ma)) return baoLoi("Mã phòng gồm 5 chữ hoặc số.");
  const phongRef = ref(db, "rooms/" + ma);
  if (!(await get(phongRef)).exists()) return baoLoi("Không tìm thấy phòng này.");

    const ds = (await get(phongRef)).val().players || {};
  const choCu = Object.keys(ds).find(id => ds[id].name.toLowerCase() === ten.toLowerCase());
  if (choCu) {
    toi = choCu;
    sessionStorage.setItem("id", toi);
    return moPhong(ma);
  }

  const kq = await runTransaction(phongRef, phong => {
    if (!phong) return phong;
    phong.players = phong.players || {};
    if (!phong.players[toi]) {
      if (phong.status !== "waiting" || Object.keys(phong.players).length >= 6) return;
      phong.players[toi] = { name: ten, joinedAt: Date.now() };
    }
    return phong;
  });
  if (!kq.committed || !kq.snapshot.exists()) return baoLoi("Phòng đã đủ người hoặc đang chơi.");
  moPhong(ma);
}

function moPhong(ma) {
  maHienTai = ma;
  sessionStorage.setItem("phong", ma);
  baoLoi("");
  $("sanh").hidden = true;
  $("phong").hidden = false;
  $("maPhong").textContent = ma;

  ngungNghe = onValue(ref(db, "rooms/" + ma), snap => {
    const phong = snap.val();
    if (!phong || !phong.players) return;
    const ds = Object.entries(phong.players).sort((a, b) => a[1].joinedAt - b[1].joinedAt);
    $("dsNguoi").replaceChildren(...ds.map(([id, p]) => {
      const li = document.createElement("li");
      li.textContent = p.name + (id === toi ? " (bạn)" : "");
      return li;
    }));
    const chuPhong = ds[0][0] === toi;
    const dangChoi = phong.status === "playing";
    $("batDau").hidden = !chuPhong || dangChoi;
    $("batDau").disabled = ds.length < 2;
    $("trangThai").textContent = dangChoi
      ? "Đã bắt đầu!"
      : ds.length + "/6 người. " + (ds.length < 2 ? "Chờ thêm người…" : "Chờ chủ phòng bấm bắt đầu.");
    veBan(phong);
  });
}

async function roiPhong() {
  if (!$("ban").hidden && !confirm("Bạn chắc chắn muốn rời ván?")) return;
  ngungNghe?.();
  const phongRef = ref(db, "rooms/" + maHienTai);
  if ((await get(phongRef)).val()?.status === "waiting") {
    await remove(ref(db, `rooms/${maHienTai}/players/${toi}`));
  }
  sessionStorage.removeItem("phong");
  $("phong").hidden = true;
  $("sanh").hidden = false;
}

const phongCu = sessionStorage.getItem("phong");
if (phongCu && db) {
  get(ref(db, `rooms/${phongCu}/players/${toi}`))
    .then(s => { if (s.exists()) moPhong(phongCu); });
}

const chay = viec => () => viec().catch(e => baoLoi("Lỗi: " + e.message));
$("tao").onclick = chay(taoPhong);
$("vao").onclick = chay(vaoPhong);
$("roi").onclick = chay(roiPhong);
async function chiaBai() {
  const snap = await get(ref(db, "rooms/" + maHienTai + "/players"));
  const order = Object.entries(snap.val())
    .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
    .map(([id]) => id);

  const deck = ["Công tước", "Sát thủ", "Đội trưởng", "Đại sứ", "Nữ bá tước"]
    .flatMap(v => [v, v, v]);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  const hands = {}, coins = {};
  order.forEach((id, i) => {
    hands[id] = [deck.pop(), deck.pop()];
    coins[id] = order.length === 2 && i === 0 ? 1 : 2;
  });

  await update(ref(db, "rooms/" + maHienTai), {
    status: "playing",
    game: { order, turn: 0, deck, hands, coins }
  });
}

const the = (tag, chu) => {
  const el = document.createElement(tag);
  el.textContent = chu;
  return el;
};
const bai = (g, id) => g.hands?.[id] || [];
const conSong = g => g.order.filter(id => bai(g, id).length);

const VIEC = {
  vienTro:  { ten: "Viện trợ", chan: ["Công tước"] },
  thue:     { ten: "Thu thuế", vai: "Công tước" },
  amSat:    { ten: "Ám sát", vai: "Sát thủ", gia: 3, muc: true, chan: ["Nữ bá tước"] },
  cuop:     { ten: "Cướp", vai: "Đội trưởng", muc: true, chan: ["Đội trưởng", "Đại sứ"] },
  doiBai:   { ten: "Đổi bài", vai: "Đại sứ" },
  daoChinh: { ten: "Đảo chính", gia: 7, muc: true }
};

function xao(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
}
function quaLuot(g) {
  do g.turn = (g.turn + 1) % g.order.length;
  while (!bai(g, g.order[g.turn]).length);
}
function ketThuc(g) {
  g.action = null;
  if (conSong(g).length > 1) quaLuot(g);
}
function boLa(g, id, i) {
  g.lat = [...(g.lat || []), ...g.hands[id].splice(i, 1)];
}
function matBai(g, id, roi) {
  if (bai(g, id).length > 1) { g.lose = { id, roi }; return; }
  if (bai(g, id).length) boLa(g, id, 0);
  tiep(g, roi);
}
function tiep(g, roi) {
  const a = g.action;
  if (conSong(g).length < 2) g.action = null;
  else if (roi === "ketThuc") ketThuc(g);
  else if (roi === "sauLatTay" && VIEC[a.type].chan && bai(g, a.target).length) {
    a.step = "cho"; a.chiChan = true; a.passed = null;
  } else thucHien(g);
}
function thucHien(g) {
  const a = g.action;
  if (a.type === "amSat" || a.type === "daoChinh") return matBai(g, a.target, "ketThuc");
  if (a.type === "doiBai") {
    g.hands[a.actor].push(g.deck.pop(), g.deck.pop());
    a.step = "doi"; a.con = 2;
    return;
  }
  if (a.type === "vienTro") g.coins[a.actor] += 2;
  if (a.type === "thue") g.coins[a.actor] += 3;
  if (a.type === "cuop") {
    const so = Math.min(2, g.coins[a.target]);
    g.coins[a.target] -= so;
    g.coins[a.actor] += so;
  }
  ketThuc(g);
}

async function sua(viec) {
  await runTransaction(ref(db, "rooms/" + maHienTai), phong => {
    if (phong?.game) viec(phong.game);
    return phong;
  });
}
const ranh = g => !g.action && !g.lose && g.order[g.turn] === toi;

const thuNhap = () => sua(g => {
  if (!ranh(g) || g.coins[toi] >= 10) return;
  g.coins[toi]++;
  g.log = null;
  quaLuot(g);
});

const khaiBao = (type, target) => sua(g => {
  const v = VIEC[type];
  if (!ranh(g) || g.coins[toi] < (v.gia || 0)) return;
  g.coins[toi] -= v.gia || 0;
  g.log = null;
  g.action = { type, actor: toi, step: "cho" };
  if (target) g.action.target = target;
  if (type === "daoChinh") thucHien(g);
});

const choQua = () => sua(g => {
  const a = g.action;
  if (!a || g.lose) return;
  a.passed = { ...a.passed, [toi]: true };
  const chu = a.step === "chan" ? a.blocker : a.actor;
  const can = a.chiChan && a.step === "cho" ? [a.target] : conSong(g).filter(id => id !== chu);
  if (!can.every(id => a.passed[id])) return;
  if (a.step === "chan") ketThuc(g); else thucHien(g);
});

const chan = vai => sua(g => {
  const a = g.action;
  if (!a || g.lose || a.step !== "cho") return;
  a.step = "chan"; a.blocker = toi; a.blockVai = vai; a.passed = null;
});

const latTay = () => sua(g => {
  const a = g.action;
  if (!a || g.lose || a.step === "doi") return;
  const laChan = a.step === "chan";
  const biNghi = laChan ? a.blocker : a.actor;
  const vai = laChan ? a.blockVai : VIEC[a.type].vai;
  const i = bai(g, biNghi).indexOf(vai);
  if (i >= 0) {
    g.log = "Nói thật! Người nghi mất 1 lá.";
    g.deck.push(...g.hands[biNghi].splice(i, 1));
    xao(g.deck);
    g.hands[biNghi].push(g.deck.pop());
    matBai(g, toi, laChan ? "ketThuc" : "sauLatTay");
  } else {
    g.log = "Bắt được nói dối!";
    if (!laChan) g.coins[a.actor] += VIEC[a.type].gia || 0;
    matBai(g, biNghi, laChan ? "thucHien" : "ketThuc");
  }
});

const chonLa = i => sua(g => {
  if (g.lose?.id === toi) {
    const roi = g.lose.roi;
    g.lose = null;
    boLa(g, toi, i);
    tiep(g, roi);
  } else if (g.action?.step === "doi" && g.action.actor === toi) {
    g.deck.push(...g.hands[toi].splice(i, 1));
    xao(g.deck);
    if (--g.action.con === 0) ketThuc(g);
  }
});

let chonMuc = null;

function baiUp(so) {
  const hop = the("span", so ? "" : "💀 Loại");
  hop.className = "bai-up";
  for (let i = 0; i < so; i++) hop.append(the("i", ""));
  return hop;
}

const ANH = { "Công tước":"congtuoc", "Sát thủ":"satthu", "Đội trưởng":"doitruong",
              "Đại sứ":"daisu", "Nữ bá tước":"nubatuoc" };

function laGiua(vai, chuThich) {
  const la = the("div", "");
  la.className = "la-giua";
  const hinh = the("div", vai ? "" : "💰");
  hinh.className = "hinh";
  if (vai) hinh.style.background = `url(images/${ANH[vai]}.png) center/contain no-repeat`;
  la.append(hinh, the("b", chuThich));
  return la;
}

function veSanKhau(g) {
  const a = g.action;
  if (!a || conSong(g).length < 2) return;
  const ban = $("dsNguoi");
  ban.classList.toggle("bi-chan", a.step === "chan");

  const san = the("div", "");
  san.className = "san-khau";
  san.append(laGiua(VIEC[a.type].vai, VIEC[a.type].ten));
  if (a.step === "chan") san.append(laGiua(a.blockVai, "🛡 Chặn"));
  ban.append(san);

  if (!a.target) return;
  const dich = ban.querySelectorAll("li")[g.order.indexOf(a.target)];
  const x = ban.clientWidth / 2, y = ban.clientHeight * 0.42;
  const dx = dich.offsetLeft - x, dy = dich.offsetTop - y;
  const ten = the("div", "");
  ten.className = "mui-ten";
  ten.style.left = x + "px";
  ten.style.top = y + "px";
  ten.style.width = Math.max(Math.hypot(dx, dy) - 55, 80) + "px";
  ten.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  ban.append(ten);
}

function veBan(phong) {
  const g = phong.game;
  $("ban").hidden = !g;
  if (!g) $("baiToi").replaceChildren();
  $("dsNguoi").classList.toggle("ban-tron", !!g);
  if (!g) return;

  const ten = id => phong.players[id]?.name || "Đã rời";
  const luot = g.order[g.turn];
  const song = conSong(g);
  const thang = song.length === 1 ? song[0] : null;
  const a = g.action;
  const toiSong = bai(g, toi).length > 0;
    if (g.action || g.lose || luot !== toi) chonMuc = null;

  let chu = luot === toi ? "Đến lượt bạn!" : "Lượt của " + ten(luot);
  if (a) {
    chu = ten(a.actor) + ": " + VIEC[a.type].ten + (a.target ? " → " + ten(a.target) : "");
    if (a.step === "chan") chu += ". " + ten(a.blocker) + " chặn bằng " + a.blockVai;
    if (a.step === "doi") chu += a.actor === toi ? ". Bấm 2 lá muốn trả lại." : "";
  }
  if (g.lose) chu = g.lose.id === toi ? "Bấm vào lá bạn muốn bỏ." : "Chờ " + ten(g.lose.id) + " bỏ bài…";
  if (thang) chu = "🏆 " + ten(thang) + " thắng!";
  if (chonMuc) chu = "Bấm vào người bạn muốn " + VIEC[chonMuc].ten.toLowerCase() + ".";
  $("trangThai").textContent = chu;
  $("nhatKy").textContent = (g.log || "") + (g.lat ? " Đã lật: " + g.lat.join(", ") : "");

  const n = g.order.length;
  const viTriToi = g.order.indexOf(toi);
  $("dsNguoi").replaceChildren(...g.order.map((id, i) => {
    const goc = Math.PI / 2 + 2 * Math.PI * (i - viTriToi) / n;
    const li = the("li", "");
    li.style.left = 50 + 50 * Math.cos(goc) + "%";
    li.style.top = 50 + 50 * Math.sin(goc) + "%";
    if (id === toi) li.style.top = "76%";
    li.classList.toggle("dang-luot", !thang && id === (g.lose?.id || luot));
        if (chonMuc && id !== toi && bai(g, id).length) {
      li.classList.add("chon-duoc");
      li.onclick = chay(async () => {
        const type = chonMuc;
        chonMuc = null;
        await khaiBao(type, id);
      });
    }
    li.append(
      the("strong", id === toi ? "Bạn" : ten(id)),
      the("small", "🪙 " + g.coins[id]),
      id === toi && bai(g, id).length ? "" : baiUp(bai(g, id).length)
    );
    return li;
  }));

  const mau = { "Công tước":"#6b3fa0", "Sát thủ":"#222", "Đội trưởng":"#1f5fa8",
                "Đại sứ":"#2f7d32", "Nữ bá tước":"#b83b4b" };
  $("baiToi").replaceChildren(...bai(g, toi).map((vai, i) => {
    const li = the("li", vai);
        const anh = { "Công tước":"congtuoc", "Sát thủ":"satthu", "Đội trưởng":"doitruong",
                  "Đại sứ":"daisu", "Nữ bá tước":"nubatuoc" };
    li.style.background = `url(images/${anh[vai]}.png) center/cover, ${mau[vai]}`;
    li.onclick = chay(() => chonLa(i));
    return li;
  }));

  const ds = [];
  const nut = (nhan, viec) => {
    const b = the("button", nhan);
    b.onclick = chay(viec);
    ds.push(b);
  };
  if (!thang && !g.lose && toiSong) {
    if (!a && luot === toi) {
      const xu = g.coins[toi];
      if (xu < 10) nut("Thu nhập (+1)", thuNhap);
      for (const [type, v] of Object.entries(VIEC)) {
        if (xu < (v.gia || 0) || (xu >= 10 && type !== "daoChinh")) continue;
        const nhan = v.ten + (v.vai ? " (" + v.vai + ")" : "");
                if (!v.muc) nut(nhan, () => khaiBao(type));
        else nut(chonMuc === type ? "✖ Hủy " + v.ten : nhan, async () => {
          chonMuc = chonMuc === type ? null : type;
          veBan(phong);
        });
      }
    } else if (a && a.step !== "doi" && !a.passed?.[toi]) {
      const v = VIEC[a.type];
      const chu = a.step === "chan" ? a.blocker : a.actor;
      if (toi !== chu && !(a.chiChan && a.step === "cho" && toi !== a.target)) {
        if (a.step === "chan" || (v.vai && !a.chiChan)) nut("Tôi không tin!", latTay);
        if (a.step === "cho" && v.chan && (!v.muc || a.target === toi))
          v.chan.forEach(vai => nut("Chặn (" + vai + ")", () => chan(vai)));
        nut("Cho qua", choQua);
      }
    }
  }
  $("nut").replaceChildren(...ds);
  veSanKhau(g);

  const chuPhong = Object.entries(phong.players)
    .sort((x, y) => x[1].joinedAt - y[1].joinedAt)[0][0] === toi;
  $("batDau").hidden = !(thang && chuPhong);
}

$("batDau").onclick = chay(chiaBai);
$("chep").onclick = chay(async () => {
  await navigator.clipboard.writeText(location.origin + location.pathname + "?room=" + maHienTai);
  $("chep").textContent = "Đã chép link";
});
$("dsNguoi").after($("baiToi"));