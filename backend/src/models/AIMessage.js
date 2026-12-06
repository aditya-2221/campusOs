
import mongoose from "mongoose";

const aiMessageSchema = new mongoose.Schema(
    {
        conversation: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AIConversation",
            required: true,
            index: true
        },

        role: {
            type: String,
            enum: ["user", "assistant"],
            required: true
        },

        content: {
            type: String,
            required: true,
            trim: true
        }
    },
    { timestamps: true }
);

aiMessageSchema.index({
    conversation: 1,
    createdAt: 1
});

const AIMessage = mongoose.model("AIMessage", aiMessageSchema);

export default AIMessage;
