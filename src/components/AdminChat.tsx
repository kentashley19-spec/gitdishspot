import { useState, useEffect, useRef } from "react";
import { db } from "../firebase";
import { collection, onSnapshot, query, orderBy, serverTimestamp, doc, updateDoc, addDoc, limit, increment } from "firebase/firestore";
import { ChatSession, ChatMessage } from "../types";
import { cn } from "../lib/utils";
import { Send, User, MessageSquare, Clock } from "lucide-react";
import { handleFirestoreError, OperationType } from "../lib/firebaseUtils";

export default function AdminChat() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query(
      collection(db, "chat_sessions"),
      orderBy("lastMessageAt", "desc"),
      limit(50)
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const sess = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatSession));
      setSessions(sess);
      setError(null);
    }, (error) => {
      console.warn("Permission denied for AdminChat list:", error);
      setError("You do not have permission to view support chats. Only administrators can access this section.");
    });
    
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      const q = query(
        collection(db, "chat_sessions", selectedSessionId, "messages"),
        orderBy("createdAt", "asc")
      );
      
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatMessage));
        setMessages(msgs);
        
        // Reset admin unread count
        updateDoc(doc(db, "chat_sessions", selectedSessionId), {
          unreadCountByAdmin: 0
        }).catch(() => {});
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, `chat_sessions/${selectedSessionId}/messages`);
      });
      
      return () => unsubscribe();
    } else {
      setMessages([]);
    }
  }, [selectedSessionId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = async () => {
    if (!inputValue.trim() || !selectedSessionId) return;

    const text = inputValue;
    setInputValue("");

    try {
      const messagesPath = `chat_sessions/${selectedSessionId}/messages`;
      await addDoc(collection(db, "chat_sessions", selectedSessionId, "messages"), {
        senderId: "admin",
        senderName: "Admin Support",
        text,
        createdAt: serverTimestamp(),
        isAdmin: true
      });

      const sessionPath = `chat_sessions/${selectedSessionId}`;
      await updateDoc(doc(db, "chat_sessions", selectedSessionId), {
        lastMessage: text,
        lastMessageAt: serverTimestamp(),
        unreadCountByUser: (sessions.find(s => s.id === selectedSessionId)?.unreadCountByUser || 0) + 1
      });
    } catch (error) {
      console.error("Failed to send message:", error);
      handleFirestoreError(error, OperationType.WRITE, `chat_sessions/${selectedSessionId}`);
    }
  };

  const selectedSession = sessions.find(s => s.id === selectedSessionId);

  return (
    <div className="flex bg-white rounded-[40px] shadow-2xl h-[700px] overflow-hidden border border-orange-100">
      {error && (
        <div className="absolute inset-x-0 top-0 z-50 bg-red-600 text-white p-4 text-center text-sm font-bold animate-in slide-in-from-top duration-300">
          {error}
        </div>
      )}
      {/* Sidebar */}
      <div className="w-80 border-r border-orange-50 flex flex-col shrink-0">
        <div className="p-6 border-b border-orange-50">
          <h3 className="text-xl font-black text-gray-900 uppercase tracking-tighter">Messages</h3>
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">Consumer Support</p>
        </div>
        <div className="flex-grow overflow-y-auto overflow-x-hidden p-2 space-y-1">
          {sessions.map((session) => (
            <button
              key={session.id}
              onClick={() => setSelectedSessionId(session.id)}
              className={cn(
                "w-full p-4 rounded-3xl text-left transition-all relative flex items-center space-x-3",
                selectedSessionId === session.id 
                  ? "bg-orange-600 text-white shadow-lg shadow-orange-100" 
                  : "hover:bg-orange-50 text-gray-700"
              )}
            >
              <div className={cn(
                "w-12 h-12 rounded-2xl flex items-center justify-center shrink-0",
                selectedSessionId === session.id ? "bg-white/20" : "bg-orange-100 text-orange-600"
              )}>
                <User className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-grow">
                <div className="flex justify-between items-center mb-1">
                  <p className="font-bold truncate">{session.userName}</p>
                  {session.unreadCountByAdmin > 0 && selectedSessionId !== session.id && (
                    <span className="w-5 h-5 bg-orange-600 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white">
                      {session.unreadCountByAdmin}
                    </span>
                  )}
                </div>
                <p className={cn(
                  "text-xs truncate",
                  selectedSessionId === session.id ? "text-orange-100" : "text-gray-400"
                )}>
                  {session.lastMessage || "No messages yet"}
                </p>
              </div>
            </button>
          ))}
          {sessions.length === 0 && (
            <div className="py-20 text-center px-6">
              <MessageSquare className="w-10 h-10 text-orange-100 mx-auto mb-4" />
              <p className="text-sm font-medium text-gray-400 italic">No active conversations</p>
            </div>
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-grow flex flex-col min-w-0">
        {selectedSessionId ? (
          <>
            {/* Header */}
            <div className="p-6 border-b border-orange-50 flex justify-between items-center shrink-0">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 bg-orange-100 rounded-2xl flex items-center justify-center text-orange-600 font-black">
                  {selectedSession?.userName?.[0] || "U"}
                </div>
                <div>
                  <h4 className="font-bold text-gray-900">{selectedSession?.userName}</h4>
                  <p className="text-xs text-gray-400 font-medium">{selectedSession?.userEmail}</p>
                </div>
              </div>
              <div className="flex items-center text-xs font-bold text-orange-600 space-x-1">
                <div className="w-1.5 h-1.5 bg-orange-600 rounded-full animate-pulse"></div>
                <span>Session Active</span>
              </div>
            </div>

            {/* Messages */}
            <div 
              ref={scrollRef}
              className="flex-grow overflow-y-auto p-8 space-y-6 bg-orange-50/20"
            >
              {messages.map((m) => (
                <div key={m.id} className={cn("flex", m.isAdmin ? "justify-end" : "justify-start")}>
                  <div className="max-w-[70%] space-y-1">
                    <div className={cn(
                      "p-5 rounded-[32px] text-sm font-medium leading-relaxed shadow-sm",
                      m.isAdmin 
                        ? "bg-orange-600 text-white rounded-tr-none" 
                        : "bg-white text-gray-700 border border-orange-50 rounded-tl-none"
                    )}>
                      {m.text}
                    </div>
                    <div className={cn("flex items-center space-x-1 text-[10px] text-gray-400 font-bold uppercase tracking-widest", m.isAdmin ? "justify-end" : "justify-start")}>
                      <Clock className="w-3 h-3" />
                      <span>{m.createdAt?.toDate ? m.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Just now"}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Input */}
            <div className="p-8 pt-0 bg-orange-50/20">
              <div className="relative group">
                <input 
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
                  placeholder="Type your response..."
                  className="w-full pl-6 pr-14 py-5 bg-white border-none rounded-3xl focus:ring-2 focus:ring-orange-600 font-medium text-gray-900 shadow-xl shadow-orange-100/50 transition-all outline-none"
                />
                <button 
                  onClick={handleSendMessage}
                  disabled={!inputValue.trim()}
                  className="absolute right-3 top-3 bottom-3 w-12 bg-orange-600 text-white rounded-2xl flex items-center justify-center hover:bg-orange-700 transition-all disabled:opacity-50 shadow-lg shadow-orange-200"
                >
                  <Send className="w-5 h-5" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-grow flex items-center justify-center p-12 text-center">
            <div className="max-w-xs space-y-6">
              <div className="w-24 h-24 bg-orange-50 rounded-[32px] flex items-center justify-center text-orange-600 mx-auto">
                <MessageSquare className="w-12 h-12" />
              </div>
              <div>
                <h3 className="text-2xl font-black text-gray-900 uppercase tracking-tighter">Select a Conversation</h3>
                <p className="text-gray-400 font-medium mt-2">Pick a chat from the sidebar to start assisting consumers in real-time.</p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
