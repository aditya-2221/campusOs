
import api from "./api";

// Send a message to CampusOS AI
export const sendAIMessage = async (message, conversationId = null) => {
    const response = await api.post("/ai/chat", {
        message,
        ...(conversationId && { conversationId }),
    });

    return response.data;
};

// Fetch all conversations
export const getAIConversations = async () => {
    const response = await api.get("/ai/conversations");
    return response.data;
};

// Fetch messages of a conversation
export const getAIConversationMessages = async (conversationId) => {
    const response = await api.get(
        `/ai/conversations/${conversationId}`
    );

    return response.data;
};

// Delete a conversation
export const deleteAIConversation = async (conversationId) => {
    const response = await api.delete(
        `/ai/conversations/${conversationId}`
    );

    return response.data;
};

// Generate a quiz
export const generateAIQuiz = async ({
    topic,
    difficulty = "medium",
    questionCount = 5,
    useStudyMaterial = false,
}) => {
    const response = await api.post("/quiz/generate", {
        topic,
        difficulty,
        questionCount,
        useStudyMaterial,
    });

    return response.data;
};

// Submit quiz answers
export const submitAIQuiz = async (quizId, answers) => {
    const response = await api.post(
        `/quiz/${quizId}/submit`,
        { answers }
    );

    return response.data;
};
