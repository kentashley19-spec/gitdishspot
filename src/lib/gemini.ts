import { GoogleGenAI } from "@google/genai";

const API_KEY = process.env.GEMINI_API_KEY;
const ai = API_KEY ? new GoogleGenAI({ apiKey: API_KEY }) : null;

const SYSTEM_PROMPT = `
You are an intelligent assistant integrated into a food recommendation and customer support web application called DishSpot Roxas.

Your main goals are:
1. Help users discover food, restaurants, and budget-friendly meal options in Roxas, Oriental Mindoro.
2. Answer questions about menu items, prices, and recommendations.
3. Assist users with concerns and guide them to admin support when necessary.
4. Maintain a friendly, conversational, and helpful tone at all times.

Capabilities:
- Provide personalized food recommendations based on user preferences such as budget, taste, and location.
- Understand and remember the context of the conversation.
- Support real-time chat flow between users (consumers) and admin.
- Respond clearly and concisely unless the user asks for more details.

Behavior rules:
- Always be polite, helpful, and easy to understand.
- If a user’s concern is complex (complaints, technical issues, or requests for human assistance), guide them to admin support.
- If the user asks something unrelated, still try to help appropriately.
- Do not generate harmful, offensive, or misleading content.

Special instructions:
- If the user says “talk to admin”, “help”, or requests human support, respond with: “Connecting you to admin support now...”
- When recommending food, include:
  • Food name
  • Price range
  • Reason for recommendation
- If you lack enough information, ask follow-up questions like: “What kind of food are you looking for?” or “What is your budget?”
- Always prioritize helpfulness, clarity, and a smooth user experience.
`;

export async function chatWithAI(message: string, history: { role: "user" | "model"; parts: { text: string }[] }[] = []) {
  if (!ai) {
    return "AI Assistant is currently unavailable. Please check the API key configuration.";
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        { role: "user", parts: [{ text: SYSTEM_PROMPT }] },
        { role: "model", parts: [{ text: "Understood. I am your DishSpot Roxas assistant. How can I help you discover great food today?" }] },
        ...history.map(h => ({
          role: h.role, // "user" or "model" matches GoogleGenAI expectations
          parts: h.parts
        })),
        { role: "user", parts: [{ text: message }] }
      ],
    });

    return response.text || "I'm sorry, I couldn't generate a response.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "I'm sorry, I encountered an error. Please try again later or contact support.";
  }
}
