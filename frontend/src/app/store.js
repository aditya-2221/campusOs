import { configureStore } from "@reduxjs/toolkit";
import authReducer, { clearAuth } from "../features/auth/authSlice";
import { setAuthFailureHandler } from "../services/api";

export const store = configureStore({
    reducer: {
        auth: authReducer
    }
});

// If a token refresh fails (session expired/revoked), drop the user to login.
setAuthFailureHandler(() => store.dispatch(clearAuth()));
