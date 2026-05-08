import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { MessageSquare, Send, X, User, Bot, Loader2, Headset } from "lucide-react";
import { chatWithAI } from "../lib/gemini";
import { auth, db } from "../firebase";
import { useAuthState } from "react-firebase-hooks/auth";
import { collection, addDoc, onSnapshot, query, orderBy, serverTimestamp, setDoc, doc, updateDoc, increment } from "firebase/firestore";
import { ChatMessage, ChatSession } from "../types";
import { cn } from "../lib/utils";
import { handleFirestoreError, OperationType } from "../lib/firebaseUtils";

export default function AIAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [user] = useAuthState(auth);
  const [messages, setMessages] = useState<{ role: "assistant" | "user"; text: string; id: string }[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<"ai" | "admin">("ai");
  const [adminMessages, setAdminMessages] = useState<ChatMessage[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, adminMessages]);

  // Firestore subscription for admin chat
  useEffect(() => {
    if (mode === "admin" && user) {
      const q = query(
        collection(db, "chat_sessions", user.uid, "messages"),
        orderBy("createdAt", "asc")
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatMessage));
        setAdminMessages(msgs);
        
        // Reset unread count for user when they view messages
        updateDoc(doc(db, "chat_sessions", user.uid), {
          unreadCountByUser: 0
        }).catch(() => {}); // Ignore error if session doesn't exist yet
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, `chat_sessions/${user.uid}/messages`);
      });
      
      return () => unsubscribe();
    }
  }, [mode, user]);

  const handleSendMessage = async () => {
    if (!inputValue.trim()) return;

    const text = inputValue;
    setInputValue("");

    if (mode === "ai") {
      const newUserMsg = { role: "user" as const, text, id: Date.now().toString() };
      setMessages(prev => [...prev, newUserMsg]);
      
      setIsLoading(true);
      
      // Check for handoff keywords
      const lowerText = text.toLowerCase();
      if (lowerText.includes("talk to admin") || lowerText.includes("help") || lowerText.includes("human support")) {
        const handoffMsg = { role: "assistant" as const, text: "Connecting you to admin support now...", id: (Date.now() + 1).toString() };
        setMessages(prev => [...prev, handoffMsg]);
        
        // Switch to admin mode after a short delay
        setTimeout(() => {
          if (user) {
            setMode("admin");
            initializeAdminChat();
          } else {
            const errorMsg = { role: "assistant" as const, text: "Please sign in to connect with our admin support team.", id: (Date.now() + 2).toString() };
            setMessages(prev => [...prev, errorMsg]);
          }
          setIsLoading(false);
        }, 1500);
        return;
      }

      // Gemini Response
      const history = messages.map(m => ({
        role: m.role === "user" ? "user" as const : "model" as const,
        parts: [{ text: m.text }]
      }));
      
      const aiResponse = await chatWithAI(text, history);
      setIsLoading(false);
      
      setMessages(prev => [...prev, { role: "assistant", text: aiResponse, id: Date.now().toString() }]);
    } else {
      // Admin Chat
      if (!user) return;
      
      try {
        const sessionRef = doc(db, "chat_sessions", user.uid);
        
        // Ensure session exists
        await setDoc(sessionRef, {
          id: user.uid,
          userName: user.displayName || "User",
          userEmail: user.email || "No Email",
          lastMessage: text,
          lastMessageAt: serverTimestamp(),
          status: "active",
          unreadCountByAdmin: (adminMessages.length > 0 ? 1 : 1) // Simple increment logic needed
        }, { merge: true });

        await addDoc(collection(db, "chat_sessions", user.uid, "messages"), {
          senderId: user.uid,
          senderName: user.displayName || "User",
          text,
          createdAt: serverTimestamp(),
          isAdmin: false
        });
        
        // Increment admin unread count manually since we don't have atomic increment here easily without doc
        // Actually Firestore has increment
        await updateDoc(sessionRef, {
          unreadCountByAdmin: increment(1)
        });

      } catch (error) {
        console.error("Chat Error:", error);
        handleFirestoreError(error, OperationType.WRITE, `chat_sessions/${user.uid}`);
      }
    }
  };

  const initializeAdminChat = async () => {
    if (!user) return;
    try {
      const sessionRef = doc(db, "chat_sessions", user.uid);
      await setDoc(sessionRef, {
        id: user.uid,
        userName: user.displayName || "User",
        userEmail: user.email || "No Email",
        lastMessage: "User requested human support",
        lastMessageAt: serverTimestamp(),
        unreadCountByUser: 0,
        unreadCountByAdmin: 1,
        status: "active"
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `chat_sessions/${user.uid}`);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-[1000]">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9, transformOrigin: "bottom right" }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className="mb-4 w-96 max-w-[calc(100vw-48px)] bg-white rounded-[32px] shadow-2xl border border-orange-100 overflow-hidden flex flex-col h-[500px]"
          >
            {/* Header */}
            <div className="p-6 bg-orange-600 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-white/20 rounded-2xl flex items-center justify-center">
                  {mode === "ai" ? <Bot className="w-6 h-6" /> : <Headset className="w-6 h-6" />}
                </div>
                <div>
                  <h3 className="font-bold tracking-tight">
                    {mode === "ai" ? "Gemini Assistant" : "Admin Support"}
                  </h3>
                  <div className="flex items-center space-x-2">
                    <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></div>
                    <span className="text-[10px] font-bold uppercase tracking-widest opacity-80">Online</span>
                  </div>
                </div>
              </div>
              <button 
                onClick={() => setIsOpen(false)}
                className="p-2 hover:bg-white/10 rounded-xl transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Switcher if in Admin Mode */}
            {mode === "admin" && (
              <div className="px-6 py-2 bg-orange-50 border-b border-orange-100 flex justify-center">
                <button 
                  onClick={() => setMode("ai")}
                  className="text-xs font-bold text-orange-600 hover:underline"
                >
                  Return to AI Assistant
                </button>
              </div>
            )}

            {/* Messages */}
            <div 
              ref={scrollRef}
              className="flex-grow overflow-y-auto p-6 space-y-4 bg-orange-50/10 scrollbar-hide"
            >
              {mode === "ai" ? (
                <>
                  <div className="flex justify-start">
                    <div className="max-w-[80%] bg-white p-4 rounded-2xl rounded-tl-none shadow-sm border border-orange-50 text-sm text-gray-700 font-medium leading-relaxed">
                      Hello! I'm your DishSpot Roxas assistant. How can I help you discover great food today?
                    </div>
                  </div>
                  {messages.map((m) => (
                    <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                      <div className={cn(
                        "max-w-[80%] p-4 rounded-2xl text-sm font-medium leading-relaxed shadow-sm",
                        m.role === "user" 
                          ? "bg-orange-600 text-white rounded-tr-none" 
                          : "bg-white text-gray-700 border border-orange-50 rounded-tl-none"
                      )}>
                        {m.text}
                      </div>
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex justify-start animate-pulse">
                      <div className="bg-white p-4 rounded-2xl rounded-tl-none border border-orange-50">
                        <Loader2 className="w-5 h-5 text-orange-600 animate-spin" />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="flex justify-center mb-6">
                    <span className="px-4 py-1.5 bg-orange-100 text-orange-600 text-[10px] font-bold uppercase tracking-widest rounded-full">
                      Chat with Admin
                    </span>
                  </div>
                  {adminMessages.map((m) => (
                    <div key={m.id} className={cn("flex", !m.isAdmin ? "justify-end" : "justify-start")}>
                      <div className={cn(
                        "max-w-[80%] p-4 rounded-2xl text-sm font-medium leading-relaxed shadow-sm",
                        !m.isAdmin 
                          ? "bg-orange-600 text-white rounded-tr-none" 
                          : "bg-white text-gray-700 border border-orange-50 rounded-tl-none"
                      )}>
                        {m.text}
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Input */}
            <div className="p-6 pt-2 shrink-0">
              <div className="relative group">
                <input 
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
                  placeholder="Type your message..."
                  className="w-full pl-6 pr-14 py-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-orange-600 font-medium text-gray-900 shadow-inner group-hover:bg-white transition-all disabled:opacity-50"
                  disabled={isLoading}
                />
                <button 
                  onClick={handleSendMessage}
                  disabled={isLoading || !inputValue.trim()}
                  className="absolute right-2 top-2 bottom-2 w-10 bg-orange-600 text-white rounded-xl flex items-center justify-center hover:bg-orange-700 transition-all disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={() => setIsOpen(!isOpen)}
        className="w-16 h-16 bg-orange-600 text-white rounded-[24px] shadow-2xl flex items-center justify-center hover:bg-orange-700 transition-all relative group"
      >
        <AnimatePresence mode="wait">
          {isOpen ? (
            <motion.div
              key="close"
              initial={{ rotate: -90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: 90, opacity: 0 }}
            >
              <X className="w-8 h-8" />
            </motion.div>
          ) : (
            <motion.div
              key="chat"
              initial={{ rotate: 90, opacity: 0 }}
              animate={{ rotate: 0, opacity: 1 }}
              exit={{ rotate: -90, opacity: 0 }}
            >
              <MessageSquare className="w-8 h-8" />
            </motion.div>
          )}
        </AnimatePresence>
        
        {/* Unread Indicator if user has messages from admin */}
        {!isOpen && user && (
          <UnreadBadge userId={user.uid} />
        )}
      </motion.button>
    </div>
  );
}

function UnreadBadge({ userId }: { userId: string }) {
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, "chat_sessions", userId), (snapshot) => {
      if (snapshot.exists()) {
        setUnread(snapshot.data().unreadCountByUser || 0);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `chat_sessions/${userId}`);
    });
    return () => unsubscribe();
  }, [userId]);

  if (unread === 0) return null;

  return (
    <div className="absolute -top-2 -right-2 w-6 h-6 bg-red-600 text-white text-[10px] font-black flex items-center justify-center rounded-full border-2 border-white">
      {unread}
    </div>
  );
}
