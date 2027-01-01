(function () {
  var SCALE = {
    10: ["1", "#6b7f8e"], 20: ["2", "#4a7fa5"], 30: ["3", "#3d9970"],
    40: ["4", "#c9a227"], 45: ["5弱", "#e67e22"], 50: ["5強", "#d35400"],
    55: ["6弱", "#c0392b"], 60: ["6強", "#922b21"], 70: ["7", "#6c1a5e"]
  };
  var TSUNAMI = {
    None: null, Unknown: null,
    Checking: "津波の有無を調査中",
    NonEffective: "若干の海面変動（津波予報）",
    Watch: "津波注意報",
    Warning: "津波警報"
  };
  var map = L.map("map", { zoomControl: true }).setView([37.5, 138.5], 5);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 18
  }).addTo(map);
  var layer = L.layerGroup().addTo(map);
  var markers = {};
  var listEl = document.getElementById("eqList");
  var updatedEl = document.getElementById("updated");
  var bannerEl = document.getElementById("tsunamiBanner");
  var eewEl = document.getElementById("eewBanner");
  var tsunamiBox = document.getElementById("tsunamiBox");
  var tsunamiList = document.getElementById("tsunamiList");
  var selectedId = null;
  var lastFetch = null;
  function tickAge() {
    if (!lastFetch) { updatedEl.textContent = "読み込み中…"; return; }
    var d = new Date(lastFetch);
    var hh = String(d.getHours()).padStart(2, "0");
    var mm = String(d.getMinutes()).padStart(2, "0");
    var ss = String(d.getSeconds()).padStart(2, "0");
    updatedEl.textContent = hh + ":" + mm + ":" + ss + " の情報";
  }
  setInterval(tickAge, 250);

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function scaleInfo(v) { return SCALE[v] || ["-", "#6b7f8e"]; }
  function fmtTime(t) {
    if (!t) return "";
    var m = String(t).match(/(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})/);
    if (!m) return t;
    return Number(m[2]) + "月" + Number(m[3]) + "日 " + m[4] + ":" + m[5];
  }

  function renderQuakes(items) {
    layer.clearLayers();
    markers = {};
    listEl.innerHTML = "";
    if (!items.length) {
      listEl.innerHTML = '<p class="loading">地震情報はありません。</p>';
      return;
    }
    items.forEach(function (it, idx) {
      var eq = it.earthquake || {};
      var hypo = eq.hypocenter || {};
      var sc = scaleInfo(eq.maxScale);
      var tsunami = TSUNAMI[eq.domesticTsunami];
      var card = document.createElement("button");
      card.type = "button";
      card.className = "eq-card" + (it.id === selectedId ? " selected" : "");
      var points = (it.points || []).slice().sort(function (a, b) { return b.scale - a.scale; }).slice(0, 6);
      var pointsHtml = points.length
        ? '<div class="eq-points">' + points.map(function (p) {
            return esc(p.pref) + esc(p.addr) + " 震度" + scaleInfo(p.scale)[0];
          }).join("／") + "</div>"
        : "";
      card.innerHTML =
        '<div class="eq-top"><div class="scale-badge" style="background:' + sc[1] + '"><small>最大震度</small>' + sc[0] + "</div>" +
        '<div><div class="eq-place">' + esc(hypo.name || "震源不明") + "</div>" +
        '<div class="eq-time">' + fmtTime(eq.time) + " 発生</div></div></div>" +
        '<div class="eq-meta">' +
        (hypo.magnitude > 0 ? "<span>M" + hypo.magnitude + "</span>" : "") +
        (hypo.depth >= 0 ? "<span>深さ " + (hypo.depth === 0 ? "ごく浅い" : hypo.depth + "km") + "</span>" : "") +
        (tsunami ? '<span class="warn">' + esc(tsunami) + "</span>" : "<span>津波の心配なし</span>") +
        "</div>" + pointsHtml;
      card.addEventListener("click", function () {
        selectedId = it.id;
        document.querySelectorAll(".eq-card").forEach(function (c) { c.classList.remove("selected"); });
        card.classList.add("selected");
        var mk = markers[it.id];
        if (mk) { map.flyTo(mk.getLatLng(), Math.max(map.getZoom(), 7)); }
        showDetail(it);
      });
      listEl.appendChild(card);

      if (hypo.latitude && hypo.longitude && hypo.latitude !== -200) {
        var radius = 8 + (eq.maxScale || 10) / 4;
        var mk = L.circleMarker([hypo.latitude, hypo.longitude], {
          radius: radius, color: "#fff", weight: 2, fillColor: sc[1], fillOpacity: 0.85
        });
        mk.addTo(layer);
        markers[it.id] = mk;
      }
    });
  }

  var detailOverlay = document.getElementById("detailOverlay");
  var detailBody = document.getElementById("detailBody");
  document.getElementById("detailClose").addEventListener("click", function () { detailOverlay.hidden = true; });
  detailOverlay.addEventListener("click", function (e) { if (e.target === detailOverlay) detailOverlay.hidden = true; });
  function showDetail(it) {
    var eq = it.earthquake || {};
    var hypo = eq.hypocenter || {};
    var sc = scaleInfo(eq.maxScale);
    var tsunami = TSUNAMI[eq.domesticTsunami] || "津波の心配なし";
    var byScale = {};
    (it.points || []).forEach(function (p) {
      (byScale[p.scale] = byScale[p.scale] || []).push(p.pref + p.addr);
    });
    var scales = Object.keys(byScale).map(Number).sort(function (x, y) { return y - x; });
    var pointsHtml = scales.length ? scales.map(function (v) {
      var info = scaleInfo(v);
      return '<div><span class="sc" style="background:' + info[1] + '">震度' + info[0] + "</span>" +
        byScale[v].map(esc).join("、") + "</div>";
    }).join("") : "<div>観測点情報なし</div>";
    var comment = it.comments && it.comments.freeFormComment ? esc(it.comments.freeFormComment) : "";
    detailBody.innerHTML =
      '<div class="detail-kicker">EARTHQUAKE INFORMATION</div>' +
      '<div class="detail-title">' + esc(hypo.name || "震源不明") + "</div>" +
      '<div class="detail-time">' + fmtTime(eq.time) + " 発生</div>" +
      '<div class="detail-grid">' +
      '<div class="detail-cell"><small>最大震度</small><strong>' + sc[0] + "</strong></div>" +
      '<div class="detail-cell"><small>マグニチュード</small><strong>' + (hypo.magnitude > 0 ? "M" + hypo.magnitude : "不明") + "</strong></div>" +
      '<div class="detail-cell"><small>震源の深さ</small><strong>' + (hypo.depth >= 0 ? (hypo.depth === 0 ? "ごく浅い" : hypo.depth + "km") : "不明") + "</strong></div>" +
      '<div class="detail-cell"><small>津波</small><strong>' + esc(tsunami) + "</strong></div>" +
      '<div class="detail-cell"><small>震源位置</small><strong>' + (hypo.latitude && hypo.latitude !== -200 ? hypo.latitude + ", " + hypo.longitude : "不明") + "</strong></div>" +
      '<div class="detail-cell"><small>発表</small><strong>' + esc((it.issue && it.issue.source) || "気象庁") + "</strong></div>" +
      "</div>" +
      '<div class="detail-sec"><h3>各地の震度</h3><div class="detail-points">' + pointsHtml + "</div></div>" +
      (comment ? '<div class="detail-sec"><h3>コメント</h3><div class="detail-points">' + comment + "</div></div>" : "") +
      '<button id="detailMapBtn" class="detail-map-btn" type="button">震度の地図を見る</button>' +
      '<p class="detail-note">データ：P2P地震情報（気象庁発表）。正式な情報は気象庁・自治体の発表を確認してください。</p>';
    detailOverlay.hidden = false;
    document.getElementById("detailMapBtn").addEventListener("click", function () {
      detailOverlay.hidden = true;
      showScaleMap(it);
    });
  }
  var geoCache = {};
  function geocode(q) {
    if (geoCache[q]) return Promise.resolve(geoCache[q]);
    return fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q))
      .then(function (r) { return r.json(); })
      .then(function (res) {
        var v = res && res[0] ? [parseFloat(res[0].lat), parseFloat(res[0].lon)] : null;
        geoCache[q] = v;
        return v;
      }).catch(function () { return null; });
  }
  function showScaleMap(it) {
    var eq = it.earthquake || {};
    var hypo = eq.hypocenter || {};
    layer.clearLayers();
    markers = {};
    var bounds = [];
    if (hypo.latitude && hypo.latitude !== -200) {
      var sc = scaleInfo(eq.maxScale);
      L.circleMarker([hypo.latitude, hypo.longitude], {
        radius: 14, color: "#fff", weight: 3, fillColor: sc[1], fillOpacity: 0.9
      }).addTo(layer);
      bounds.push([hypo.latitude, hypo.longitude]);
    }
    var points = (it.points || []).slice(0, 40);
    var chain = Promise.resolve();
    points.forEach(function (p) {
      chain = chain.then(function () {
        return geocode(p.pref + p.addr).then(function (latlng) {
          if (!latlng) return;
          var info = scaleInfo(p.scale);
          L.marker(latlng, {
            icon: L.divIcon({
              className: "scale-pin",
              html: '<span style="background:' + info[1] + '">' + info[0] + "</span>",
              iconSize: [30, 30], iconAnchor: [15, 15]
            })
          }).addTo(layer);
          bounds.push(latlng);
          if (bounds.length > 1) map.fitBounds(bounds, { padding: [30, 30] });
        });
      });
    });
    if (bounds.length) map.flyTo(bounds[0], Math.max(map.getZoom(), 7));
  }

  function renderTsunami(items, quakes) {
    var warnings = [];
    (items || []).forEach(function (it) {
      (it.areas || []).forEach(function (a) {
        if (a.grade && a.grade !== "Unknown") {
          warnings.push({ name: a.name, grade: a.grade, time: it.issue && it.issue.time });
        }
      });
    });
    var gradeLabel = { Watch: "津波注意報", Warning: "津波警報", MajorWarning: "大津波警報" };
    var active = warnings.filter(function (w) { return gradeLabel[w.grade]; });
    var quakeWarn = (quakes || []).some(function (q) {
      var t = q.earthquake && q.earthquake.domesticTsunami;
      return t === "Watch" || t === "Warning";
    });
    if (active.length) {
      bannerEl.hidden = false;
      bannerEl.textContent = "⚠ " + active.map(function (w) { return w.name + "に" + gradeLabel[w.grade]; }).join("、") + "が発表されています";
      tsunamiBox.hidden = false;
      tsunamiList.innerHTML = active.map(function (w) {
        return '<div class="tsunami-item"><strong>' + esc(w.name) + "</strong>：" + gradeLabel[w.grade] +
          (w.time ? "<br><small>" + fmtTime(w.time) + " 発表</small>" : "") + "</div>";
      }).join("");
    } else if (quakeWarn) {
      bannerEl.hidden = false;
      bannerEl.textContent = "⚠ 津波注意報・警報が発表されています。海岸から離れてください";
      tsunamiBox.hidden = true;
    } else {
      bannerEl.hidden = true;
      tsunamiBox.hidden = true;
    }
  }

  function renderEEW(items) {
    var now = Date.now();
    var active = (items || []).filter(function (it) {
      if (it.cancelled) return false;
      var t = it.issue && it.issue.time ? new Date(it.issue.time.replace(/\//g, "-")).getTime() : 0;
      return now - t < 3 * 60 * 1000;
    })[0];
    if (!active) { eewEl.hidden = true; return; }
    var eq = active.earthquake || {};
    var hypo = eq.hypocenter || {};
    var maxTo = Math.max.apply(null, (active.areas || []).map(function (x) { return x.scaleTo || 0; }).concat([0]));
    eewEl.hidden = false;
    eewEl.textContent = "⚠ 緊急地震速報：" + (hypo.name || "震源不明") +
      (hypo.magnitude > 0 ? " M" + hypo.magnitude : "") +
      (maxTo ? "／予想最大震度 " + scaleInfo(maxTo)[0] : "") +
      "　強い揺れに警戒してください";
  }

  function load() {
    var q = fetch("https://api.p2pquake.net/v2/history?codes=551&limit=20").then(function (r) { return r.json(); });
    var t = fetch("https://api.p2pquake.net/v2/history?codes=552&limit=5").then(function (r) { return r.json(); }).catch(function () { return []; });
    var e = fetch("https://api.p2pquake.net/v2/history?codes=556&limit=3").then(function (r) { return r.json(); }).catch(function () { return []; });
    Promise.all([q, t, e]).then(function (res) {
      renderQuakes(res[0]);
      renderTsunami(res[1], res[0]);
      renderEEW(res[2]);
      lastFetch = Date.now();
      tickAge();
    }).catch(function () {
      listEl.innerHTML = '<p class="loading">情報を取得できませんでした。少し待って再読み込みしてください。</p>';
    });
  }
  document.getElementById("refreshBtn").addEventListener("click", load);
  (function () {
    var divider = document.getElementById("divider");
    var mapEl = document.getElementById("map");
    var sideEl = document.getElementById("sidebar");
    var mainEl = document.querySelector("main");
    var dragging = false;
    function apply(clientX, clientY) {
      var rect = mainEl.getBoundingClientRect();
      if (window.innerWidth <= 760) {
        var h = Math.min(Math.max(clientY - rect.top, 140), rect.height - 140);
        mapEl.style.flex = "0 0 " + h + "px";
        sideEl.style.flex = "1 1 auto";
      } else {
        var w = Math.min(Math.max(rect.right - clientX, 220), rect.width - 260);
        sideEl.style.flex = "0 0 " + w + "px";
        sideEl.style.width = w + "px";
      }
      map.invalidateSize();
    }
    divider.addEventListener("pointerdown", function (e) {
      dragging = true;
      divider.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    divider.addEventListener("pointermove", function (e) {
      if (dragging) apply(e.clientX, e.clientY);
    });
    divider.addEventListener("pointerup", function () { dragging = false; map.invalidateSize(); });
    divider.addEventListener("pointercancel", function () { dragging = false; });
  })();
  load();
  setInterval(load, 1000);
})();
