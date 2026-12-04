
import api from "./api";

const EXTENSION_ID = import.meta.env.VITE_EXTENSION_ID;

export const verifyArkIdentity = async () => {
    if (!EXTENSION_ID) {
        throw new Error("CampusOS extension ID is not configured.");
    }

    const runtime = globalThis.chrome?.runtime;

    if (!runtime?.sendMessage) {
        throw new Error(
            "CampusOS ARK extension is unavailable. Check that it is enabled in Brave."
        );
    }

    let extensionResponse;

    try {
        extensionResponse = await runtime.sendMessage(
            EXTENSION_ID,
            { type: "GET_ARK_IDENTITY" }
        );
    } catch (error) {
        throw new Error(
            "Unable to communicate with CampusOS extension."
        );
    }

    if (!extensionResponse?.success) {
        throw new Error(
            extensionResponse?.message || "Could not read your ARK identity."
        );
    }

    const { data } = await api.post("/ark/verify", {
        admissionNumber: extensionResponse.admissionNumber
    });

    return data;
};
