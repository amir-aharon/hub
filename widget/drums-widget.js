// Hub · Drums widget for Scriptable (medium).
// Paste URL and TOKEN below (same WIDGET_TOKEN as the nutrition widget), then add a medium
// Scriptable widget running this script. Rows: last 21 days per category, filled = played.
const URL = "https://<project-ref>.supabase.co/functions/v1/drums-widget";
const TOKEN = "<WIDGET_TOKEN>";

const GREEN = new Color("#10b981"), EMPTY = new Color("#27272a"), RED = new Color("#fb7185"),
  FG = new Color("#f4f4f5"), DIM = new Color("#a1a1aa"), BG = new Color("#0a0a0b");

async function load() {
  const req = new Request(URL);
  req.headers = { "x-hub-token": TOKEN };
  req.timeoutInterval = 15;
  const data = await req.loadJSON();
  if (req.response.statusCode !== 200) throw new Error(`HTTP ${req.response.statusCode}`);
  return data;
}

function text(stack, s, size, color, bold = false) {
  const t = stack.addText(s);
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = 1;
  return t;
}

// One row: label + 21 squares, drawn as a single image so it stays crisp and aligned.
function rowImage(days, width, height) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const gap = 3;
  const cell = Math.min(height, (width - gap * (days.length - 1)) / days.length);
  days.forEach((hit, i) => {
    const path = new Path();
    path.addRoundedRect(new Rect(i * (cell + gap), (height - cell) / 2, cell, cell), 2, 2);
    ctx.addPath(path);
    ctx.setFillColor(hit ? GREEN : EMPTY);
    ctx.fillPath();
  });
  return ctx.getImage();
}

const w = new ListWidget();
w.backgroundColor = BG;
w.setPadding(12, 14, 12, 14);
w.url = "https://hub.amiraharon.com/drums";

try {
  const d = await load();
  for (const r of d.rows) {
    const s = w.addStack();
    s.centerAlignContent();
    const label = s.addStack();
    label.size = new Size(42, 0);
    text(label, r.short, 12, DIM);
    s.addSpacer(4);
    const img = s.addImage(rowImage(r.days, 250, 12));
    img.imageSize = new Size(250, 12);
    w.addSpacer(6);
  }
  if (d.review) {
    w.addSpacer(2);
    text(w, d.review, 12, FG, true);
  }
} catch (e) {
  text(w, "hub unreachable", 14, RED, true);
  text(w, `tried ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`, 11, DIM);
}

w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
