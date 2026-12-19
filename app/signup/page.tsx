"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, BarChart3, ShieldCheck } from "lucide-react";

export default function SignupPage() {
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <main className="signup-page">
      <header className="signup-header">
        <Link href="/" className="landing-brand" aria-label="BankInsight AI home">
          <span className="landing-brand-mark"><BarChart3 size={21} strokeWidth={2.5} /></span>
          <span>BankInsight <b>AI</b></span>
        </Link>
        <span>Already exploring? <Link href="/dashboard">Open the demo <ArrowRight size={13} /></Link></span>
      </header>
      <section className="signup-card">
        <Link className="signup-back" href="/"><ArrowLeft size={14} /> Back to home</Link>
        <div className="signup-heading">
          <span className="signup-icon"><BarChart3 size={21} /></span>
          <div className="landing-eyebrow">GET STARTED WITH BANKINSIGHT</div>
          <h1>Create your account</h1>
          <p>Set up your space for clearer financial analysis.</p>
        </div>
        <div className="signup-preview-notice"><ShieldCheck size={16} /><span><b>Signup preview</b><small>Account creation is not connected yet. Submitting this form will not create an account or send your information.</small></span></div>
        <form className="signup-form" onSubmit={handleSubmit}>
          <label htmlFor="signup-name">Full name</label>
          <input id="signup-name" name="name" autoComplete="name" placeholder="Your name" required />
          <label htmlFor="signup-email">Work email</label>
          <input id="signup-email" name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
          <label htmlFor="signup-password">Password</label>
          <input id="signup-password" name="password" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required />
          <button type="submit" className="button button-primary signup-submit">Create account <ArrowRight size={15} /></button>
        </form>
        {submitted && <p className="signup-status" role="status">This form is a preview. No account was created and no information was sent.</p>}
        <p className="signup-terms">By continuing, you agree to our terms and privacy policy.</p>
        <div className="signup-demo-link">Just looking around? <Link href="/dashboard">Explore the sample dashboard</Link></div>
      </section>
      <footer className="signup-footer">BankInsight AI · Financial intelligence for clearer decisions</footer>
    </main>
  );
}
