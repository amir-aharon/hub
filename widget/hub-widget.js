// Hub · Nutrition widget for Scriptable (small or medium).
// Paste URL and TOKEN below (from the deploy notes), then add a Scriptable widget running this script.
const URL = "https://<project-ref>.supabase.co/functions/v1/widget";
const TOKEN = "<WIDGET_TOKEN>";

const GREEN = new Color("#34d399"), RED = new Color("#fb7185"), AMBER = new Color("#fbbf24"),
  FG = new Color("#f4f4f5"), DIM = new Color("#a1a1aa"), BG = new Color("#0a0a0b");

const fmt1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
function rateText(r) {
  if (r === null) return "need 7 weigh-ins";
  if (r < 0) return `↓${fmt1(-r)}/wk`;
  if (r > 0) return `↑${fmt1(r)}/wk`;
  return "→0.0/wk";
}
function etaText(r, eta, goal) {
  if (eta === 0) return "at goal";
  if (eta !== null && goal !== null) return `~${Math.ceil(eta)} wks to ${goal}`;
  if (r !== null) return "not losing";
  return null;
}

async function load() {
  const req = new Request(URL);
  req.headers = { "x-hub-token": TOKEN };
  req.timeoutInterval = 15;
  const data = await req.loadJSON();
  if (req.response.statusCode !== 200) throw new Error(`HTTP ${req.response.statusCode}`);
  return data;
}

function line(w, text, size, color, bold = false) {
  const t = w.addText(text);
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.minimumScaleFactor = 0.6;
  t.lineLimit = 1;
  return t;
}

const w = new ListWidget();
w.backgroundColor = BG;
w.setPadding(12, 14, 12, 14);
w.url = "https://hub.amiraharon.com/nutrition";

try {
  const d = await load();
  if (d.latestWeight === null) {
    line(w, "no weigh-ins yet", 15, FG, true);
  } else {
    line(w, d.currentAvg !== null ? fmt1(d.currentAvg) : fmt1(d.latestWeight), 26, FG, true);
    const eta = etaText(d.rateKgWk, d.etaWeeks, d.goalKg);
    line(w, [rateText(d.rateKgWk), eta].filter(Boolean).join(" · "), 13, d.rateKgWk !== null && d.rateKgWk < 0 ? GREEN : DIM);
  }
  w.addSpacer(6);
  const bal = d.weekBalance ?? 0;
  line(w, `Week ${bal > 0 ? "+" : ""}${bal} · P ${Math.round(d.proteinG)}/${d.proteinTarget ?? "?"}g`, 13, FG);
  if (d.spaceLeft !== null) {
    line(w, d.spaceLeft >= 0 ? `${Math.round(d.spaceLeft)} kcal left` : `${Math.round(-d.spaceLeft)} kcal over`, 12, d.spaceLeft >= 0 ? DIM : RED);
  }
  if (d.topWarning) {
    w.addSpacer(4);
    line(w, `⚠ ${d.topWarning}`, 12, AMBER);
  }
} catch (e) {
  line(w, "hub unreachable", 14, RED, true);
  line(w, `tried ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`, 11, DIM);
}

w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w);
else await w.presentSmall();
Script.complete();
