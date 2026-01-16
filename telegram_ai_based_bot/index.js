import express from "express";
import axios from "axios";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

/* -----------------------------
   ENV SETUP
-------------------------------- */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, ".env") });

console.log("BOT TOKEN:", process.env.BOT_TOKEN ? "✅ Loaded" : "❌ Missing");
console.log("GROQ KEY:", process.env.GROQ_API_KEY ? "✅ Loaded" : "❌ Missing");

/* -----------------------------
   APP SETUP
-------------------------------- */
const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const TELEGRAM_API = `https://api.telegram.org/bot${process.env.BOT_TOKEN}`;
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";

/* -----------------------------
   SEND TELEGRAM MESSAGE
-------------------------------- */
async function sendTelegram(chatId, text) {
  try {
    await axios.post(`${TELEGRAM_API}/sendMessage`, {
      chat_id: chatId,
      text,
    });
  } catch (err) {
    console.error("Telegram error:", err.response?.data || err.message);
  }
}

/* -----------------------------
   GROQ FUNCTION
-------------------------------- */
async function getGroqResponse(userMessage) {
  try {
    const response = await axios.post(
      GROQ_API_URL,
      {
        model: "llama-3.1-8b-instant",   // safer model
        messages: [
          { role: "system", content: "You are a helpful AI assistant." },
          { role: "user", content: userMessage },
        ],
        temperature: 0.6,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 10000,
      }
    );

    console.log("🔹 Groq raw response:", JSON.stringify(response.data, null, 2));

    if (!response.data?.choices?.length) {
      return "⚠️ Groq returned no response.";
    }

    return response.data.choices[0].message.content;
  } catch (err) {
    console.error("❌ Groq failed:", err.response?.data || err.message);
    return "⚠️ Groq API error.";
  }
}

/* -----------------------------
   WEBHOOK ENDPOINT
-------------------------------- */
app.post("/webhook", async (req, res) => {
  try {
    const message = req.body.message;
    if (!message || !message.text) return res.sendStatus(200);

    const chatId = message.chat.id;
    const userText = message.text;

    console.log("User:", userText);

    if (userText === "/start") {
      await sendTelegram(chatId, "👋 Hello! Ask me anything.");
      return res.sendStatus(200);
    }

    const aiReply = await getGroqResponse(userText);
    console.log("AI Reply:", aiReply);

    await sendTelegram(chatId, aiReply);
    res.sendStatus(200);
  } catch (err) {
    console.error("Webhook error:", err);
    res.sendStatus(200);
  }
});

/* -----------------------------
   HEALTH CHECK
-------------------------------- */
app.get("/", (req, res) => res.send("Server is alive 🚀"));

/* -----------------------------
   START SERVER
-------------------------------- */
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
