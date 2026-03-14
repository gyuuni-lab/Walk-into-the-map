// ===============================
// 1) 지도 생성
// ===============================
var map = L.map('map', {
    zoomControl: false   // 화면 간섭 줄이기
}).setView([37.5665, 126.9780], 15);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19
}).addTo(map);


// ===============================
// 2) 상태 변수들
// ===============================
let drawingMode = true;
let eraserMode = false;
let deleteMode = false;

let isDrawing = false;
let currentPolyline = null;
let drawnLines = [];

let undoStack = [];

// 지우개 반경(px)
let eraserSize = 25;

let deleteBox = null;
let deleteStart = null;


// ===============================
// 3) 저장된 선 불러오기
// ===============================
function loadLines() {
    const saved = JSON.parse(localStorage.getItem("savedLines")) || [];
    saved.forEach(line => {
        const poly = L.polyline(line, {
            color: document.getElementById("lineColor").value,
            weight: Number(document.getElementById("lineWidth").value)
        }).addTo(map);
        drawnLines.push(poly);
    });
}
loadLines();

function saveLines() {
    const data = drawnLines.map(poly => poly.getLatLngs());
    localStorage.setItem("savedLines", JSON.stringify(data));
}


// ===============================
// 4) 좌표 가져오기 (PC+모바일 통합)
// ===============================
function getLatLng(ev) {
    if (ev.latlng) return ev.latlng; // PC
    return map.mouseEventToLatLng(ev); // Mobile
}


// ===============================
// 5) 선 그리기
// ===============================
function startDrawing(ev) {
    if (!drawingMode || eraserMode || deleteMode) return;

    isDrawing = true;
    map.dragging.disable();

    const color = document.getElementById("lineColor").value;
    const width = Number(document.getElementById("lineWidth").value);

    currentPolyline = L.polyline([], { color, weight: width }).addTo(map);
    drawnLines.push(currentPolyline);

    addPoint(ev);
}

function addPoint(ev) {
    if (!isDrawing || !currentPolyline) return;

    const latlng = getLatLng(ev);
    currentPolyline.addLatLng(latlng);
}

function stopDrawing() {
    if (!isDrawing) return;

    isDrawing = false;
    map.dragging.enable();
    saveLines();
}


// ===============================
// 6) 지우개 기능
// ===============================
function eraseAt(ev) {
    if (!eraserMode) return;

    const pos = getLatLng(ev);
    const size = eraserSize;

    drawnLines.forEach((poly, index) => {
        const pts = poly.getLatLngs();

        const filtered = pts.filter(p => {
            const dist = map.latLngToContainerPoint(p)
                .distanceTo(map.latLngToContainerPoint(pos));
            return dist > size;
        });

        if (filtered.length < 2) {
            map.removeLayer(poly);
            drawnLines.splice(index, 1);
        } else {
            poly.setLatLngs(filtered);
        }
    });

    saveLines();
}


// ===============================
// 7) 영역 삭제 (드래그 박스)
// ===============================
function startDelete(ev) {
    if (!deleteMode) return;

    deleteStart = ev.latlng;
    if (deleteBox) map.removeLayer(deleteBox);
}

function moveDelete(ev) {
    if (!deleteMode || !deleteStart) return;

    if (deleteBox) map.removeLayer(deleteBox);

    deleteBox = L.rectangle([deleteStart, ev.latlng], {
        color: "red",
        weight: 2,
        fillOpacity: 0.1
    }).addTo(map);
}

function endDelete(ev) {
    if (!deleteMode || !deleteStart) return;

    const bounds = L.latLngBounds(deleteStart, ev.latlng);

    drawnLines = drawnLines.filter(poly => {
        const points = poly.getLatLngs();
        const hit = points.some(p => bounds.contains(p));

        if (hit) map.removeLayer(poly);
        return !hit;
    });

    saveLines();

    if (deleteBox) map.removeLayer(deleteBox);
    deleteBox = null;
    deleteStart = null;
}


// ===============================
// 8) Undo 기능
// ===============================
document.getElementById("undoBtn").onclick = function () {
    if (drawnLines.length === 0) return;

    const last = drawnLines.pop();
    map.removeLayer(last);

    saveLines();
};


// ===============================
// 9) 버튼 이벤트 (토글 색 변경 포함)
// ===============================
function toggleMode(buttonId, modeVariableName) {
    const btn = document.getElementById(buttonId);
    const current = !window[modeVariableName];

    window[modeVariableName] = current;

    if (current) {
        btn.classList.remove("off");
        btn.classList.add("on");
    } else {
        btn.classList.remove("on");
        btn.classList.add("off");
    }
}

// 그리기
document.getElementById("drawToggleBtn").onclick = function () {
    toggleMode("drawToggleBtn", "drawingMode");
    if (drawingMode) {
        eraserMode = deleteMode = false;
        document.getElementById("eraserBtn").classList.add("off");
        document.getElementById("deleteBtn").classList.add("off");
    }
};

// 지우개
document.getElementById("eraserBtn").onclick = function () {
    toggleMode("eraserBtn", "eraserMode");
    if (eraserMode) {
        drawingMode = deleteMode = false;
        document.getElementById("drawToggleBtn").classList.add("off");
        document.getElementById("deleteBtn").classList.add("off");
    }
};

// 영역 삭제
document.getElementById("deleteBtn").onclick = function () {
    toggleMode("deleteBtn", "deleteMode");
    if (deleteMode) {
        drawingMode = eraserMode = false;
        document.getElementById("drawToggleBtn").classList.add("off");
        document.getElementById("eraserBtn").classList.add("off");
    }
};


// 지우개 크기 조절
document.getElementById("eraserSize").oninput = function () {
    eraserSize = Number(this.value);
};


// ===============================
// 10) GPS 위치 보기
// ===============================
document.getElementById("gpsBtn").onclick = function () {
    map.locate({ setView: true, maxZoom: 17 });
};

map.on("locationfound", function (ev) {
    L.circleMarker(ev.latlng, {
        radius: 8,
        color: "blue",
        fillColor: "lightblue",
        fillOpacity: 1
    }).addTo(map);
});


// ===============================
// 11) GPS 자동 이동 경로 기록
// ===============================
let autoTracking = false;
let autoTrackLine = [];
let autoTrackPolyline = null;

document.getElementById("autoTrackBtn").onclick = function () {
    toggleMode("autoTrackBtn", "autoTracking");

    if (!autoTracking) return;

    autoTrackLine = [];
    if (autoTrackPolyline) {
        map.removeLayer(autoTrackPolyline);
        autoTrackPolyline = null;
    }
};

navigator.geolocation.watchPosition(pos => {
    if (!autoTracking) return;

    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;

    autoTrackLine.push([lat, lng]);

    if (autoTrackPolyline) map.removeLayer(autoTrackPolyline);

    autoTrackPolyline = L.polyline(autoTrackLine, {
        color: "blue",
        weight: 4
    }).addTo(map);
});


// ===============================
// 12) 지도 이벤트 연결 (PC + 모바일)
// ===============================
map.on("mousedown", startDrawing);
map.on("mousemove", addPoint);
map.on("mouseup", stopDrawing);

map.on("touchstart", function (ev) {
    if (ev.touches.length === 1) startDrawing(ev.touches[0]);
});
map.on("touchmove", function (ev) {
    if (ev.touches.length === 1) {
        addPoint(ev.touches[0]);
        eraseAt(ev.touches[0]);
    }
});
map.on("touchend", stopDrawing);

// 지우개
map.on("mousemove", eraseAt);

// 삭제 박스
map.on("mousedown", startDelete);
map.on("mousemove", moveDelete);
map.on("mouseup", endDelete);