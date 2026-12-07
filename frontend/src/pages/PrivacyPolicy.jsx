import { Link } from "react-router-dom";

const LAST_UPDATED = "December 7, 2026";
const CONTACT_EMAIL = "adityasharma8671@gmail.com";

const SECTIONS = [
    {
        id: "introduction",
        title: "1. Introduction",
        body: (
            <>
                <p>
                    CampusOS ARK Sync is a browser extension that helps students synchronize their
                    academic information from the IIT (ISM) Dhanbad ARK portal to their CampusOS
                    dashboard.
                </p>
                <p>
                    This policy explains what information the extension accesses, how it is used,
                    and how it is handled.
                </p>
            </>
        )
    },
    {
        id: "information",
        title: "2. Information We Access",
        body: (
            <>
                <p>With the student&apos;s action, the extension may access:</p>
                <ul>
                    <li>Academic information, including attendance records, marks, grades, and course details.</li>
                    <li>Information available through the student&apos;s authenticated ARK portal session.</li>
                    <li>Browser tab information required to identify and communicate with ARK portal tabs.</li>
                </ul>
            </>
        )
    },
    {
        id: "use",
        title: "3. How We Use Information",
        body: (
            <>
                <p>The accessed information is used exclusively to:</p>
                <ul>
                    <li>Retrieve student-authorized academic records.</li>
                    <li>Organize academic information by semester and academic year.</li>
                    <li>Synchronize academic records with the student&apos;s CampusOS account.</li>
                    <li>Display synchronized information on the CampusOS dashboard.</li>
                </ul>
            </>
        )
    },
    {
        id: "sharing",
        title: "4. Data Sharing",
        body: (
            <>
                <p>
                    Academic information synchronized through the extension is transmitted to
                    CampusOS services to provide the requested dashboard functionality.
                </p>
                <p>We do not sell student academic information or use it for advertising.</p>
            </>
        )
    },
    {
        id: "security",
        title: "5. Data Storage and Security",
        body: (
            <>
                <p>
                    Academic information may be stored in the CampusOS backend to support dashboard
                    functionality.
                </p>
                <p>
                    We take reasonable measures to protect information against unauthorized access,
                    alteration, or disclosure.
                </p>
            </>
        )
    },
    {
        id: "control",
        title: "6. User Control",
        body: (
            <>
                <p>
                    Students initiate synchronization and should only synchronize their own
                    academic information.
                </p>
                <p>
                    Students can stop using the extension at any time. They may contact us to
                    request information about their stored data or request its deletion.
                </p>
            </>
        )
    },
    {
        id: "third-party",
        title: "7. Third-Party Services",
        body: (
            <p>
                The extension interacts with the IIT (ISM) Dhanbad ARK portal and CampusOS
                services. Their respective privacy practices may also apply.
            </p>
        )
    },
    {
        id: "changes",
        title: "8. Changes to This Policy",
        body: (
            <p>
                This policy may be updated when the extension&apos;s functionality or data
                practices change. Updates will be published on this page.
            </p>
        )
    },
    {
        id: "contact",
        title: "9. Contact",
        body: (
            <>
                <p>For privacy-related questions or data deletion requests, contact:</p>
                <p>
                    Email: <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                </p>
            </>
        )
    },
    {
        id: "disclaimer",
        title: "10. Disclaimer",
        body: (
            <p>
                CampusOS ARK Sync is an independent student-developed project. It is not
                officially affiliated with, endorsed by, or maintained by IIT (ISM) Dhanbad.
            </p>
        )
    }
];

const PrivacyPolicy = () => (
    <main className="pp-root">
        <style>{styles}</style>

        <div className="pp-wrap">
            <Link to="/login" className="pp-back">← Back to CampusOS</Link>

            <header className="pp-head">
                <p className="pp-eyebrow">{"// legal"}</p>
                <h1>
                    <span className="pp-grad">Privacy</span> Policy – CampusOS ARK Sync
                </h1>
                <p className="pp-updated">Last updated: {LAST_UPDATED}</p>
            </header>

            <nav className="pp-toc" aria-label="Contents">
                {SECTIONS.map((s) => (
                    <a key={s.id} href={`#${s.id}`}>{s.title.replace(/^\d+\.\s/, "")}</a>
                ))}
            </nav>

            {SECTIONS.map((s) => (
                <section key={s.id} id={s.id} className="pp-card">
                    <h2>{s.title}</h2>
                    {s.body}
                </section>
            ))}
        </div>
    </main>
);

const styles = `
.pp-root {
    min-height: 100vh;
    background: #0b0d17;
    color: #cbd0e2;
    font-family: Inter, system-ui, -apple-system, "Segoe UI", sans-serif;
    line-height: 1.65;
    padding: 40px 16px 80px;
}
.pp-wrap { max-width: 820px; margin: 0 auto; }
.pp-back { display: inline-block; color: #8b93b0; font-size: 13px; text-decoration: none; margin-bottom: 24px; }
.pp-back:hover { color: #fff; }
.pp-eyebrow { font-family: ui-monospace, Menlo, Consolas, monospace; color: #22d3ee; font-size: 13px; margin: 0 0 6px; }
.pp-head h1 { font-size: 38px; margin: 0 0 8px; color: #fff; letter-spacing: -0.02em; }
.pp-grad { background: linear-gradient(135deg, #a78bfa, #60a5fa 55%, #22d3ee); -webkit-background-clip: text; background-clip: text; color: transparent; }
.pp-updated { color: #8b93b0; font-size: 13px; margin: 0 0 24px; }
.pp-toc { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 28px; }
.pp-toc a { font-size: 12px; color: #aab1cc; text-decoration: none; padding: 5px 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.03); }
.pp-toc a:hover { color: #fff; border-color: rgba(96,165,250,0.5); }
.pp-card { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 22px 24px; margin-bottom: 16px; scroll-margin-top: 20px; }
.pp-card h2 { font-size: 18px; color: #fff; margin: 0 0 12px; }
.pp-card h4 { font-size: 14px; color: #e5e8f5; margin: 16px 0 6px; }
.pp-card p { margin: 0 0 12px; font-size: 14.5px; }
.pp-card ul { margin: 0 0 12px; padding-left: 20px; font-size: 14.5px; }
.pp-card li { margin-bottom: 6px; }
.pp-card strong { color: #fff; }
.pp-card a { color: #60a5fa; }
.pp-card code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12.5px; background: rgba(255,255,255,0.07); padding: 1px 6px; border-radius: 5px; color: #a5f3fc; }
@media (max-width: 560px) {
    .pp-head h1 { font-size: 30px; }
    .pp-card { padding: 18px 16px; }
}
`;

export default PrivacyPolicy;