/* Privacy Policy, Terms of Use and Contact page. Contact details live in contact.js. */

import { CONTACT } from "./contact";
const UPDATED = "23 November 2026";

function Contact() {
  return (
    <>
      <h3>Contact</h3>
      <p>
        Questions about this page or your data? Message us on{" "}
        <a href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp ({CONTACT.phoneDisplay})</a>{" "}
        or email{" "}
        <a href={CONTACT.mailto}>{CONTACT.email}</a>.
      </p>
    </>
  );
}

export function ContactPage() {
  return (
    <section className="ra-section x-narrow x-legal x-contact">
      <p className="eyebrow">GET IN TOUCH</p>
      <h2>Contact us</h2>
      <p className="x-muted x-center">Questions, feedback or a problem with your account? We reply as soon as we can.</p>

      <div className="x-contact-grid">
        <a className="ra-card x-contact-card" href={CONTACT.whatsapp} target="_blank" rel="noopener noreferrer">
          <span className="x-contact-ico wa" aria-hidden="true">💬</span>
          <b>WhatsApp</b>
          <span>{CONTACT.phoneDisplay}</span>
          <small>Tap to chat</small>
        </a>
        <a className="ra-card x-contact-card" href={`tel:${CONTACT.phoneTel}`}>
          <span className="x-contact-ico call" aria-hidden="true">📞</span>
          <b>Call</b>
          <span>{CONTACT.phoneDisplay}</span>
          <small>Tap to call</small>
        </a>
        <a className="ra-card x-contact-card" href={CONTACT.mailto}>
          <span className="x-contact-ico mail" aria-hidden="true">✉️</span>
          <b>Email</b>
          <span className="x-break">{CONTACT.email}</span>
          <small>Tap to write</small>
        </a>
      </div>
    </section>
  );
}

export function Privacy() {
  return (
    <section className="ra-section x-narrow x-legal">
      <p className="eyebrow">LEGAL</p>
      <h2>Privacy Policy</h2>
      <p className="x-muted x-center">Last updated: {UPDATED}</p>

      <div className="ra-card">
        <p>
          PrepMate AI is a career-preparation tool. This page explains what
          information we handle, why, and what you can do about it.
        </p>

        <h3>What we store</h3>
        <ul>
          <li>
            <b>Account details:</b> your name, your email address, and your
            password in scrambled (hashed) form. We cannot read your password.
          </li>
          <li>
            <b>Mock interviews:</b> the role and level you chose, the questions,
            your answers, your scores and the AI feedback, including unfinished
            interviews, so you can see your history.
          </li>
          <li>
            <b>Usage records:</b> a note of which AI tool you used and when. We
            use it only to apply the daily limits and to keep the service
            running fairly.
          </li>
          <li>
            <b>Short-lived codes:</b> one-time codes for email verification and
            password reset, stored hashed and valid for a few minutes.
          </li>
        </ul>

        <h3>What we do not store</h3>
        <p>
          Resume files, resume text, job descriptions and generated learning
          roadmaps are processed to give you a result and are not saved on our
          servers.
        </p>

        <h3>Who receives your information</h3>
        <p>
          We share information only with the trusted service providers that
          help us run PrepMate AI, and only what is needed for the task:
        </p>
        <ul>
          <li>
            <b>Processing partners:</b> the text you submit to a tool (for
            example the role you type, your interview answers, resume text or a
            job description) is processed by the technology partners that
            generate your results. Please do not submit information you are not
            comfortable sharing.
          </li>
          <li>
            <b>Hosting and database providers</b>, who store and serve the
            data above for us.
          </li>
          <li>
            <b>Email delivery providers</b>, who deliver verification and
            password reset emails.
          </li>
          <li>
            <b>Font and content delivery providers</b>, who supply the
            typefaces of this site, so your browser contacts them when the page
            loads.
          </li>
        </ul>
        <p>We do not sell your personal information and we do not run advertising.</p>

        <h3>Cookies and browser storage</h3>
        <p>
          We use one essential cookie that keeps you signed in. Your browser
          also stores a sign-in token and, if you use the Learning Roadmap, the
          tasks you ticked. There are no analytics or advertising trackers.
        </p>

        <h3>Your choices</h3>
        <ul>
          <li>You can view your interview history inside the app at any time.</li>
          <li>You can change your password in Settings.</li>
          <li>
            You can delete your account in <b>Settings</b>. This permanently
            removes your account, interview history and usage records. Backups
            kept by our database provider may hold copies for a limited time
            before they expire.
          </li>
        </ul>

        <h3>Security</h3>
        <p>
          Passwords are hashed, sessions can be ended from the server, and
          sign-in attempts are rate-limited. No online service can promise
          perfect security, so please use a strong, unique password.
        </p>

        <h3>Children</h3>
        <p>PrepMate AI is not intended for children under 16.</p>

        <h3>Changes</h3>
        <p>
          We may update this page. The date at the top shows when it last
          changed.
        </p>

        <Contact />
      </div>
    </section>
  );
}

export function Terms() {
  return (
    <section className="ra-section x-narrow x-legal">
      <p className="eyebrow">LEGAL</p>
      <h2>Terms of Use</h2>
      <p className="x-muted x-center">Last updated: {UPDATED}</p>

      <div className="ra-card">
        <p>
          By creating an account or using PrepMate AI you agree to these terms.
          If you do not agree, please do not use the service.
        </p>

        <h3>1. The service</h3>
        <p>
          PrepMate AI offers AI-powered tools for career preparation: mock
          interviews, resume analysis, job matching and learning roadmaps.
        </p>

        <h3>2. Your account</h3>
        <ul>
          <li>Give accurate information and keep your password private.</li>
          <li>You are responsible for activity under your account.</li>
          <li>One account per person.</li>
        </ul>

        <h3>3. Acceptable use</h3>
        <p>You agree not to:</p>
        <ul>
          <li>attack, overload or try to break the service or its security;</li>
          <li>bypass or try to get around the daily limits;</li>
          <li>use bots or scripts to access the service in bulk;</li>
          <li>submit content you have no right to use, or anything unlawful.</li>
        </ul>

        <h3>4. Daily limits and availability</h3>
        <p>
          Each AI tool has a daily allowance per account. Limits can change.
          The service is provided on a best-effort basis and may be
          interrupted, changed or discontinued.
        </p>

        <h3>5. AI results are guidance, not guarantees</h3>
        <p>
          Scores, feedback and recommendations are generated by AI. They can
          be incomplete or wrong. They are for practice and learning only,
          are not professional advice, and do not predict or guarantee any
          hiring outcome. Please check important information yourself.
        </p>

        <h3>6. Your content</h3>
        <p>
          You keep ownership of what you submit. You allow us to process it,
          including by sharing it with the service providers described in the Privacy Policy, only to run the service
          for you. See the Privacy Policy for details.
        </p>

        <h3>7. Ending your use</h3>
        <p>
          You can delete your account at any time in Settings. We may suspend
          or close accounts that break these terms or put the service at risk.
        </p>

        <h3>8. Disclaimer and liability</h3>
        <p>
          The service is provided &ldquo;as is&rdquo;, without promises of
          accuracy or uninterrupted operation. To the extent the law allows, we
          are not liable for indirect or consequential losses, or for decisions
          you make based on AI results.
        </p>

        <h3>9. Changes</h3>
        <p>
          We may update these terms. Continuing to use the service after a
          change means you accept the new terms.
        </p>

        <Contact />
      </div>
    </section>
  );
}
