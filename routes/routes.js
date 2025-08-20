const express = require("express");
const router = express.Router();
const Chat = require("../models/chatModel");
const jwt = require("jsonwebtoken");
const OpenAI = require("openai");

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

// Middleware to verify JWT
const authMiddleware = (req, res, next) => {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ message: "No token provided" });

    try {
        const decoded = jwt.verify(token, "keshukumar1909");
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(403).json({ message: "Invalid token" });
    }
};

// Chat route
router.post("/", authMiddleware, async (req, res) => {
    const { message } = req.body;

    try {
        // Find or create a chat for this user
        let chat = await Chat.findOne({ userId: req.user.id });
        if (!chat) {
            chat = await Chat.create({ userId: req.user.id, messages: [] });
        }

        // Save user message
        chat.messages.push({ role: "user", content: message });

        // Call LLM
        const response = await client.chat.completions.create({
            model: "gpt-4o-mini",   // or gpt-4o, gpt-3.5, etc.
            messages: chat.messages.map(m => ({ role: m.role, content: m.content }))
        });

        const assistantMessage = response.choices[0].message.content;

        // Save assistant response
        chat.messages.push({ role: "assistant", content: assistantMessage });
        await chat.save();

        return res.status(200).json({ reply: assistantMessage, chat });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Something went wrong" });
    }
});

module.exports = router;
