"use client";

import { useState } from "react";
import { Bot, Eraser, FileSearch, MessageCircle, Send, Sparkles, UserRound } from "lucide-react";
import { PageIntro } from "@/components/ui/financial-data";
import { answerFromLocalData, type AssistantAnswer } from "@/services/local-assistant";

type ChatMessage = { role: "user"; text: string } | { role: "assistant"; text: string; citations: AssistantAnswer["citations"] };
type Conversation = { id: string; title: string; messages: ChatMessage[] };

const suggestions = [
  "What were Awash Bank's total assets in 2024?",
  "Compare CBE customer deposits in 2023 and 2024.",
  "What was Dashen Bank's profit after tax in 2025?",
  "Which report page shows the loan-to-deposit ratio?",
];

export default function AssistantPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const active = conversations.find((conversation) => conversation.id === activeId);

  function send(question: string) {
    const trimmed = question.trim();
    if (!trimmed) return;
    const response = answerFromLocalData(trimmed);
    const userMessage: ChatMessage = { role: "user", text: trimmed };
    const assistantMessage: ChatMessage = { role: "assistant", text: response.text, citations: response.citations };
    if (active) {
      setConversations((items) => items.map((item) => item.id === active.id
        ? { ...item, messages: [...item.messages, userMessage, assistantMessage] }
        : item));
    } else {
      const id = `${Date.now()}`;
      setConversations((items) => [{ id, title: trimmed, messages: [userMessage, assistantMessage] }, ...items]);
      setActiveId(id);
    }
    setInput("");
  }

  function startConversation() {
    setActiveId(null);
    setInput("");
  }

  return (
    <div className="page-stack">
      <PageIntro eyebrow="LOCAL DATA ASSISTANT" title="AI assistant" description="A frontend simulation that answers only from verified local report data and cites its evidence." action={<button className="button button-secondary" onClick={startConversation}><Eraser size={15} /> New conversation</button>} />
      <div className="data-integrity-banner"><Sparkles size={17} /><span><b>Local evidence only</b> — no real AI or RAG service is connected. Missing report evidence produces an explicit insufficient-information response.</span></div>
      <div className="assistant-layout">
        <aside className="assistant-history">
          <div className="history-title"><span>CONVERSATIONS</span><button aria-label="Start new conversation" onClick={startConversation}><MessageCircle size={15} /></button></div>
          {conversations.length ? conversations.map((conversation) => <button key={conversation.id} className={`history-item ${activeId === conversation.id ? "history-active" : ""}`} onClick={() => setActiveId(conversation.id)}><MessageCircle size={14} /><span>{conversation.title}</span></button>) : <div className="history-note">Your local conversation history will appear here during this session.</div>}
          <div className="history-help"><FileSearch size={17} /><b>Source citations</b><span>Answers include report, year, statement, and page only when the matching verified references exist.</span></div>
        </aside>
        <section className="chat-panel">
          <div className="chat-header"><span className="assistant-avatar"><Sparkles size={16} /></span><div><b>BankInsight local assistant</b><span><i /> Verified-data mode</span></div><span className="simulated-badge">LOCAL ONLY</span></div>
          <div className="chat-messages" aria-live="polite">
            {!active?.messages.length && <div className="chat-welcome"><div className="welcome-icon"><Bot size={25} /></div><h3>Ask about bank report evidence</h3><p>Questions are checked against the local verified financial dataset. The report PDFs are not yet available, so financial answers will say when evidence is insufficient.</p><div className="suggestion-list">{suggestions.map((question) => <button key={question} onClick={() => send(question)}>{question}<Send size={13} /></button>)}</div></div>}
            {active?.messages.map((message, index) => <div key={`${active.id}-${index}`} className={`message-row ${message.role === "user" ? "message-user" : ""}`}>
              <span className={message.role === "user" ? "message-avatar user-message-avatar" : "message-avatar"}>{message.role === "user" ? <UserRound size={15} /> : <Sparkles size={15} />}</span>
              <div className="message-content"><div className="message-bubble">{message.text}</div>
                {message.role === "assistant" && message.citations.map((citation, citationIndex) => <div className="assistant-citation" key={`${citation.reportName}-${citationIndex}`}><FileSearch size={13} /><span><b>{citation.reportName}</b> · {citation.financialYearLabel} · {citation.statementName} · PDF page {citation.pdfPage ?? "unavailable"} · printed page {citation.printedPage ?? "unavailable"}</span></div>)}
              </div>
            </div>)}
          </div>
          <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); send(input); }}>
            <input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask a question about verified report data…" aria-label="Ask the financial assistant" />
            <button type="submit" className="send-button" disabled={!input.trim()} aria-label="Send question"><Send size={17} /></button>
            <div className="chat-disclaimer">Local simulation · No external AI calls</div>
          </form>
        </section>
      </div>
    </div>
  );
}
