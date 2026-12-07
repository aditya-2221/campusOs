import { Link } from "react-router-dom";

const LAST_UPDATED = "7 December 2026";
const CONTACT_EMAIL = "your-email@example.com"; // TODO: replace with your contact email

const SECTIONS = [
    {
        id: "overview",
        title: "1. Overview",
        body: (
            <>
                <p>
                    CampusOS is a student dashboard for IIT (ISM) Dhanbad that brings together
                    attendance, marks, grades, study material, a timetable and an AI assistant.
                    This policy explains what data CampusOS and the CampusOS ARK browser extension
                    collect, why, and the choices you have.
                </p>
                <p>
                    CampusOS is an independent student project. It is not operated by, or
                    endorsed by, IIT (ISM) Dhanbad.
                </p>
            </>
        )
    },
    {
        id: "collect",
        title: "2. Information we collect",
        body: (
            <>
                <h4>Account information</h4>
                <ul>
                    <li>Full name, email address, admission number and branch.</li>
                    <li>Your password, stored only as a salted hash. We never store it in plain text.</li>
                    <li>Optional profile details: profile picture, social links (GitHub, LinkedIn, portfolio) and your public-profile setting.</li>
                </ul>

                <h4>Academic data from ARK</h4>
                <p>
                    When you choose to sync, the CampusOS ARK extension reads academic pages you
                    are already signed in to on <code>ark.iitism.ac.in</code> and sends the
                    following to CampusOS:
                </p>
                <ul>
                    <li>Attendance (courses, classes held, present and absent counts).</li>
                    <li>Marks and grade sheets (including grade-sheet PDFs, which are parsed in your browser).</li>
                    <li>Your ARK admission number, used only to confirm it matches your CampusOS account.</li>
                </ul>
                <p>
                    <strong>The extension does not read, collect or store your ARK password.</strong>{" "}
                    It only works on ARK pages and only when you trigger a sync or verification.
                </p>

                <h4>Content you add</h4>
                <ul>
                    <li>Attendance targets you set for each course.</li>
                    <li>Timetable files (PDF, JPG or PNG) and the entries you review and save.</li>
                    <li>Study Hub files and folders you upload, and any reports you submit about study material.</li>
                    <li>Messages and quiz activity in the AI Assistant.</li>
                </ul>

                <h4>Technical data</h4>
                <ul>
                    <li>A refresh-token cookie that keeps you signed in, and a short-lived access token.</li>
                    <li>Standard server logs (such as IP address and request time) used for security and debugging.</li>
                </ul>
            </>
        )
    },
    {
        id: "use",
        title: "3. How we use your information",
        body: (
            <ul>
                <li>To sign you in and keep your account secure.</li>
                <li>To show your attendance, marks, grades and CGPA, and calculate targets.</li>
                <li>To extract your timetable and show today&apos;s classes.</li>
                <li>To power Study Hub and the AI Assistant, including answering questions and generating quizzes from your material.</li>
                <li>To let other students find you in Student Discovery when your profile is public.</li>
                <li>To prevent abuse and fix problems.</li>
            </ul>
        )
    },
    {
        id: "sharing",
        title: "4. Who we share data with",
        body: (
            <>
                <p>We do not sell your personal data and we do not use it for advertising. We share data only with the service providers needed to run CampusOS:</p>
                <ul>
                    <li><strong>Google Gemini API</strong>: your timetable files, AI Assistant messages and study material text are sent to Google to extract timetable entries, answer questions and generate quizzes.</li>
                    <li><strong>Cloudinary</strong>: stores uploaded files such as your profile picture, timetable and Study Hub files.</li>
                    <li><strong>MongoDB database host</strong>: stores your account and academic records.</li>
                    <li><strong>Hosting providers</strong>: serve the website and API.</li>
                </ul>
                <p>
                    <strong>Public profile:</strong> if your profile is public, your name, branch,
                    profile picture and social links can be seen by other signed-in students and
                    through your public profile link. You can switch this off in Settings.
                </p>
                <p>We may disclose data if required by law.</p>
            </>
        )
    },
    {
        id: "extension",
        title: "5. Browser extension",
        body: (
            <ul>
                <li>It requests access only to <code>https://ark.iitism.ac.in/*</code> and the CampusOS website, plus the <code>tabs</code> permission to find the ARK tab.</li>
                <li>It does not track your browsing, read other websites or run in the background to collect data.</li>
                <li>Data it reads is sent only to the CampusOS servers, over HTTPS, to your own account.</li>
                <li>You can remove the extension at any time from your browser&apos;s extension settings.</li>
            </ul>
        )
    },
    {
        id: "retention",
        title: "6. Storage and retention",
        body: (
            <>
                <p>
                    We keep your data while your account is active. Study Hub files you remove are
                    marked for deletion and then cleaned up from storage by a background job.
                    When you delete your account, we delete your personal data, except where we
                    must keep something for security or legal reasons.
                </p>
                <p>
                    Data is sent over HTTPS and passwords are hashed. No system is perfectly
                    secure, so we cannot guarantee absolute security.
                </p>
            </>
        )
    },
    {
        id: "rights",
        title: "7. Your choices and rights",
        body: (
            <ul>
                <li>View and update your profile details in Profile and Settings.</li>
                <li>Make your profile private at any time.</li>
                <li>Change or delete attendance targets, timetable entries and study files you uploaded.</li>
                <li>Request a copy of your data, a correction, or deletion of your account by emailing us.</li>
                <li>Uninstall the extension to stop all ARK syncing.</li>
            </ul>
        )
    },
    {
        id: "children",
        title: "8. Children",
        body: (
            <p>
                CampusOS is meant for university students and is not directed at children under 13.
            </p>
        )
    },
    {
        id: "changes",
        title: "9. Changes to this policy",
        body: (
            <p>
                We may update this policy as CampusOS changes. The &quot;Last updated&quot; date
                above will change, and for significant changes we will notify you in the app.
            </p>
        )
    },
    {
        id: "contact",
        title: "10. Contact",
        body: (
            <p>
                Questions or requests about your data? Email{" "}
                <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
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
                    <span className="pp-grad">Privacy</span> Policy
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
