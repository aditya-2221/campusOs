
export default function CaptchaVerification() {
    const openArk = () => {
        window.open(
            "https://ark.iitism.ac.in/",
            "_blank",
            "noopener,noreferrer"
        );
    };

    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-5">
            <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-8 shadow-xl">
                <h1 className="text-3xl font-bold text-white">
                    CampusOS
                </h1>

                <p className="mt-3 text-slate-400">
                    Connect your ARK account to access your academic dashboard.
                </p>

                <div className="mt-8 rounded-xl border border-slate-700 bg-slate-800 p-5">
                    <h2 className="font-semibold text-white">
                        Connect your ARK account
                    </h2>

                    <p className="mt-2 text-sm text-slate-400">
                        Sign in directly on the official ARK portal.
                        Your credentials will not pass through CampusOS.
                    </p>

                    <button
                        onClick={openArk}
                        className="mt-6 w-full rounded-lg bg-blue-600 py-3 font-semibold text-white hover:bg-blue-500"
                    >
                        Open ARK Login
                    </button>
                </div>

                <p className="mt-6 text-center text-xs text-slate-500">
                    ARK authentication and academic-data synchronization
                    are not yet connected.
                </p>
            </div>
        </div>
    );
}
