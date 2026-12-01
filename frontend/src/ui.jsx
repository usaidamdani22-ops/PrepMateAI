import { useEffect, useRef, useState } from "react";
import { request, FALLBACK_ROLES } from "./api";

const reduceMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/* Fade / slide in when scrolled into view */
export function Reveal({ children, delay = 0, className = "", as: Tag = "div", ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) { setShown(true); return; }
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setShown(true); io.disconnect(); }
    }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`reveal ${shown ? "in" : ""} ${className}`} style={{ "--d": `${delay}ms` }} {...rest}>
      {children}
    </Tag>
  );
}

/* 3D tilt + glare following the pointer */
export function Tilt({ children, className = "", max = 9, as: Tag = "div", ...rest }) {
  const ref = useRef(null);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const move = (e) => {
    if (e.pointerType === "touch" || raf.current || reduceMotion()) return;
    const { clientX, clientY } = e;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (clientX - r.left) / r.width;
      const y = (clientY - r.top) / r.height;
      el.style.setProperty("--ry", `${((x - 0.5) * max * 2).toFixed(2)}deg`);
      el.style.setProperty("--rx", `${((0.5 - y) * max * 2).toFixed(2)}deg`);
      el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
      el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
    });
  };
  const leave = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--rx", "0deg");
  };
  return (
    <Tag ref={ref} className={`tilt ${className}`} onPointerMove={move} onPointerLeave={leave} {...rest}>
      {children}
    </Tag>
  );
}

/* Interactive particle network background */
export function ParticleField() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reduceMotion() || document.documentElement.classList.contains("lite")) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return; // canvas blocked (privacy browsers): the page works fine without the background
    let w = 0, h = 0, raf = 0, running = true;
    const lite = window.matchMedia?.("(pointer: coarse), (max-width: 980px)").matches;
    const interval = lite ? 33 : 0;
    let last = 0;
    const mouse = { x: -999, y: -999 };
    let dots = [];
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const root = document.documentElement;
    const makeDots = () => {
      const count = Math.min(lite ? 22 : 55, Math.floor((w * h) / 24000));
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
        r: Math.random() * 1.6 + 0.6,
      }));
    };
    const fit = () => {
      const nw = canvas.clientWidth, nh = canvas.clientHeight;
      if (!nw || !nh) return;
      const widthChanged = Math.abs(nw - w) > 1;
      w = nw; h = nh;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (widthChanged || !dots.length) makeDots();
      else for (const d of dots) { if (d.y > h) d.y = Math.random() * h; }   // only the height changed: keep the dots
    };
    // Phones fire "resize" while the address bar slides in/out during a scroll. Settle first, then re-fit once
    // (and keep the dots, so nothing jumps and no canvas is re-allocated 30 times mid-scroll).
    let resizeTimer = 0;
    const resize = () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(fit, 180); };
    const onMove = (e) => { mouse.x = e.clientX; mouse.y = e.clientY; };
    const onVisibility = () => {
      running = !document.hidden;
      if (running) { cancelAnimationFrame(raf); loop(); }
    };

    const loop = (t) => {
      if (!running) return;
      if (document.documentElement.classList.contains("lite")) { running = false; ctx.clearRect(0, 0, w, h); return; }
      if (interval && root.classList.contains("is-scrolling")) { raf = requestAnimationFrame(loop); return; }   // rest while a finger scrolls
      if (interval && t && t - last < interval) { raf = requestAnimationFrame(loop); return; }
      last = t || 0;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < dots.length; i++) {
        const a = dots[i];
        a.x += a.vx; a.y += a.vy;
        if (a.x < 0 || a.x > w) a.vx *= -1;
        if (a.y < 0 || a.y > h) a.vy *= -1;
        const dmx = a.x - mouse.x, dmy = a.y - mouse.y;
        const md2 = dmx * dmx + dmy * dmy;
        if (md2 > 0 && md2 < 19600) { const md = Math.sqrt(md2); a.x += (dmx / md) * 0.8; a.y += (dmy / md) * 0.8; }
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(167,150,255,.75)";
        ctx.fill();
        for (let j = i + 1; j < dots.length; j++) {
          const b = dots[j];
          const ddx = a.x - b.x, ddy = a.y - b.y;
          const d2 = ddx * ddx + ddy * ddy;
          if (d2 < 16900) {
            const d = Math.sqrt(d2);
            ctx.strokeStyle = `rgba(124,92,255,${(1 - d / 130) * 0.28})`;
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };

    fit();
    loop();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      clearTimeout(resizeTimer);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return <canvas ref={canvasRef} className="particle-field" aria-hidden="true" />;
}

/* Loads suggestions only - users may type ANY role */
export function useRoles() {
  const [roles, setRoles] = useState(FALLBACK_ROLES);
  useEffect(() => {
    let active = true;
    request("/api/roles")
      .then((d) => { if (active && Array.isArray(d.roles) && d.roles.length) setRoles(d.roles); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return roles;
}

export function RoleInput({ id, value, onChange, roles = [], placeholder = "Type any role, e.g. Cybersecurity Analyst" }) {
  return (
    <div className="role-field">
      <input
        id={id}
        className="ra-input"
        list={`${id}-list`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={100}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck="false"
      />
      <datalist id={`${id}-list`}>
        {roles.map((r) => <option key={r} value={r} />)}
      </datalist>
      <div className="role-chips" aria-label="Role suggestions">
        {roles.slice(0, 7).map((r) => (
          <button type="button" key={r} className={`role-chip ${value === r ? "on" : ""}`} onClick={() => onChange(r)}>
            {r}
          </button>
        ))}
      </div>
      <p className="field-hint">✦ Not limited to this list. Type any career role and the AI adapts to it.</p>
    </div>
  );
}

/* Animated circular score */
export function ScoreRing({ value = 0, max = 100, size = 170, label = "", suffix = "%" }) {
  const [shown, setShown] = useState(0);
  const [display, setDisplay] = useState(0);
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  useEffect(() => {
    const t = setTimeout(() => setShown(pct), 60);
    if (reduceMotion()) { setDisplay(value); return () => clearTimeout(t); }
    let raf; const start = performance.now(); const dur = 1200;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      setDisplay(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { clearTimeout(t); cancelAnimationFrame(raf); };
  }, [pct, value]);
  const r = 52, c = 2 * Math.PI * r;
  const tone = pct >= 75 ? "good" : pct >= 45 ? "mid" : "low";
  return (
    <div className={`score-ring ${tone}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7c5cff" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r={r} className="ring-bg" />
        <circle cx="60" cy="60" r={r} className="ring-fg" strokeDasharray={c} strokeDashoffset={c - (c * shown) / 100} />
      </svg>
      <div className="ring-text">
        <strong>{display}<small>{suffix}</small></strong>
        {label && <span>{label}</span>}
      </div>
    </div>
  );
}

/* Branded loading indicator with rotating messages */
export function AILoader({ messages = ["Working on it..."] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (messages.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % messages.length), 2600);
    return () => clearInterval(t);
  }, [messages.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="ai-loader" role="status" aria-live="polite">
      <div className="orb"><i /><i /><i /></div>
      <p key={i}>{messages[i]}</p>
    </div>
  );
}

/* Drag & drop resume picker */
export function FileDrop({ id, file, onFile, accept = ".pdf,.docx" }) {
  const [over, setOver] = useState(false);
  return (
    <label
      htmlFor={id}
      className={`file-drop ${over ? "over" : ""} ${file ? "has-file" : ""}`}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault(); setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
    >
      <input id={id} type="file" accept={accept} onChange={(e) => onFile(e.target.files?.[0] || null)} />
      <span className="file-icon">{file ? "✓" : "⇪"}</span>
      <span className="file-text">
        {file ? (
          <><strong>{file.name}</strong><small>{(file.size / (1024 * 1024)).toFixed(2)} MB · click to change</small></>
        ) : (
          <><strong>Drop your resume here or click to browse</strong><small>PDF or DOCX · up to 5 MB</small></>
        )}
      </span>
    </label>
  );
}

/* ---------- Shared score report pieces (Resume Analyzer + Job Matcher) ---------- */
const STATUS_LABEL = { matched: "Matched", partial: "Partial", missing: "Missing" };
const IMPORTANCE_LABEL = { must: "Must-have", important: "Important", nice: "Nice-to-have" };

export function Breakdown({ data }) {
  if (!data) return null;
  const rows = ["must", "important", "nice"].filter((k) => data[k]?.total > 0);
  if (!rows.length) return null;
  return (
    <div className="breakdown">
      {rows.map((k) => {
        const d = data[k];
        const pct = (n) => `${(n / d.total) * 100}%`;
        return (
          <div className="bd-row" key={k}>
            <div className="bd-top">
              <span>{IMPORTANCE_LABEL[k]}</span>
              <b>{d.matched} of {d.total} matched{d.partial ? ` · ${d.partial} partial` : ""}</b>
            </div>
            <div className="bd-bar">
              <i className="ok" style={{ width: pct(d.matched) }} />
              <i className="warn" style={{ width: pct(d.partial) }} />
              <i className="bad" style={{ width: pct(d.missing) }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RequirementList({ items }) {
  if (!items?.length) return null;
  return (
    <details className="req-details">
      <summary>View requirement-by-requirement analysis ({items.length})</summary>
      <div className="req-list">
        {items.map((r, i) => (
          <div className="req-row" key={i}>
            <span className={`req-status ${r.status}`}>{STATUS_LABEL[r.status] || r.status}</span>
            <div className="req-main">
              <strong>{r.skill}</strong>
              <em className={`req-imp ${r.importance}`}>{IMPORTANCE_LABEL[r.importance]}</em>
              {(r.evidence || r.reason) && <p>{r.status === "missing" ? r.reason || "No evidence found in your resume." : r.evidence}</p>}
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}

export function ScoreExplainer({ children }) {
  return (
    <details className="explain">
      <summary>How is this score calculated?</summary>
      <p>
        Every requirement has a weight: <b>Must-have ×3</b>, <b>Important ×2</b>, <b>Nice-to-have ×1</b>.
        A fully matched requirement earns full credit, a partial match earns half, a missing one earns none.
        Score = points earned ÷ total points. The AI judges each requirement; the percentage itself is calculated
        by fixed rules, so the same resume and the same requirements always give the same score.
      </p>
      {children}
    </details>
  );
}

export function VerdictPill({ verdict }) {
  if (!verdict) return null;
  const tone = verdict === "Strong match" ? "good" : verdict === "Good match" ? "good" : verdict === "Partial match" ? "mid" : "low";
  return <span className={`verdict ${tone}`}>{verdict}</span>;
}
