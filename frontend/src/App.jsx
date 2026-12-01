
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import "./App.css";
import "./theme.css";
import "./extra.css";
import "./navbar.css";
import "./perf-mobile.css";
import "./responsive.css";
import "./lite.css";
import "./fixes.css";
import { CONTACT } from "./contact";
import ContactFab from "./ContactFab";
import { API_URL, request, refreshAccessToken } from "./api";
import { ParticleField, Reveal, Tilt } from "./ui";
import Auth from "./Auth";
import Navbar from "./Navbar";
import ErrorBoundary from "./ErrorBoundary";

// Pages load on demand: the first screen downloads and parses much less code (big win on slow phones).
const loaders = {
  resume: () => import("./ResumeAnalyzer"),
  interview: () => import("./MockInterview"),
  job: () => import("./JobMatcher"),
  roadmap: () => import("./LearningRoadmap"),
  history: () => import("./InterviewHistory"),
  settings: () => import("./Settings"),
  admin: () => import("./Admin"),
  legal: () => import("./Legal")
};
const ResumeAnalyzer = lazy(loaders.resume);
const MockInterview = lazy(loaders.interview);
const JobMatcher = lazy(loaders.job);
const LearningRoadmap = lazy(loaders.roadmap);
const InterviewHistory = lazy(loaders.history);
const Settings = lazy(loaders.settings);
const Admin = lazy(loaders.admin);
const Privacy = lazy(() => loaders.legal().then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => loaders.legal().then((m) => ({ default: m.Terms })));
const ContactPage = lazy(() => loaders.legal().then((m) => ({ default: m.ContactPage })));

// Warm the main tool pages while the browser is idle so navigating feels instant.
function prefetchPages() {
  const run = () => ["resume", "interview", "job", "roadmap"].forEach((k) => loaders[k]().catch(() => {}));
  if ("requestIdleCallback" in window) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2500);
}

const tools = [
  {
    n: "01",
    icon: "🎙️",
    title: "AI Mock Interview",
    tag: "Interview practice",
    description:
      "Practice questions made for your exact role and level, with structured, honest feedback.",
    href: "#/interview"
  },
  {
    n: "02",
    icon: "📄",
    title: "Resume Analyzer",
    tag: "Resume feedback",
    description:
      "See which skills your resume shows for any role, and which ones it is missing.",
    href: "#/resume"
  },
  {
    n: "03",
    icon: "🎯",
    title: "Job Match",
    tag: "Skills matching",
    description:
      "Compare your resume with a real job description and close the gaps.",
    href: "#/job-match"
  },
  {
    n: "04",
    icon: "🗺️",
    title: "Learning Roadmap",
    tag: "Career planning",
    description:
      "A focused, trackable learning plan built around the role you want.",
    href: "#/roadmap"
  }
];

const features = [
  {
    n: "01",
    title: "Know where you stand",
    text: "Understand your strengths and the areas that need work for your target role."
  },
  {
    n: "02",
    title: "Practice with direction",
    text: "Work on questions and skills that are relevant to the exact job you want."
  },
  {
    n: "03",
    title: "Track your progress",
    text: "Turn feedback into clear next steps and tick them off as you grow."
  }
];

const ROTATING_ROLES = [
  "Data Analyst",
  "UI/UX Designer",
  "AI Engineer",
  "Product Manager",
  "Marketer",
  "Developer",
  "Any Role"
];

const MARQUEE = [
  "AI/ML Engineer",
  "Data Analyst",
  "UI/UX Designer",
  "Product Manager",
  "Cybersecurity Analyst",
  "Digital Marketer",
  "Accountant",
  "Civil Engineer",
  "Teacher",
  "Nurse",
  "HR Executive",
  "DevOps Engineer"
];

function RotatingWord() {
  const [i, setI] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setI((n) => (n + 1) % ROTATING_ROLES.length);
    }, 2400);

    return () => clearInterval(timer);
  }, []);

  return (
    <span className="rotator">
      <span key={i} className="rotator-word">
        {ROTATING_ROLES[i]}
      </span>
    </span>
  );
}

function Scene3D() {
  const ref = useRef(null);

  const raf = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([entry]) => {
      el.classList.toggle("off", !entry.isIntersecting);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf.current);
    };
  }, []);

  const onMove = (e) => {
    if (!ref.current || e.pointerType === "touch" || raf.current) return;
    const { clientX, clientY } = e;

    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = (clientX - rect.left) / rect.width - 0.5;
      const y = (clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty("--sx", `${(x * 26).toFixed(1)}deg`);
      el.style.setProperty("--sy", `${(-y * 22).toFixed(1)}deg`);
    });
  };

  const reset = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    if (!ref.current) return;

    ref.current.style.setProperty("--sx", "0deg");
    ref.current.style.setProperty("--sy", "0deg");
  };

  const sats = [
    ["🎙️", "Interview"],
    ["📄", "Resume"],
    ["🎯", "Job Match"],
    ["🗺️", "Roadmap"]
  ];

  return (
    <div
      className="scene"
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={reset}
      aria-hidden="true"
    >
      <div className="scene-stage">
        <div className="ring ring-1" />
        <div className="ring ring-2" />
        <div className="ring ring-3" />

        <div className="cube">
          {["front", "back", "right", "left", "top", "bottom"].map((f) => (
            <div key={f} className={`face face-${f}`}>
              <span>P</span>
            </div>
          ))}
        </div>

        {sats.map(([icon, label], i) => (
          <div
            className="orbit"
            key={label}
            style={{ "--delay": `${-i * 5}s` }}
          >
            <div className="sat">
              <b>{icon}</b>
              {label}
            </div>
          </div>
        ))}

        <span className="glow-core" />

        <div className="platform">
          <i />
          <i />
          <i />
        </div>

        <div className="panel panel-a">
          <span className="p-dot" />
          <i style={{ width: "78%" }} />
          <i style={{ width: "52%" }} />
          <i style={{ width: "66%" }} />
        </div>

        <div className="panel panel-b">
          <svg viewBox="0 0 40 40">
            <circle cx="20" cy="20" r="15" />
            <circle cx="20" cy="20" r="15" className="p-arc" />
          </svg>
          <span>
            <i style={{ width: "100%" }} />
            <i style={{ width: "60%" }} />
          </span>
        </div>

        <span className="float-orb orb-a" />
        <span className="float-orb orb-b" />
      </div>
    </div>
  );
}

function AccountPage({ onLogin }) {
  return <Auth onLogin={onLogin} />;
}

const PAGES = {
  "/resume": {
    label: "Resume",
    icon: "📄",
    C: ResumeAnalyzer
  },
  "/interview": {
    label: "Interview",
    icon: "🎙️",
    C: MockInterview
  },
  "/job-match": {
    label: "Job Match",
    icon: "🎯",
    C: JobMatcher
  },
  "/roadmap": {
    label: "Roadmap",
    icon: "🗺️",
    C: LearningRoadmap
  },
  "/history": {
    label: "My History",
    icon: "📊",
    C: InterviewHistory
  },
  "/settings": {
    label: "Settings",
    icon: "⚙️",
    C: Settings,
    requiresAuth: true
  },
  "/admin": {
    label: "Admin",
    icon: "🛡️",
    C: Admin,
    requiresAuth: true,
    adminOnly: true
  },
  "/privacy": {
    label: "Privacy",
    icon: "🔒",
    C: Privacy,
    hidden: true
  },
  "/terms": {
    label: "Terms",
    icon: "📜",
    C: Terms,
    hidden: true
  },
  "/contact": {
    label: "Contact",
    icon: "📞",
    C: ContactPage,
    hidden: true
  },
  "/account": {
    label: "Account",
    icon: "👤",
    C: AccountPage
  }
};

function useRoute() {
  const getRoute = () =>
    window.location.hash.replace(/^#/, "") || "/";

  const [route, setRoute] = useState(getRoute);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(getRoute());
      window.scrollTo({ top: 0 });
    };

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  return route;
}

const toTools = (e) => {
  e.preventDefault();

  if (window.location.hash.length > 2) {
    window.location.hash = "/";
  }

  setTimeout(() => {
    document
      .getElementById("tools")
      ?.scrollIntoView({ behavior: "smooth" });
  }, 60);
};

export default function App() {
  const route = useRoute();

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [backendStatus, setBackendStatus] = useState("Checking...");
  const [scrolled, setScrolled] = useState(false);

  const progressRef = useRef(null);
  const spotRef = useRef(null);

   // VERIFY SAVED LOGIN SESSION (refreshes automatically when needed)
  useEffect(() => {
    let active = true;

    async function validateSession() {
      try {
        if (!localStorage.getItem("prepmate_token")) {
          await refreshAccessToken();
        }

        const profile = await request("/api/auth/me");

        if (active) {
          setUser(profile);
          localStorage.setItem("prepmate_user", JSON.stringify(profile));
        }
      } catch (err) {
        const reallyLoggedOut = !err?.network && err?.status !== 500 && err?.status !== 502 && err?.status !== 503;

        if (reallyLoggedOut) {
          localStorage.removeItem("prepmate_token");
          localStorage.removeItem("prepmate_user");
          if (active) setUser(null);
        } else if (active) {
          // Server is down for a moment: keep the saved login instead of logging out.
          try {
            const cached = JSON.parse(localStorage.getItem("prepmate_user") || "null");
            setUser(cached && localStorage.getItem("prepmate_token") ? cached : null);
          } catch {
            setUser(null);
          }
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    }

    validateSession();

    return () => {
      active = false;
    };
  }, []);
  
  // LOGIN SUCCESS
  function handleLogin(data) {
    localStorage.setItem("prepmate_token", data.access_token);
    localStorage.setItem(
      "prepmate_user",
      JSON.stringify(data.user)
    );

    setUser(data.user);

    const returnTo = sessionStorage.getItem("prepmate_return_to");
    sessionStorage.removeItem("prepmate_return_to");

    window.location.hash = returnTo || "/";
  }

  // SESSION REFRESHED (e.g. password changed): keep the person on the same page
  function handleSessionUpdate(data) {
    localStorage.setItem("prepmate_token", data.access_token);
    localStorage.setItem("prepmate_user", JSON.stringify(data.user));
    setUser(data.user);
  }

  // LOGOUT
  async function handleLogout() {
    try {
      await fetch(`${API_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include"
      });
    } catch (error) {
      console.error("Logout request failed:", error);
    } finally {
      localStorage.removeItem("prepmate_token");
      localStorage.removeItem("prepmate_user");
      sessionStorage.removeItem("prepmate_return_to");

      setUser(null);
      window.location.hash = "/";
    }
  }
  // REQUIRE LOGIN BEFORE RUNNING AN AI ACTION
  function requireLogin() {
    if (user) return true;

    sessionStorage.setItem(
      "prepmate_return_to",
      window.location.hash || "#/"
    );

    window.location.hash = "/account";
    return false;
  }

  // HANDLE EXPIRED OR REVOKED SESSIONS
  useEffect(() => {
    const handleSessionExpired = () => {
      localStorage.removeItem("prepmate_token");
      localStorage.removeItem("prepmate_user");
      // Remember where the person was, so logging in again brings them back there.
      const here = window.location.hash || "#/";
      if (!here.startsWith("#/account")) {
        sessionStorage.setItem("prepmate_return_to", here);
      }
      setUser(null);
      window.location.hash = "/account";
    };

    window.addEventListener(
      "prepmate:session-expired",
      handleSessionExpired
    );

    return () => {
      window.removeEventListener(
        "prepmate:session-expired",
        handleSessionExpired
      );
    };
  }, []);

  const Page = PAGES[route];
  const notFound = !Page && route !== "/" && route !== "";

  // Every page gets its own browser-tab title.
  useEffect(() => {
    document.title = notFound
      ? "Page not found · PrepMate AI"
      : Page
        ? `${Page.label} · PrepMate AI`
        : "PrepMate AI — Personal Career Coach";
  }, [route, Page, notFound]);

  // After login, leave the login page, but only if nobody already sent us somewhere else
  useEffect(() => {
    if (user && window.location.hash.replace(/^#/, "") === "/account") {
      window.location.hash = "/";
    }
  }, [route, user]);

  // BACKEND STATUS
  useEffect(() => {
    let active = true;

    fetch(`${API_URL}/health`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Backend unavailable");
        }

        return response.json();
      })
      .then((data) => {
        if (active) {
          setBackendStatus(
            data.status === "healthy" ? "Online" : "Unavailable"
          );
        }
      })
      .catch(() => {
        if (active) {
          setBackendStatus("Offline");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    prefetchPages();
  }, []);

  // SCROLL PROGRESS AND POINTER EFFECTS
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    let stopTimer = 0;
    let scrolling = false;
    let max = 0;
    let maxAt = 0;

    const update = () => {
      if (raf) return;

      raf = requestAnimationFrame(() => {
        raf = 0;
        const now = performance.now();

        // scrollHeight forces a layout: re-read it at most twice a second instead of on every frame
        if (now - maxAt > 500) {
          max = root.scrollHeight - window.innerHeight;
          maxAt = now;
        }

        if (progressRef.current) {
          progressRef.current.style.transform =
            `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
        }

        setScrolled(window.scrollY > 24);
      });
    };

    const onScroll = () => {
      // While scrolling, decorative infinite animations rest (see perf-mobile.css). They resume right after.
      if (!scrolling) {
        scrolling = true;
        root.classList.add("is-scrolling");
      }
      clearTimeout(stopTimer);
      stopTimer = setTimeout(() => {
        scrolling = false;
        root.classList.remove("is-scrolling");
      }, 160);
      update();
    };

    let moveRaf = 0;
    let mx = 0;
    let my = 0;

    const onMove = (e) => {
      mx = e.clientX;
      my = e.clientY;
      if (moveRaf) return;
      moveRaf = requestAnimationFrame(() => {
        moveRaf = 0;
        if (spotRef.current) {
          spotRef.current.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
        }
      });
    };

    update();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });

    return () => {
      cancelAnimationFrame(raf);
      cancelAnimationFrame(moveRaf);
      clearTimeout(stopTimer);
      root.classList.remove("is-scrolling");
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  // BUTTON POINTER EFFECT
  useEffect(() => {
    if (
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const selector =
      ".button-primary, .button-quiet, .button-light, .nav-cta";

    const move = (e) => {
      const el = e.target.closest?.(selector);

      if (!el || e.pointerType === "touch") return;

      const rect = el.getBoundingClientRect();

      el.style.translate =
        `${((e.clientX - rect.left - rect.width / 2) * 0.18).toFixed(1)}px ` +
        `${((e.clientY - rect.top - rect.height / 2) * 0.28).toFixed(1)}px`;
    };

    const out = (e) => {
      const el = e.target.closest?.(selector);

      if (el) {
        el.style.translate = "";
      }
    };

    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerout", out, { passive: true });

    return () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerout", out);
    };
  }, []);

  const online = backendStatus === "Online";

  // SHOW LOADING WHILE CHECKING SESSION
  if (authLoading) {
    return (
      <div className="site-shell">
        <div className="ra-section">
          <div className="ra-card">
            <h2>Checking your session...</h2>
            <p>Please wait.</p>
          </div>
        </div>
      </div>
    );
  }

  // LOGGED-IN USERS DO NOT NEED THE LOGIN PAGE
  // (the redirect lives in the effect above, not in render, so it can no longer
  //  overwrite the page a person was sent back to after logging in)
  if (route === "/account" && user) {
    return null;
  }

  return (
    <div className="site-shell">
      <div className="aurora" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      <div className="grid-floor" aria-hidden="true" />
      <div className="spotlight" ref={spotRef} aria-hidden="true" />
      <div className="noise" aria-hidden="true" />

      <ParticleField />

      <div
        className="scroll-progress"
        ref={progressRef}
        aria-hidden="true"
      />

      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Skip to content
      </a>

      <Navbar user={user} route={route} scrolled={scrolled} onLogout={handleLogout} />

      <main className="page" key={route} id="main-content" tabIndex={-1}>
        <ErrorBoundary key={route}>
        {notFound ? (
          <section className="ra-section x-narrow">
            <div className="ra-card x-center">
              <h2>Page not found</h2>
              <p className="x-muted">The page you are looking for does not exist.</p>
              <p className="x-gap">
                <a className="button button-primary" href="#/">Go to home →</a>
              </p>
            </div>
          </section>
        ) : Page ? (
          route === "/account" ? (
            <AccountPage onLogin={handleLogin} />
          ) : Page.requiresAuth && !user ? (
            <section className="ra-section x-narrow">
              <div className="ra-card">
                <h2>Please login to continue</h2>
                <p>This page is available after you sign in.</p>
                <a
                  className="button button-primary"
                  href="#/account"
                  onClick={() =>
                    sessionStorage.setItem(
                      "prepmate_return_to",
                      window.location.hash || "#/"
                    )
                  }
                >
                  Login / Sign Up →
                </a>
              </div>
            </section>
          ) : Page.adminOnly && !user?.is_admin ? (
            <section className="ra-section x-narrow">
              <div className="ra-card">
                <h2>Owner access only</h2>
                <p>Your account does not have access to this page.</p>
              </div>
            </section>
          ) : (
            <Suspense fallback={<section className="ra-section" aria-busy="true" />}>
              <Page.C
                user={user}
                requireLogin={requireLogin}
                onSession={handleSessionUpdate}
                onLogout={handleLogout}
              />
            </Suspense>
          )
        ) : (
          <>
            <section className="hero" id="home">
              <div className="hero-copy">
                <div className="announcement">
                  <span className="spark">✦</span>
                  YOUR PERSONAL AI CAREER COACH
                </div>

                <div className="connection-status">
                  <span
                    className={`status-dot ${
                      online
                        ? "online"
                        : backendStatus === "Checking..."
                          ? ""
                          : "offline"
                    }`}
                  />
                  AI Engine: {backendStatus}
                </div>

                <h1>
                  Build skills.
                  <br />
                  Land your next
                  <br />
                  <RotatingWord />
                </h1>

                <p className="hero-description">
                  Prepare for your next career move with AI-powered
                  interview practice, resume insights, job matching,
                  and personalised learning roadmaps. Built for{" "}
                  <b>any role</b>, not just tech.
                </p>

                <div className="hero-actions">
                  <a
                    className="button button-primary"
                    href="#tools"
                    onClick={toTools}
                  >
                    Explore AI tools →
                  </a>

                  <a
                    className="button button-quiet"
                    href="#/job-match"
                  >
                    Try Job Match
                  </a>
                </div>

                <p className="hero-note">
                  ✦ Practical career preparation, all in one place.
                </p>
              </div>

              <Scene3D />
            </section>

            <div className="marquee" aria-hidden="true">
              <div className="marquee-track">
                {[...MARQUEE, ...MARQUEE].map((role, i) => (
                  <span key={i}>✦ {role}</span>
                ))}
              </div>
            </div>

            <section className="tools-section" id="tools">
              <Reveal className="section-heading">
                <div>
                  <p className="eyebrow">YOUR CAREER TOOLKIT</p>
                  <h2>
                    Everything you need to
                    <br />
                    <span className="grad">
                      prepare with confidence.
                    </span>
                  </h2>
                </div>

                <p>
                  Explore practical tools designed to help you take
                  the next step in your career.
                </p>
              </Reveal>

              <div className="tool-grid">
                {tools.map((tool, i) => (
                  <Reveal key={tool.n} delay={i * 90}>
                    <Tilt
                      as="a"
                      className="tool-card"
                      href={tool.href}
                    >
                      <div className="tool-card-top">
                        <span>{tool.n}</span>
                        <b>↗</b>
                      </div>

                      <div className="tool-icon">{tool.icon}</div>
                      <small>{tool.tag}</small>
                      <h3>{tool.title}</h3>
                      <p>{tool.description}</p>

                      <span className="tool-status tool-status-live">
                        Available now
                      </span>
                    </Tilt>
                  </Reveal>
                ))}
              </div>
            </section>

            <section className="features-section">
              <Reveal>
                <p className="eyebrow">A CLEARER WAY FORWARD</p>
                <h2>
                  Make your preparation
                  <br />
                  <span className="grad">
                    more focused and effective.
                  </span>
                </h2>
              </Reveal>

              <div className="feature-grid">
                {features.map((feature, i) => (
                  <Reveal key={feature.n} delay={i * 110}>
                    <Tilt
                      as="article"
                      className="feature-card"
                    >
                      <b>{feature.n}</b>
                      <h3>{feature.title}</h3>
                      <p>{feature.text}</p>
                    </Tilt>
                  </Reveal>
                ))}
              </div>
            </section>

            <Reveal
              as="section"
              className="cta-section"
              id="about"
            >
              <p className="eyebrow">
                YOUR NEXT CHAPTER STARTS HERE
              </p>

              <h2>
                Prepare today.
                <br />
                Move forward tomorrow.
              </h2>

              <a
                className="button button-light"
                href="#/interview"
              >
                Explore PrepMate AI →
              </a>
            </Reveal>
          </>
        )}
        </ErrorBoundary>
      </main>

      <footer>
        <a className="brand" href="#home">
          <span className="brand-mark">P</span>
          <span>
            PrepMate <i>AI</i>
          </span>
        </a>

        <span>
          © 2026 PrepMate AI. Built for your next step.
        </span>

        <span className="x-footer-links">
          <a href="#/privacy">Privacy</a>
          <a href="#/terms">Terms</a>
          <a href="#/contact">Contact</a>
        </span>

        <span className="x-footer-contact">
          <a href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp">💬 {CONTACT.phoneDisplay}</a>
          <a href={CONTACT.mailto} aria-label="Send an email">✉️ {CONTACT.email}</a>
        </span>
      </footer>

      {route !== "/contact" && <ContactFab />}
    </div>
  );
}
