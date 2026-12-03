import { useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { copyrightYear } from '../config/site'
import { faqs } from '../data/faqs'

export default function FaqPage() {
  const [open, setOpen] = useState(0)
  return (
    <div className="faq-page">
      <header className="resources-header">
        <a href="/" className="resources-brand">
          <img src="/images/WebLogo_White.png" alt="Overdrive Accounting Services" />
        </a>
        <nav>
          <a href="/">Home</a>
          <a href="/insights">Insights</a>
          <a className="active" href="/faq">
            FAQ
          </a>
          <a href="https://overdriveaccountingservices.securefilepro.com/portal/#/login">Client portal</a>
          <a className="button button-small" href="/#appointment">
            Free consultation <ArrowUpRight size={15} />
          </a>
        </nav>
      </header>
      <main className="faq-main">
        <div className="faq-hero">
          <span className="section-kicker">Overdrive Accounting Services</span>
          <h1>
            Frequently asked <em>questions.</em>
          </h1>
          <p>Answers to common questions about our accounting, tax, payroll, business advisory, and financial services.</p>
        </div>
        <div className="faq-list">
          {faqs.map(([question, answer], index) => (
            <article className={`faq-item ${open === index ? 'is-open' : ''}`} key={question}>
              <button onClick={() => setOpen(open === index ? -1 : index)}>
                <span>{question}</span>
                <ChevronDown size={18} />
              </button>
              {open === index && (
                <div className="faq-answer">
                  <p>{answer}</p>
                </div>
              )}
            </article>
          ))}
        </div>
        <section className="faq-cta">
          <h2>Ready to get started?</h2>
          <p>Schedule a free consultation so we can discuss your needs and how we can assist.</p>
          <a className="button button-accent" href="/#appointment">
            Schedule a free consultation <ArrowUpRight size={17} />
          </a>
        </section>
      </main>
      <footer className="resources-footer">
        <span>© {copyrightYear} Overdrive Accounting Services, LLC</span>
        <a href="mailto:Info@OverdriveAccountingServices.com">Info@OverdriveAccountingServices.com</a>
      </footer>
    </div>
  )
}
