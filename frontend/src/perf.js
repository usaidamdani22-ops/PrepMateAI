/* Adaptive smoothness. Strong devices keep every effect. Weak / busy devices get the same look with the
   heaviest effects switched off (html.lite, and html.ultra for very slow ones). The choice is remembered.
   Override for testing:  ?lite=1  (force on)   ?lite=0  (force off / forget)   */
const KEY = "pm_lite";

function setLevel(level) {
  const de = document.documentElement;
  de.classList.add("lite");
  if (level === 2) de.classList.add("ultra");
  try { localStorage.setItem(KEY, String(level)); } catch { /* private mode */ }
}

function measure(onDone, frames = 40) {
  let n = 0, last = 0, total = 0;
  const tick = (t) => {
    if (document.hidden) return onDone(0);          // tab in background: do not judge
    if (last) { total += Math.min(t - last, 200); n++; }
    last = t;
    if (n < frames) requestAnimationFrame(tick);
    else onDone(total / n);
  };
  requestAnimationFrame(tick);
}

export function initPerf() {
  if (typeof window === "undefined") return;
  const de = document.documentElement;
  let forced = null;
  try { forced = new URLSearchParams(location.search).get("lite"); } catch { /* ignore */ }
  if (forced === "0") { try { localStorage.removeItem(KEY); } catch { /* ignore */ } return; }
  if (forced === "1") return setLevel(1);

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* ignore */ }
  if (saved === "1" || saved === "2") {
    de.classList.add("lite");
    if (saved === "2") de.classList.add("ultra");
    return;
  }

  const nav = navigator;
  const weak =
    (nav.deviceMemory && nav.deviceMemory <= 3) ||
    (nav.hardwareConcurrency && nav.hardwareConcurrency <= 4) ||
    nav.connection?.saveData;
  if (weak) setLevel(1);

  // Real-world check: if the page cannot hold ~45fps while idle-animating, lighten it.
  const judge = (avg) => {
    if (!avg) return;
    if (avg > 38) setLevel(2);                      // under ~26fps
    else if (avg > 22) setLevel(1);                 // under ~45fps
  };
  const start = () => setTimeout(() => measure(judge), 1500);
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
  setTimeout(() => { if (!de.classList.contains("ultra")) measure(judge, 50); }, 9000);
}
