const express = require('express');
const app = express();
const mongoose = require('mongoose');
const User = require('./models/userModel.js');
const bcrypt = require('bcryptjs');
const jwt = require("jsonwebtoken");
const Chat = require('./models/chatModel.js'); // chat model
require('dotenv').config();
const cors = require('cors');

// 👉 Import Google Gemini SDK
const { GoogleGenerativeAI } = require("@google/generative-ai");

// Configure Gemini with your API key
const genAI = new GoogleGenerativeAI(process.env.OPENAI_API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

// Middleware
app.use(express.json());
app.use(cors({ credentials: true }));

// ---------------- AUTH MIDDLEWARE ----------------
const authMiddleware = (req, res, next) => {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ message: "No token provided" });

    try {
        const decoded = jwt.verify(token, "mySuperSecretKey"); // same secret as signup
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(403).json({ message: "Invalid token" });
    }
};

// ---------------- ROUTES ----------------
app.get("/", (req, res) => {
    res.send("Hello keshu");
});

// ---------------- SIGNUP ----------------
app.post('/signup', async (req, res) => {
    const { email, password, name } = req.body;

    try {
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ message: "User already exists, please login" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = await User.create({ email, password: hashedPassword, name });

        const token = jwt.sign(
            { id: newUser._id, email: newUser.email },
            "mySuperSecretKey",
            { expiresIn: "1h" }
        );

        return res.status(201).json({
            message: "User signup successful",
            token,
            user: newUser
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: "Internal Server Error" });
    }
});

// ---------------- LOGIN ----------------
app.post('/login', async (req, res) => {
    const { email, password } = req.body;

    try {
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ message: "User does not exist, please signup" });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid credentials" });
        }

        const token = jwt.sign(
            { id: user._id, email: user.email },
            "mySuperSecretKey",
            { expiresIn: "1h" }
        );

        return res.status(200).json({
            message: "Login successful",
            token,
            user
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ message: "Internal Server Error" });
    }
});

// ---------------- CHAT ROUTE ----------------
app.post("/chat", authMiddleware, async (req, res) => {
    const { message } = req.body;

    try {
        let chat = await Chat.findOne({ userId: req.user.id });
        if (!chat) {
            chat = await Chat.create({ userId: req.user.id, messages: [] });
        }

        // Save user message
        chat.messages.push({ role: "user", content: message });

        // Format for Gemini
        const history = chat.messages.map(m => ({
            role: m.role === "user" ? "user" : "model",
            parts: [{ text: m.content }]
        }));

        // Call Gemini
        const result = await model.generateContent({ contents: history });
        const assistantMessage = result.response.text();

        // Save assistant message
        chat.messages.push({ role: "assistant", content: assistantMessage });
        await chat.save();

        return res.status(200).json({ reply: assistantMessage, chat });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Something went wrong" });
    }
});

// ---------------- GET CHAT HISTORY ----------------
app.get("/chat/history", authMiddleware, async (req, res) => {
    try {
        const chat = await Chat.findOne({ userId: req.user.id });
        if (!chat) {
            return res.status(200).json({ messages: [] });
        }
        return res.status(200).json(chat.messages);
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: "Something went wrong" });
    }
});

// ---------------- SERVER ----------------
app.listen(3000, async () => {
    try {
        await mongoose.connect('mongodb+srv://keshukumar1909:qsosHCAipyJMCKHb@chatbot.wxnwcjl.mongodb.net/?retryWrites=true&w=majority&appName=chatbot')
        console.log("Connected to db Successfully");
    } catch (err) {
        console.log("Something went wrong", err);
    }
    console.log("Server running on port 3000");
});
