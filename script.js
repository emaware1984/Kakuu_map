/* ============================================================
   ▼▼▼ 変更するのは、基本的にこの「設定」の部分だけです ▼▼▼
   ============================================================ */

const SETTINGS = {
  // 画面の左下に出る「倍率」がこの数字以上になると地図が切り替わる
  regionStartScale: 0.8,   // 地方・州の地図に切り替わる倍率
  cityStartScale: 4,       // 都市の地図に切り替わる倍率
  maxScale: 12,            // これ以上は拡大できない

  // false にすると切り替えなし(国全体の地図だけを動かす基本版)
  useZoomSwitching: true,

  // 画像を差し替えたのに古い画像が出る時は、数字を1増やす
  imageVersion: 1,
};

/* 地図画像の一覧
   x, y          : 画像の「左上の角」を置く位置
   width, height : 地図の上で占める大きさ
   数字はすべて「最初の country.png (4000×3000) の左上を 0,0 とした座標」です。
   お絵かきアプリで country.png を開いた時の座標と同じです。          */
const MAP_IMAGES = [
  { level: "country", file: "images/country.png", x: 0,    y: 0,    width: 4000, height: 3000 },
  { level: "region",  file: "images/region.png",  x: 1200, y: 900,  width: 1600, height: 1200 },
  { level: "city",    file: "images/city.png",    x: 1900, y: 1425, width: 400,  height: 300  },
  // 画像を増やす時は、下の行の先頭の // を消して書き換える
  // { level: "city", file: "images/city2.png", x: 3130, y: 1180, width: 400, height: 300 },
];

/* 地図上のマーカー(タップすると説明が出る)
   使う時は行の先頭の // を消してください。x, y は地図の「タップ」の座標です。 */
const PLACES = [
  // { name: "首都アルカ", x: 2100, y: 1575, text: "ヴェルナ共和国の首都。" },
];

/* ============================================================
   ▲▲▲ 設定はここまで。下はプログラム本体です ▲▲▲
   ============================================================ */

const LEVELS = ["country", "region", "city"];  // 順番に意味があります

// 画面にお知らせを出す(空の文字なら消す)
function showNotice(message) {
  const notice = document.getElementById("notice");
  notice.textContent = message;
  notice.hidden = (message === "");
}

if (typeof L === "undefined") {
  showNotice("地図ライブラリを読み込めません。インターネット接続を確認してください。");
  throw new Error("Leaflet is not loaded");
}

// 座標の変換:(x, y) → Leaflet の形式
// Leaflet は上がプラスなので、y にマイナスを付けます
function toLatLng(x, y) {
  return L.latLng(-y, x);
}

// 画像の位置と大きさ → Leaflet の「範囲」
function toBounds(image) {
  return L.latLngBounds(
    toLatLng(image.x, image.y + image.height),  // 左下
    toLatLng(image.x + image.width, image.y)    // 右上
  );
}

// ----- 地図を作る -----
const map = L.map("map", {
  crs: L.CRS.Simple,           // 画像をそのまま平面の座標として扱う
  zoomControl: false,          // 標準のボタンは使わない
  attributionControl: false,
  zoomSnap: 0,                 // ピンチ操作をなめらかにする
  zoomDelta: 1,                // +−ボタン1回で2倍/半分
  wheelPxPerZoomLevel: 120,    // マウスホイールの速さ
  maxZoom: Math.log2(SETTINGS.maxScale),
  bounceAtZoomLimits: false,
  // maxBounds は指定しない(端まで動かしても中央に戻らない)
});

// 画像ごとの表示パーツを用意する
let failedFiles = [];

const overlays = MAP_IMAGES.map(function (image) {
  const url = image.file + "?v=" + SETTINGS.imageVersion;
  const layer = L.imageOverlay(url, toBounds(image), {
    zIndex: LEVELS.indexOf(image.level) + 1,  // 詳しい地図ほど上に重ねる
  });
  layer.on("error", function () {
    failedFiles.push(image.file);
    updateMap();
  });
  return { image: image, layer: layer };
});

// 最初に「国全体」とする範囲(一覧の1番目の画像)
const homeBounds = toBounds(MAP_IMAGES[0]);
let isWholeView = true;  // 国全体を表示中かどうか

// 国全体がぴったり収まる倍率を計算する
function getHomeZoom() {
  map.options.minZoom = -10;                 // 計算の間だけ制限をゆるめる
  const zoom = map.getBoundsZoom(homeBounds);
  map.options.minZoom = zoom - 1;            // 全体の半分の大きさまで縮小できる
  return zoom;
}

function showWholeMap() {
  const zoom = getHomeZoom();
  map.setView(homeBounds.getCenter(), zoom, { animate: false });
  isWholeView = true;
}

// 今の倍率から表示モードを決める
function getCurrentLevel() {
  if (!SETTINGS.useZoomSwitching) return "country";
  const scale = Math.pow(2, map.getZoom());
  // 0.0001 は計算の小さな誤差を無視するため
  if (scale >= SETTINGS.cityStartScale - 0.0001) return "city";
  if (scale >= SETTINGS.regionStartScale - 0.0001) return "region";
  return "country";
}

// ----- 倍率に合わせて地図を切り替える -----
// 画像を重ねたり外したりするだけで、地図の位置や倍率は動かしません
function updateMap() {
  const level = getCurrentLevel();
  const levelNumber = LEVELS.indexOf(level);
  let hasDetail = false;

  overlays.forEach(function (item) {
    // 今のモードより大まかな画像は、下に残しておく(空白を防ぐ)
    const visible = LEVELS.indexOf(item.image.level) <= levelNumber;
    if (visible) {
      item.layer.addTo(map);
    } else {
      item.layer.remove();
    }
    if (item.image.level === level && map.getBounds().intersects(toBounds(item.image))) {
      hasDetail = true;
    }
  });

  document.querySelectorAll(".modes span").forEach(function (span) {
    span.classList.toggle("active", span.dataset.level === level);
  });

  if (failedFiles.length > 0) {
    showNotice("画像が見つかりません: " + failedFiles.join("、"));
  } else if (!hasDetail && level !== "country") {
    showNotice("この場所の詳しい地図はまだありません");
  } else {
    showNotice("");
  }
}

// ----- 倍率と座標の表示 -----
function formatPoint(latlng) {
  return "X " + Math.round(latlng.lng) + " / Y " + Math.round(-latlng.lat);
}

function updateInfo() {
  const scale = Math.pow(2, map.getZoom());
  document.getElementById("scale-text").textContent = scale.toFixed(2) + " 倍";
  document.getElementById("center-text").textContent = formatPoint(map.getCenter());
}

// ----- 操作された時の動き(最初の表示より前に登録する) -----
map.on("zoom move", updateInfo);
map.on("zoomend moveend", updateMap);
map.on("dragstart zoomstart", function () { isWholeView = false; });

map.on("click", function (event) {
  document.getElementById("tap-text").textContent = formatPoint(event.latlng);
});

// 画面の向きや大きさが変わった時
map.on("resize", function () {
  if (isWholeView) {
    showWholeMap();
  } else {
    getHomeZoom();  // 縮小できる限界だけ計算し直す
  }
});

document.getElementById("zoom-in").addEventListener("click", function () { map.zoomIn(); });
document.getElementById("zoom-out").addEventListener("click", function () { map.zoomOut(); });
document.getElementById("zoom-home").addEventListener("click", showWholeMap);

// ----- 最初の表示 -----
showWholeMap();
updateInfo();
updateMap();

// ----- マーカー(PLACES に書いた場所) -----
PLACES.forEach(function (place) {
  L.circleMarker(toLatLng(place.x, place.y), { radius: 12, color: "#c9a45c" })
    .bindPopup("<b>" + place.name + "</b><br>" + place.text)
    .addTo(map);
});
