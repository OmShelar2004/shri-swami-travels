/**
 * Paints the Shri Swami Tours and Travels coach livery onto canvases: white body, tinted windows
 * with curtains, navy and gold swooshes with a snowy mountain at the rear, the sun-and-mountain
 * emblem, the services icon row, and matching front and rear faces.
 * All positions are in metres along the coach (x = 0 at the rear, y = 0 at road level).
 */

export const LIVERY = { navy: "#0b2350", deepNavy: "#071733", gold: "#f6b21c", lightGold: "#fcd34d" };

/** Pixels per metre on every livery canvas. */
const S = 200;
/** Area each side canvas covers, in metres. */
export const SIDE_SIZE = { width: 12.1, height: 3.45 };
/** Front and rear canvases cover the full width, from just above the road to the roof line. */
export const END_SIZE = { width: 2.5, bottom: 0.42, top: 3.22 };

const SERIF = `Georgia, "Times New Roman", serif`;

function createCanvas(widthMetres: number, heightMetres: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(widthMetres * S);
  canvas.height = Math.round(heightMetres * S);
  return canvas;
}

function roundedRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Round emblem: golden sun behind navy snow-capped peaks, with a white road winding in. Sizes in px. */
function drawEmblem(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, onDark = false) {
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = onDark ? "#0e1a2b" : "#ffffff";
  g.fill();
  g.clip();
  const sun = g.createLinearGradient(cx, cy - r, cx, cy + r * 0.3);
  sun.addColorStop(0, LIVERY.lightGold);
  sun.addColorStop(1, "#f59e0b");
  g.fillStyle = sun;
  g.beginPath();
  g.arc(cx, cy + r * 0.05, r * 0.92, Math.PI, 0);
  g.fill();
  g.fillStyle = LIVERY.navy;
  g.beginPath();
  g.moveTo(cx - r, cy + r * 0.2);
  g.lineTo(cx - r * 0.42, cy - r * 0.32);
  g.lineTo(cx - r * 0.18, cy - r * 0.08);
  g.lineTo(cx + r * 0.18, cy - r * 0.62);
  g.lineTo(cx + r * 0.62, cy - r * 0.05);
  g.lineTo(cx + r, cy + r * 0.15);
  g.lineTo(cx + r, cy + r);
  g.lineTo(cx - r, cy + r);
  g.closePath();
  g.fill();
  g.fillStyle = "#ffffff";
  for (const [px, py, s] of [[0.18, -0.62, 0.22], [-0.42, -0.32, 0.15]]) {
    g.beginPath();
    g.moveTo(cx + r * px, cy + r * py);
    g.lineTo(cx + r * (px + s * 0.9), cy + r * (py + s));
    g.lineTo(cx + r * (px + s * 0.25), cy + r * (py + s * 0.7));
    g.lineTo(cx + r * px, cy + r * (py + s * 1.05));
    g.lineTo(cx + r * (px - s * 0.3), cy + r * (py + s * 0.75));
    g.lineTo(cx + r * (px - s * 0.85), cy + r * (py + s));
    g.closePath();
    g.fill();
  }
  // Road sweeping in from the bottom.
  g.beginPath();
  g.moveTo(cx - r * 0.35, cy + r);
  g.quadraticCurveTo(cx + r * 0.55, cy + r * 0.6, cx + r * 0.05, cy + r * 0.12);
  g.quadraticCurveTo(cx + r * 0.32, cy + r * 0.62, cx - r * 0.02, cy + r);
  g.closePath();
  g.fill();
  g.restore();
  // Navy swoosh hugging the bottom left of the badge.
  g.fillStyle = LIVERY.navy;
  g.beginPath();
  g.moveTo(cx - r * 1.12, cy + r * 0.25);
  g.quadraticCurveTo(cx - r * 1.0, cy + r * 1.15, cx + r * 0.2, cy + r * 1.08);
  g.quadraticCurveTo(cx - r * 0.75, cy + r * 0.92, cx - r * 1.12, cy + r * 0.25);
  g.fill();
}

/** "Shri Swami" in bold italic with a gold underline swoosh and "Tours and Travels" beneath. */
function drawWordmark(g: CanvasRenderingContext2D, left: number, baseline: number, size: number, color: string, align: CanvasTextAlign = "left") {
  g.save();
  g.textAlign = align;
  g.textBaseline = "alphabetic";
  g.fillStyle = color;
  g.font = `italic 700 ${size}px ${SERIF}`;
  g.fillText("Shri Swami", left, baseline);
  const width = g.measureText("Shri Swami").width;
  const start = align === "center" ? left - width / 2 : left;
  g.fillStyle = LIVERY.gold;
  g.beginPath();
  g.moveTo(start + width * 0.05, baseline + size * 0.2);
  g.quadraticCurveTo(start + width * 0.55, baseline + size * 0.05, start + width * 1.02, baseline + size * 0.08);
  g.quadraticCurveTo(start + width * 0.5, baseline + size * 0.17, start + width * 0.05, baseline + size * 0.2);
  g.fill();
  g.fillStyle = color;
  g.font = `italic 600 ${size * 0.42}px ${SERIF}`;
  g.textAlign = "center";
  g.fillText("Tours and Travels", start + width * 0.55, baseline + size * 0.62);
  g.restore();
}

type Icon = "bus" | "temple" | "camera" | "car";
export const SERVICE_ICONS: { icon: Icon; label: string }[] = [
  { icon: "bus", label: "Tour Packages" },
  { icon: "temple", label: "Pilgrimage Tours" },
  { icon: "camera", label: "Sightseeing" },
  { icon: "car", label: "Vehicle Rentals" },
];

/** Simple line icons, drawn inside a box of `size` px centred on (cx, cy). */
function drawIcon(g: CanvasRenderingContext2D, icon: Icon, cx: number, cy: number, size: number) {
  const u = size / 10;
  g.save();
  g.strokeStyle = LIVERY.navy;
  g.fillStyle = LIVERY.navy;
  g.lineWidth = u * 0.75;
  g.lineJoin = "round";
  g.lineCap = "round";
  if (icon === "bus") {
    roundedRect(g, cx - 4.6 * u, cy - 3 * u, 9.2 * u, 5.4 * u, u * 0.9);
    g.stroke();
    g.beginPath();
    g.moveTo(cx - 4.6 * u, cy - 0.4 * u);
    g.lineTo(cx + 4.6 * u, cy - 0.4 * u);
    for (const x of [-1.6, 1.4]) {
      g.moveTo(cx + x * u, cy - 3 * u);
      g.lineTo(cx + x * u, cy - 0.4 * u);
    }
    g.stroke();
    for (const x of [-2.8, 2.8]) {
      g.beginPath();
      g.arc(cx + x * u, cy + 2.6 * u, u * 0.95, 0, Math.PI * 2);
      g.fill();
    }
  } else if (icon === "temple") {
    g.beginPath();
    g.moveTo(cx, cy - 4.6 * u);
    g.lineTo(cx, cy - 3.6 * u);
    g.moveTo(cx - 2.2 * u, cy - 1.2 * u);
    g.quadraticCurveTo(cx - 2 * u, cy - 3.6 * u, cx, cy - 3.6 * u);
    g.quadraticCurveTo(cx + 2 * u, cy - 3.6 * u, cx + 2.2 * u, cy - 1.2 * u);
    g.closePath();
    g.stroke();
    g.strokeRect(cx - 3.4 * u, cy - 1.2 * u, 6.8 * u, 3.6 * u);
    g.beginPath();
    for (const x of [-1.8, 0, 1.8]) {
      g.moveTo(cx + x * u, cy - 0.6 * u);
      g.lineTo(cx + x * u, cy + 2.4 * u);
    }
    g.moveTo(cx - 4.6 * u, cy + 3.4 * u);
    g.lineTo(cx + 4.6 * u, cy + 3.4 * u);
    g.stroke();
  } else if (icon === "camera") {
    roundedRect(g, cx - 4.4 * u, cy - 2.4 * u, 8.8 * u, 6 * u, u);
    g.stroke();
    g.strokeRect(cx - 1.6 * u, cy - 3.6 * u, 3.2 * u, 1.2 * u);
    g.beginPath();
    g.arc(cx, cy + 0.6 * u, 1.8 * u, 0, Math.PI * 2);
    g.stroke();
  } else {
    g.beginPath();
    g.moveTo(cx - 4.6 * u, cy + 1.6 * u);
    g.lineTo(cx - 4.6 * u, cy - 0.2 * u);
    g.lineTo(cx - 2.6 * u, cy - 0.8 * u);
    g.lineTo(cx - 1.2 * u, cy - 2.8 * u);
    g.lineTo(cx + 2 * u, cy - 2.8 * u);
    g.lineTo(cx + 3.4 * u, cy - 0.8 * u);
    g.lineTo(cx + 4.6 * u, cy - 0.3 * u);
    g.lineTo(cx + 4.6 * u, cy + 1.6 * u);
    g.closePath();
    g.stroke();
    for (const x of [-2.6, 2.6]) {
      g.beginPath();
      g.arc(cx + x * u, cy + 1.7 * u, u * 1.1, 0, Math.PI * 2);
      g.fillStyle = "#ffffff";
      g.fill();
      g.stroke();
    }
  }
  g.restore();
}

/** Tinted glass with soft sky reflections. */
function glassFill(g: CanvasRenderingContext2D, top: number, bottom: number) {
  const gradient = g.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, "#26384d");
  gradient.addColorStop(0.45, "#111c2a");
  gradient.addColorStop(1, "#0a121c");
  return gradient;
}

/**
 * One side of the coach. `frontOnRight` is true for the coach's right-hand side (front to the
 * viewer's right) and false for the left-hand side. The picture is drawn as the viewer should see it.
 */
export function drawCoachSide(frontOnRight: boolean, labelFont: string) {
  const canvas = createCanvas(SIDE_SIZE.width, SIDE_SIZE.height);
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  const X = (x: number) => (frontOnRight ? x : SIDE_SIZE.width - x) * S;
  const Y = (y: number) => (SIDE_SIZE.height - y) * S;
  const path = (points: [number, number][]) => {
    g.beginPath();
    points.forEach(([x, y], index) => (index ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    g.closePath();
  };
  const curve = (x1: number, y1: number, x: number, y: number) => g.quadraticCurveTo(X(x1), Y(y1), X(x), Y(y));

  // Paint: white with a faint shadow towards the skirt.
  const body = g.createLinearGradient(0, Y(3.4), 0, Y(0.4));
  body.addColorStop(0, "#ffffff");
  body.addColorStop(0.7, "#f4f6f9");
  body.addColorStop(1, "#dfe4ea");
  g.fillStyle = body;
  g.fillRect(0, 0, canvas.width, canvas.height);

  // Passenger windows: tinted glass, black pillars, curtains tied back at each pillar.
  const windowBottom = 2.2;
  const windowTop = 3.2;
  const from = 0.28;
  const to = 10.85;
  g.fillStyle = "#05080c";
  roundedRect(g, Math.min(X(from), X(to)) - 6, Y(windowTop) - 6, Math.abs(X(to) - X(from)) + 12, (windowTop - windowBottom) * S + 12, 0.16 * S);
  g.fill();
  const pillars = [from, 0.9, 2.27, 4.0, 5.8, 7.7, 8.7, 9.94, to];
  for (let i = 0; i < pillars.length - 1; i++) {
    const left = pillars[i] + (i === 0 ? 0 : 0.05);
    const right = pillars[i + 1] - 0.05;
    const x0 = Math.min(X(left), X(right));
    const width = Math.abs(X(right) - X(left));
    g.fillStyle = glassFill(g, Y(windowTop), Y(windowBottom));
    roundedRect(g, x0, Y(windowTop - 0.04), width, (windowTop - windowBottom - 0.08) * S, i === 0 ? 0.12 * S : 6);
    g.fill();
    // Headrests behind the glass.
    g.fillStyle = "rgba(70,52,38,0.55)";
    for (let seat = x0 + 0.25 * S; seat < x0 + width - 0.15 * S; seat += 0.62 * S) {
      roundedRect(g, seat, Y(2.62), 0.26 * S, 0.24 * S, 0.06 * S);
      g.fill();
    }
    // Curtains gathered at both edges of the pane, with a valance across the top.
    const curtain = g.createLinearGradient(0, Y(windowTop), 0, Y(windowBottom));
    curtain.addColorStop(0, "#e6d2a8");
    curtain.addColorStop(1, "#b99868");
    for (const edge of [x0 + 4, x0 + width - 4]) {
      const dir = edge === x0 + 4 ? 1 : -1;
      g.fillStyle = curtain;
      g.beginPath();
      g.moveTo(edge, Y(windowTop - 0.08));
      g.lineTo(edge + dir * 0.2 * S, Y(windowTop - 0.08));
      g.quadraticCurveTo(edge + dir * 0.09 * S, Y(2.6), edge + dir * 0.07 * S, Y(2.5));
      g.quadraticCurveTo(edge + dir * 0.13 * S, Y(2.35), edge + dir * 0.16 * S, Y(windowBottom + 0.05));
      g.lineTo(edge, Y(windowBottom + 0.05));
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(120,90,50,0.45)";
      g.lineWidth = 1.5;
      for (const fold of [0.05, 0.1]) {
        g.beginPath();
        g.moveTo(edge + dir * fold * S, Y(windowTop - 0.1));
        g.lineTo(edge + dir * fold * 0.7 * S, Y(windowBottom + 0.08));
        g.stroke();
      }
    }
    g.fillStyle = "#d8c398";
    g.fillRect(x0 + 4, Y(windowTop - 0.06), width - 8, 0.06 * S);
    // A soft diagonal reflection.
    g.fillStyle = "rgba(255,255,255,0.07)";
    g.beginPath();
    g.moveTo(x0 + width * 0.15, Y(windowTop - 0.05));
    g.lineTo(x0 + width * 0.45, Y(windowTop - 0.05));
    g.lineTo(x0 + width * 0.25, Y(windowBottom + 0.05));
    g.lineTo(x0 - width * 0.05, Y(windowBottom + 0.05));
    g.closePath();
    g.fill();
  }

  // Entrance door: tall glass in a frame, split down the middle.
  g.fillStyle = "#05080c";
  path([[10.92, 0.55], [11.68, 0.55], [11.68, 3.18], [10.92, 3.18]]);
  g.fill();
  g.fillStyle = glassFill(g, Y(3.14), Y(1.3));
  path([[10.97, 1.32], [11.63, 1.32], [11.63, 3.13], [10.97, 3.13]]);
  g.fill();
  g.fillStyle = "#f1f3f6";
  path([[10.97, 0.6], [11.63, 0.6], [11.63, 1.27], [10.97, 1.27]]);
  g.fill();
  g.strokeStyle = "#05080c";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(X(11.3), Y(3.13));
  g.lineTo(X(11.3), Y(0.6));
  g.stroke();
  // Wrap-around windscreen at the front corner.
  g.fillStyle = glassFill(g, Y(3.15), Y(1.4));
  path([[11.74, 1.42], [12.03, 1.32], [11.98, 3.12], [11.74, 3.15]]);
  g.fill();

  // Rear graphics, as on the artwork: a navy sweep under the windows, a broad gold sweep falling to
  // the skirt, and a snow-capped mountain with pines standing on a navy base in the white between.
  g.fillStyle = LIVERY.navy;
  g.beginPath();
  g.moveTo(X(0), Y(2.18));
  curve(1.8, 2.12, 3.3, 1.86);
  curve(1.7, 1.98, 0, 1.96);
  g.closePath();
  g.fill();
  g.fillStyle = LIVERY.gold;
  g.beginPath();
  g.moveTo(X(0), Y(1.9));
  curve(2.6, 1.85, 4.3, 0.9);
  curve(4.9, 0.55, 5.6, 0.42);
  g.lineTo(X(4.75), Y(0.42));
  curve(3.6, 0.95, 2.4, 1.55);
  curve(1.2, 1.78, 0, 1.72);
  g.closePath();
  g.fill();
  // Mountain: three navy peaks, each with a large jagged snow cap and a shadowed ridge line.
  const peaks: { top: [number, number]; left: [number, number]; right: [number, number]; snow: number }[] = [
    { top: [0.5, 1.26], left: [0.05, 0.82], right: [0.8, 1.08], snow: 0.5 },
    { top: [1.32, 1.68], left: [0.8, 1.08], right: [1.86, 1.24], snow: 0.58 },
    { top: [2.17, 1.46], left: [1.86, 1.24], right: [2.95, 0.82], snow: 0.5 },
  ];
  g.fillStyle = LIVERY.navy;
  path([[0.05, 0.8], ...peaks.flatMap((peak) => [peak.top, peak.right]), [2.95, 0.8]]);
  g.fill();
  for (const { top, left, right, snow } of peaks) {
    const at = (foot: [number, number], t: number): [number, number] => [top[0] + (foot[0] - top[0]) * t, top[1] + (foot[1] - top[1]) * t];
    const l = at(left, snow);
    const r = at(right, snow);
    const teeth: [number, number][] = [];
    for (let i = 1; i < 5; i++) {
      const x = r[0] + ((l[0] - r[0]) * i) / 5;
      const y = r[1] + ((l[1] - r[1]) * i) / 5 - (i % 2 ? 0.16 : -0.04) * (top[1] - l[1]);
      teeth.push([x, y]);
    }
    g.fillStyle = "#ffffff";
    path([top, r, ...teeth, l]);
    g.fill();
    // Shadow side of the snow, split by the ridge.
    g.fillStyle = "rgba(11,35,80,0.16)";
    path([top, [top[0] + (r[0] - top[0]) * 0.15, top[1] - (top[1] - r[1]) * 0.9], r]);
    g.fill();
  }
  // Navy ground the mountain stands on, curling up at the rear corner.
  g.fillStyle = LIVERY.navy;
  g.beginPath();
  g.moveTo(X(0), Y(1.2));
  curve(0.5, 0.95, 1.6, 0.86);
  curve(3.0, 0.78, 4.5, 0.42);
  g.lineTo(X(0), Y(0.42));
  g.closePath();
  g.fill();
  // Pines along the ridge foot.
  for (const [x, h] of [[0.2, 0.34], [0.36, 0.44], [2.55, 0.36], [2.72, 0.46], [2.9, 0.32]]) {
    const base = 0.86 - Math.max(0, x - 1.6) * 0.03;
    path([[x - h * 0.2, base], [x, base + h], [x + h * 0.2, base]]);
    g.fill();
  }
  // Thin gold sliver along the bottom of the rear corner.
  g.fillStyle = LIVERY.gold;
  g.beginPath();
  g.moveTo(X(0), Y(0.62));
  curve(1.6, 0.55, 3.2, 0.42);
  g.lineTo(X(2.4), Y(0.42));
  curve(1.2, 0.5, 0, 0.53);
  g.closePath();
  g.fill();

  // Gold waist line along the body, and luggage-bay seams with amber side markers below it.
  g.fillStyle = LIVERY.gold;
  g.beginPath();
  g.moveTo(X(3.3), Y(1.27));
  curve(3.7, 1.3, 4.3, 1.33);
  g.lineTo(X(12.0), Y(1.33));
  g.lineTo(X(12.0), Y(1.27));
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(120,130,145,0.55)";
  g.lineWidth = 2;
  for (const x of [4.0, 5.2, 6.4, 7.6, 8.75, 10.3]) {
    g.beginPath();
    g.moveTo(X(x), Y(1.22));
    g.lineTo(X(x), Y(0.48));
    g.stroke();
  }
  g.beginPath();
  g.moveTo(X(3.8), Y(1.22));
  g.lineTo(X(10.85), Y(1.22));
  g.stroke();
  g.fillStyle = "#f59e0b";
  for (const x of [4.6, 5.8, 7.0, 8.2, 10.6]) {
    roundedRect(g, X(x) - 0.06 * S, Y(0.8), 0.12 * S, 0.05 * S, 3);
    g.fill();
  }

  // Black rubber trim round each wheel arch.
  g.strokeStyle = "#111318";
  g.lineWidth = 0.07 * S;
  for (const axle of [3.1, 9.5]) {
    g.beginPath();
    g.arc(X(axle), Y(0.42), 0.72 * S, Math.PI, 0);
    g.stroke();
  }
  // Tail lamp seen on the rear corner, and an amber marker at the front.
  g.fillStyle = "#c81e1e";
  path([[0, 0.9], [0.07, 0.9], [0.07, 1.7], [0, 1.7]]);
  g.fill();
  g.fillStyle = "#f59e0b";
  path([[11.9, 0.95], [12.03, 0.95], [12.03, 1.05], [11.9, 1.05]]);
  g.fill();

  // Emblem and wordmark: the emblem sits on the left of the name on both sides, as on the artwork.
  drawEmblem(g, X(frontOnRight ? 3.5 : 6.75), Y(1.8), 0.36 * S);
  drawWordmark(g, X(frontOnRight ? 4.0 : 6.25), Y(1.72), 0.5 * S, LIVERY.navy);

  // Services: four icons with labels in reading order, divided by thin rules.
  const centres = (frontOnRight ? [7.25, 8.07, 8.88, 9.7] : [9.95, 9.13, 8.32, 7.5]).map(X);
  SERVICE_ICONS.forEach((service, index) => {
    const cx = centres[index];
    drawIcon(g, service.icon, cx, Y(1.82), 0.26 * S);
    g.fillStyle = "#1f2937";
    g.font = `600 ${0.085 * S}px ${labelFont}`;
    g.textAlign = "center";
    g.fillText(service.label, cx, Y(1.55));
    if (index > 0) {
      g.fillStyle = "rgba(15,35,80,0.35)";
      g.fillRect((centres[index - 1] + cx) / 2 - 1, Y(1.98), 2, 0.48 * S);
    }
  });
  return canvas;
}

/** Front face: big windscreen with the lit name band, LED headlamps, grille and plate. */
export function drawCoachFront() {
  const canvas = createCanvas(END_SIZE.width, END_SIZE.top - END_SIZE.bottom);
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  const X = (x: number) => (x + END_SIZE.width / 2) * S;
  const Y = (y: number) => (END_SIZE.top - y) * S;
  g.fillStyle = "#f5f7fa";
  g.fillRect(0, 0, canvas.width, canvas.height);

  g.fillStyle = "#05080c";
  roundedRect(g, X(-1.21), Y(3.17), 2.42 * S, 1.92 * S, 0.16 * S);
  g.fill();
  g.fillStyle = glassFill(g, Y(2.75), Y(1.3));
  roundedRect(g, X(-1.16), Y(2.76), 2.32 * S, 1.46 * S, 0.1 * S);
  g.fill();
  // Cabin hints: lights along the ceiling and seat backs.
  g.fillStyle = "rgba(255,240,210,0.35)";
  for (let x = -0.9; x <= 0.9; x += 0.3) {
    g.fillRect(X(x) - 6, Y(2.62), 12, 4);
  }
  g.fillStyle = "rgba(150,120,90,0.35)";
  for (const x of [-0.7, -0.35, 0.35, 0.7]) {
    roundedRect(g, X(x) - 0.12 * S, Y(1.95), 0.24 * S, 0.3 * S, 8);
    g.fill();
  }
  g.fillStyle = "rgba(255,255,255,0.08)";
  g.beginPath();
  g.moveTo(X(-1.0), Y(2.74));
  g.lineTo(X(-0.4), Y(2.74));
  g.lineTo(X(-0.9), Y(1.33));
  g.lineTo(X(-1.14), Y(1.33));
  g.closePath();
  g.fill();
  // Name band across the top of the windscreen.
  drawEmblem(g, X(-0.78), Y(2.96), 0.13 * S, true);
  drawWordmark(g, X(-0.58), Y(2.97), 0.19 * S, "#ffffff");
  // Wipers.
  g.strokeStyle = "#0b0d10";
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(X(-0.15), Y(1.36));
  g.lineTo(X(-0.95), Y(1.85));
  g.moveTo(X(0.75), Y(1.36));
  g.lineTo(X(0.05), Y(1.86));
  g.stroke();

  // Swept LED headlamps.
  for (const side of [-1, 1]) {
    g.fillStyle = "#0b0d10";
    g.beginPath();
    g.moveTo(X(side * 1.2), Y(1.15));
    g.lineTo(X(side * 0.72), Y(1.02));
    g.lineTo(X(side * 0.72), Y(0.9));
    g.lineTo(X(side * 1.2), Y(0.92));
    g.closePath();
    g.fill();
    g.fillStyle = "#ffffff";
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.arc(X(side * (1.08 - i * 0.12)), Y(1.0), 0.035 * S, 0, Math.PI * 2);
      g.fill();
    }
    g.fillRect(Math.min(X(side * 1.15), X(side * 0.78)), Y(1.11), Math.abs(X(side * 1.15) - X(side * 0.78)), 3);
  }
  g.fillStyle = "#c9ced6";
  g.beginPath();
  g.ellipse(X(0), Y(1.1), 0.08 * S, 0.05 * S, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#14171c";
  roundedRect(g, X(-0.95), Y(0.86), 1.9 * S, 0.26 * S, 10);
  g.fill();
  g.fillStyle = "#fbbf24";
  roundedRect(g, X(-0.28), Y(0.8), 0.56 * S, 0.14 * S, 4);
  g.fill();
  g.fillStyle = "#14171c";
  g.fillRect(X(-1.25), Y(0.54), 2.5 * S, 0.12 * S);
  return canvas;
}

/** Rear face: dark rear window, emblem, wordmark, services, swoosh, lamps and plate. */
export function drawCoachRear(labelFont: string) {
  const canvas = createCanvas(END_SIZE.width, END_SIZE.top - END_SIZE.bottom);
  const g = canvas.getContext("2d");
  if (!g) return canvas;
  const X = (x: number) => (x + END_SIZE.width / 2) * S;
  const Y = (y: number) => (END_SIZE.top - y) * S;
  g.fillStyle = "#f5f7fa";
  g.fillRect(0, 0, canvas.width, canvas.height);

  g.fillStyle = glassFill(g, Y(3.12), Y(2.6));
  roundedRect(g, X(-1.08), Y(3.12), 2.16 * S, 0.52 * S, 0.1 * S);
  g.fill();
  g.fillStyle = "#e11d1d";
  g.fillRect(X(-0.3), Y(3.18), 0.6 * S, 0.04 * S);

  drawEmblem(g, X(0), Y(2.3), 0.16 * S);
  g.textAlign = "center";
  drawWordmark(g, X(0), Y(1.97), 0.25 * S, LIVERY.navy, "center");
  g.fillStyle = "rgba(15,35,80,0.25)";
  g.fillRect(X(-0.7), Y(1.7), 1.4 * S, 2);
  g.fillStyle = "#1f2937";
  g.font = `600 ${0.075 * S}px ${labelFont}`;
  g.textAlign = "center";
  g.fillText("Tour Packages  |  Pilgrimage Tours", X(0), Y(1.55));
  g.fillText("Sightseeing  |  Vehicle Rentals", X(0), Y(1.42));

  // Swoosh into the lower right corner.
  g.fillStyle = LIVERY.navy;
  g.beginPath();
  g.moveTo(X(0.15), Y(0.42));
  g.quadraticCurveTo(X(0.9), Y(0.62), X(1.25), Y(1.25));
  g.lineTo(X(1.25), Y(0.42));
  g.closePath();
  g.fill();
  g.fillStyle = LIVERY.gold;
  g.beginPath();
  g.moveTo(X(-0.1), Y(0.42));
  g.quadraticCurveTo(X(0.85), Y(0.75), X(1.25), Y(1.45));
  g.lineTo(X(1.25), Y(1.28));
  g.quadraticCurveTo(X(0.85), Y(0.62), X(0.15), Y(0.42));
  g.closePath();
  g.fill();

  for (const side of [-1, 1]) {
    const red = g.createLinearGradient(X(side * 1.25), 0, X(side * 1.08), 0);
    red.addColorStop(0, "#7f1010");
    red.addColorStop(1, "#ef4444");
    g.fillStyle = red;
    roundedRect(g, Math.min(X(side * 1.25), X(side * 1.09)), Y(2.05), 0.16 * S, 1.18 * S, 10);
    g.fill();
  }
  g.fillStyle = "#fbbf24";
  roundedRect(g, X(-0.28), Y(0.78), 0.56 * S, 0.14 * S, 4);
  g.fill();
  g.fillStyle = "#14171c";
  g.fillRect(X(-1.25), Y(0.56), 2.5 * S, 0.14 * S);
  return canvas;
}
