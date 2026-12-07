
const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID;

export const checkExtension = () => {
    return new Promise((resolve) => {
        const runtime = globalThis.chrome?.runtime;

        if (!runtime?.sendMessage || !EXTENSION_ID) {
            resolve({
                installed: false,
                message: "CampusOS extension is unavailable."
            });
            return;
        }

        runtime.sendMessage(
            EXTENSION_ID,
            { type: "CHECK_EXTENSION" },
            (response) => {
                const error = runtime.lastError;

                if (error || !response?.success || !response?.installed) {
                    resolve({
                        installed: false,
                        message: "Please install the CampusOS ARK extension."
                    });
                    return;
                }
                

                resolve({
                    installed: true,
                    name: response.name,
                    version: response.version
                });
            }
        );
    });
};
