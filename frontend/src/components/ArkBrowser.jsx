
export default function ArkBrowser() {
    return (
        <div className="min-h-screen w-screen bg-slate-950 p-6">
            <h1 className="mb-2 text-3xl font-bold text-white">
                CampusOS
            </h1>

            <p className="mb-6 text-slate-400">
                Connect your ARK account
            </p>

            <div className="h-[calc(100vh-140px)] w-full overflow-hidden rounded-xl border border-slate-700 bg-white">
                <iframe
                    src="https://ark.iitism.ac.in/"
                    title="ARK Portal"
                    style={{
                        display: "block",
                        width: "100%",
                        height: "100%",
                        border: "none",
                    }}
                />
            </div>
        </div>
    );
}
