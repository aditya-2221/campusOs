
import mongoose from "mongoose";

const aiConversationSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true
        },

        title: {
            type: String,
            default: "New Conversation",
            trim: true,
            maxlength: 120
        },

        lastMessageAt: {
            type: Date,
            default: Date.now
        }
    },
    { timestamps: true }
);

aiConversationSchema.index({
    user: 1,
    lastMessageAt: -1
});

const AIConversation = mongoose.model(
    "AIConversation",
    aiConversationSchema
);

export default AIConversation;
