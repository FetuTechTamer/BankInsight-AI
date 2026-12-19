"use client";

import { useState } from "react";
import { Bot, CircleHelp, Eraser, MessageCircle, Send, Sparkles, UserRound } from "lucide-react";
import { PageIntro } from "@/components/ui/primitives";
import { BANKS, getMetric, getRecord, percentageChange } from "@/data/financial-data";
import { formatBillions, formatPercent } from "@/lib/utils";

const suggestions = [
  "Which bank recorded the highest net profit in 2024?",
  "How have total assets changed between 2022 and 2024?",
  "Compare the loan-to-deposit ratios of the three banks.",
  "Which bank experienced the highest profit growth?",
  "Which bank has the highest return on equity?",
];

type Message = { role: "user" | "assistant"; text: string; detail?: string; source?: string };

function answerQuestion(question: string): Message {
  const q = question.toLowerCase();
  if (q.includes("highest net profit") || q.includes("highest profit")) {
    const bank = [...BANKS].sort((a, b) => getMetric(getRecord(b, 2024), "netProfit") - getMetric(getRecord(a, 2024), "netProfit"))[0];
    return { role: "assistant", text: `${bank.name} recorded the highest net profit in 2024 among the three sample banks.`, detail: `${formatBillions(getMetric(getRecord(bank, 2024), "netProfit"))} net profit · Revenue ${formatBillions(getRecord(bank, 2024).revenue)} · Expenses ${formatBillions(getRecord(bank, 2024).expenses)}`, source: "Simulated source: Annual report 2024, page 45" };
  }
  if (q.includes("asset")) {
    const total = (year: 2022 | 2024) => BANKS.reduce((sum, bank) => sum + getRecord(bank, year).assets, 0);
    const first = total(2022); const latest = total(2024);
    return { role: "assistant", text: `Combined assets for Abyssinia Bank, Horizon Bank, and Unity Commercial Bank grew from ETB ${first}B in 2022 to ETB ${latest}B in 2024.`, detail: `${formatPercent(percentageChange(latest, first))} total growth over the 2022–2024 reporting period · Increase of ETB ${latest - first}B`, source: "Simulated source: Annual reports 2022–2024, pages 18–22" };
  }
  if (q.includes("loan-to-deposit") || q.includes("loan to deposit")) {
    const rows = BANKS.map((bank) => `${bank.name}: ${formatPercent(getMetric(getRecord(bank, 2024), "loanToDeposit"))}`).join(" · ");
    const leader = [...BANKS].sort((a, b) => getMetric(getRecord(a, 2024), "loanToDeposit") - getMetric(getRecord(b, 2024), "loanToDeposit"))[0];
    return { role: "assistant", text: `The 2024 loan-to-deposit ratios are ${rows}. ${leader.name} has the lowest ratio in this sample.`, detail: "Calculated as loans divided by customer deposits.", source: "Simulated source: Annual reports 2024, page 31" };
  }
  if (q.includes("growth")) {
    const bank = [...BANKS].sort((a, b) => percentageChange(getMetric(getRecord(b, 2024), "netProfit"), getMetric(getRecord(b, 2023), "netProfit")) - percentageChange(getMetric(getRecord(a, 2024), "netProfit"), getMetric(getRecord(a, 2023), "netProfit")))[0];
    const growth = percentageChange(getMetric(getRecord(bank, 2024), "netProfit"), getMetric(getRecord(bank, 2023), "netProfit"));
    return { role: "assistant", text: `${bank.name} experienced the highest year-over-year profit growth in 2024 among the sample banks.`, detail: `${formatPercent(growth)} growth · Net profit increased from ${formatBillions(getMetric(getRecord(bank, 2023), "netProfit"))} to ${formatBillions(getMetric(getRecord(bank, 2024), "netProfit"))}.`, source: "Simulated source: Annual reports 2023–2024, page 45" };
  }
  if (q.includes("return on equity") || q.includes("roe")) {
    const bank = [...BANKS].sort((a, b) => getMetric(getRecord(b, 2024), "roe") - getMetric(getRecord(a, 2024), "roe"))[0];
    return { role: "assistant", text: `${bank.name} has the highest return on equity in 2024 in the illustrative dataset.`, detail: `${formatPercent(getMetric(getRecord(bank, 2024), "roe"))} ROE · Calculated as net profit divided by shareholders’ equity.`, source: "Simulated source: Annual report 2024, page 47" };
  }
  const bank = BANKS.find((item) => q.includes(item.name.toLowerCase()));
  if (bank) return { role: "assistant", text: `${bank.name} reported ${formatBillions(getRecord(bank, 2024).assets)} in total assets and ${formatBillions(getMetric(getRecord(bank, 2024), "netProfit"))} in net profit for 2024 in this demo dataset.`, detail: `Loan-to-deposit ratio: ${formatPercent(getMetric(getRecord(bank, 2024), "loanToDeposit"))} · ROA: ${formatPercent(getMetric(getRecord(bank, 2024), "roa"))}`, source: "Simulated source: Annual report 2024, pages 30–47" };
  return { role: "assistant", text: "I can help explore the sample banks’ assets, deposits, loans, profitability, and financial ratios. Try a suggested question or ask about a specific bank.", detail: "Answers are predefined simulations based on the local illustrative dataset.", source: "Simulated source: Demo financial dataset" };
}

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const send = (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || loading) return;
    setMessages((items) => [...items, { role: "user", text: trimmed }]);
    setInput("");
    setLoading(true);
    window.setTimeout(() => {
      setMessages((items) => [...items, answerQuestion(trimmed)]);
      setLoading(false);
    }, 650);
  };
  return <div className="page-stack">
    <PageIntro eyebrow="DEMO ASSISTANT" title="AI financial assistant" description="Ask questions about the sample financial dataset." action={<button className="button button-secondary" onClick={() => { setMessages([]); setLoading(false); }}><Eraser size={15} /> Clear conversation</button>} />
    <div className="assistant-layout">
      <aside className="assistant-history"><div className="history-title"><span>CHAT HISTORY</span><button aria-label="Clear chat history" onClick={() => setMessages([])}><Eraser size={15} /></button></div>      <div className="history-item history-active"><MessageCircle size={15} /><span>Bank performance insights</span></div><div className="history-note">Your conversation stays in this demo session and is not saved.</div><div className="history-help"><CircleHelp size={17} /><b>Need a starting point?</b><span>Choose a suggested question to explore the sample data.</span></div></aside>
      <section className="chat-panel">
        <div className="chat-header"><span className="assistant-avatar"><Sparkles size={16} /></span><div><b>FinSight assistant</b><span><i /> Sample data mode</span></div><span className="simulated-badge">SIMULATED</span></div>
        <div className="chat-messages">
          {messages.length === 0 && <div className="chat-welcome"><div className="welcome-icon"><Bot size={25} /></div><h3>Financial insights, at your fingertips.</h3><p>This assistant uses predefined responses from fictional sample figures. No real AI model is connected.</p><div className="suggestion-list">{suggestions.map((question) => <button key={question} onClick={() => send(question)}>{question}<Send size={13} /></button>)}</div></div>}
          {messages.map((message, index) => <div key={`${index}-${message.role}`} className={`message-row ${message.role === "user" ? "message-user" : ""}`}><span className={message.role === "user" ? "message-avatar user-message-avatar" : "message-avatar"}>{message.role === "user" ? <UserRound size={15} /> : <Sparkles size={15} />}</span><div className="message-content"><div className="message-bubble">{message.text}{message.detail && <div className="answer-detail">{message.detail}</div>}</div>{message.source && <div className="source-reference">{message.source} · Demonstration response only</div>}</div></div>)}
          {loading && <div className="message-row"><span className="message-avatar"><Sparkles size={15} /></span><div className="typing-bubble"><i /><i /><i /></div></div>}
        </div>
        <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); send(input); }}><input value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask about the sample financial data..." aria-label="Ask the financial assistant" /><button className="send-button" type="submit" disabled={!input.trim() || loading} aria-label="Send message"><Send size={17} /></button><div className="chat-disclaimer">Simulated responses · Not generated by a real AI model</div></form>
      </section>
    </div>
  </div>;
}
