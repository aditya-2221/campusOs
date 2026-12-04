
const axios = require("axios");
const cheerio = require("cheerio");

const ARK_BASE_URL = "https://ark.iitism.ac.in";

async function inspectLoginForm() {
    try {
        const response = await axios.get(`${ARK_BASE_URL}/`);
        const $ = cheerio.load(response.data);

        const form = $("form#login");

        const fields = [];

        form.find("input").each((_, element) => {
            fields.push({
                name: $(element).attr("name") || null,
                type: $(element).attr("type") || "text"
            });
        });

        return {
            success: true,
            action: form.attr("action"),
            method: form.attr("method"),
            fields
        };
    } catch (error) {
        return {
            success: false,
            message: "Unable to inspect ARK login form"
        };
    }
}

const getCaptchaChallenge = async () => {
    try {
        const response = await axios.get(`${ARK_BASE_URL}/`, {
            timeout: 10000
        });

        const $ = cheerio.load(response.data);

        const form = $("form#login");
        const question = form
            .find('input[name="mathcaptcha"]')
            .prev("label")
            .text()
            .trim();

        if (!form.length || !question) {
            throw new Error("ARK CAPTCHA challenge not found");
        }

        return {
            success: true,
            question
        };

    } catch (error) {
        return {
            success: false,
            message: error.message
        };
    }
};




const checkArkAvailability = async () => {
    try {
        const response = await axios.get(`${ARK_BASE_URL}/home`, {
            timeout: 10000,
            validateStatus: () => true
        });

        return {
            status: response.status,
            contentType: response.headers["content-type"],
            reachable: response.status < 500,
            response: response.data
        };

    } catch (error) {
        return {
            reachable: false,
            error: error.message
        };
    }
};
const checkLoginPage = async () => {
    try {
        const response = await axios.get(
            `${ARK_BASE_URL}/`,
            {
                timeout: 10000,
                validateStatus: () => true
            }
        );

        return {
            status: response.status,
            contentType: response.headers["content-type"],
            pageReceived: typeof response.data === "string",
            pageLength: typeof response.data === "string"
                ? response.data.length
                : null
        };
    } catch (error) {
        return {
            error: error.message
        };
    }
};


const inspectLoginSession = async () => {
    try {
        const response = await axios.get(`${ARK_BASE_URL}/`, {
            timeout: 10000,
            validateStatus: () => true
        });

        // Extract cookie names only. Never expose cookie values.
        const cookies = response.headers["set-cookie"] || [];

        const cookieNames = cookies.map(cookie =>
            cookie.split(";")[0].split("=")[0]
        );

        return {
            status: response.status,
            cookieNames,
            hasSetCookie: cookies.length > 0,
            contentType: response.headers["content-type"]
        };

    } catch (error) {
        return { error: error.message };
    }
};

module.exports = {
    checkArkAvailability,
    checkLoginPage,
    inspectLoginSession,
    getCaptchaChallenge,
    inspectLoginForm
};
