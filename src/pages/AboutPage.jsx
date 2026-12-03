import { ArrowUpRight, MonitorCog } from 'lucide-react'
import { copyrightYear } from '../config/site'
import { leadership } from '../data/team'

export default function AboutPage() {
  return (
    <div className="about-page">
      <header className="resources-header">
        <a href="/" className="resources-brand">
          <img src="/images/WebLogo_White.png" alt="Overdrive Accounting Services" />
        </a>
        <nav>
          <a href="/">Home</a>
          <a className="active" href="/about">
            About us
          </a>
          <a href="/insights">Insights</a>
          <a href="/faq">FAQ</a>
          <a href="https://overdriveaccountingservices.securefilepro.com/portal/#/login">Client portal</a>
          <a className="button button-small" href="/#appointment">
            Free consultation <ArrowUpRight size={15} />
          </a>
        </nav>
      </header>
      <main>
        <section className="about-page-hero">
          <div>
            <span className="section-kicker">
              About us <span />
            </span>
            <h1>
              The accounting partner <em>you deserve.</em>
            </h1>
            <a className="button button-accent" href="/#appointment">
              Schedule a free consultation <ArrowUpRight size={17} />
            </a>
          </div>
          <img src="/images/AboutUS.jpg" alt="Overdrive Accounting Services" />
        </section>
        <section className="about-page-copy section-pad">
          <div className="section-kicker">
            Overdrive Accounting Services <span />
          </div>
          <h2>Comprehensive financial services designed to drive your business’s success.</h2>
          <p>
            Overdrive Accounting Services provides a comprehensive suite of financial services designed to drive your business’s success.
            From meticulous accounting and bookkeeping to expert payroll management, business advising, business plan creation, and small
            business funding application assistance, our team is dedicated to delivering professional and personalized solutions. We
            understand the challenges you face and are here to ensure your financial operations are seamless and your strategic decisions
            are informed. Let us help you navigate the complexities of financial management with precision and expertise. Contact us today
            to discover how Overdrive Accounting Services can elevate your business to new heights!
          </p>
        </section>
        <section className="leadership-section section-pad">
          <div className="section-kicker">
            Meet our leadership <span />
          </div>
          <h2>
            The professionals behind <span>Overdrive.</span>
          </h2>
          <div className="leadership-grid">
            {leadership.map(({ name, role, bio, image }) => (
              <article className="leader-card" key={name}>
                <div className="leader-image">
                  {image ? (
                    <img src={image} alt={name} />
                  ) : (
                    <div className="leader-tech-mark">
                      <MonitorCog size={74} strokeWidth={1.2} />
                    </div>
                  )}
                </div>
                <div className="leader-content">
                  <h3>{name}</h3>
                  <span>{role}</span>
                  <p>{bio}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="resources-footer">
        <span>© {copyrightYear} Overdrive Accounting Services, LLC</span>
        <a href="mailto:Info@OverdriveAccountingServices.com">Info@OverdriveAccountingServices.com</a>
      </footer>
    </div>
  )
}
