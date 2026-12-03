import { useEffect, useState } from 'react'
import { ArrowUpRight, Menu, Minus, MonitorCog, Phone, ShieldCheck, Sparkles, X } from 'lucide-react'
import AppointmentForm from '../components/AppointmentForm'
import BlogModal from '../components/BlogModal'
import ServiceModal from '../components/ServiceModal'
import { clientPortalUrl, copyrightYear, siteLogo } from '../config/site'
import { insights } from '../data/insights'
import { partnerLogos } from '../data/partners'
import { services } from '../data/services'
import { leadership } from '../data/team'
import { testimonials } from '../data/testimonials'
import { findArticle } from '../lib/blog'

export default function MarketingSite() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [testimonial, setTestimonial] = useState(0)
  const [insightCategory, setInsightCategory] = useState('All updates')
  const [selectedBlog, setSelectedBlog] = useState(null)
  const [blogError, setBlogError] = useState('')
  const [selectedService, setSelectedService] = useState(null)

  useEffect(() => {
    const rotation = setInterval(() => {
      setTestimonial((current) => (current + 1) % testimonials.length)
    }, 6500)

    return () => clearInterval(rotation)
  }, [])

  const closeMenu = () => setMenuOpen(false)
  const visibleInsights = insightCategory === 'All updates' ? insights : insights.filter((post) => post.category === insightCategory)
  const openBlog = (post) => {
    const article = findArticle(post)
    if (!article) {
      setBlogError('This article is not available in the local blog archive.')
      return
    }
    setBlogError('')
    setSelectedBlog(article)
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <a className="brand" href="#top" onClick={closeMenu} aria-label="Overdrive Accounting Services home">
          <img src={siteLogo} alt="Overdrive Accounting Services" />
        </a>
        <button
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
        <nav className={`main-nav ${menuOpen ? 'is-open' : ''}`}>
          <a className="nav-link" href="#services" onClick={closeMenu}>
            Services
          </a>
          <a className="nav-link" href="/insights" onClick={closeMenu}>
            Insights
          </a>
          <a className="nav-link" href="/about" onClick={closeMenu}>
            About us
          </a>
          <a className="nav-link" href="/faq" onClick={closeMenu}>
            FAQ
          </a>
          <a className="nav-link nav-portal" href={clientPortalUrl} onClick={closeMenu}>
            <span className="nav-portal-pulse" /> Client portal <ArrowUpRight size={14} />
          </a>
          <a className="nav-phone" href="tel:352-749-2459" onClick={closeMenu}>
            <Phone size={15} /> (352) 749-2459
          </a>
          <a className="button button-small" href="#appointment" onClick={closeMenu}>
            Free consultation <ArrowUpRight size={16} />
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-gridlines" aria-hidden="true" />
          <div className="hero-copy">
            <div className="eyebrow eyebrow-light">
              <span className="eyebrow-dot" /> Overdrive Accounting Services
            </div>
            <h1>
              Push your business into <em>Overdrive.</em>
            </h1>
            <p className="hero-lede">
              At Overdrive Accounting Services, we champion real results for real achievers. Our holistic approach goes beyond mere
              number-crunching, aiming to amplify the aspirations of business owners everywhere.
            </p>
            <div className="hero-actions">
              <a className="button button-accent" href="#appointment">
                Schedule a free consultation <ArrowUpRight size={18} />
              </a>
            </div>
            <div className="hero-assurance">
              <ShieldCheck size={17} /> The accounting partner you deserve
            </div>
          </div>
          <div className="hero-visual">
            <div className="hero-photo-wrap">
              <img src={'/images/AboutUS.jpg'} alt="Overdrive team meeting with a business owner" />
              <div className="photo-label">
                <span>01</span>
                <span className="label-line" />
                <span>Overdrive Accounting Services</span>
              </div>
            </div>
          </div>
        </section>

        <section className="marquee" aria-label="Our capabilities">
          <div className="marquee-track">
            <div className="marquee-group">
              <span>ACCOUNTING</span>
              <Minus />
              <span>STRATEGY</span>
              <Minus />
              <span>GROWTH</span>
            </div>
            <div className="marquee-group" aria-hidden="true">
              <span>ACCOUNTING</span>
              <Minus />
              <span>STRATEGY</span>
              <Minus />
              <span>GROWTH</span>
            </div>
          </div>
        </section>

        <section className="intro section-pad about-home-section" id="about">
          <div className="section-kicker">
            The accounting partner you deserve <span />
          </div>
          <div className="intro-layout">
            <h2>
              The accounting partner <span>you deserve.</span>
            </h2>
            <div className="intro-body">
              <p>
                Overdrive Accounting Services provides a comprehensive suite of financial services designed to drive your business’s
                success.
              </p>
              <p>
                From meticulous accounting and bookkeeping to expert payroll management, business advising, business plan creation, and
                small business funding application assistance, our team is dedicated to delivering professional and personalized solutions.
                We understand the challenges you face and are here to ensure your financial operations are seamless and your strategic
                decisions are informed. Let us help you navigate the complexities of financial management with precision and expertise.
                Contact us today to discover how Overdrive Accounting Services can elevate your business to new heights!
              </p>
              <a className="text-link" href="#contact">
                Get to know Overdrive <ArrowUpRight size={17} />
              </a>
            </div>
          </div>
        </section>

        <section className="leadership-section section-pad about-home-section" aria-labelledby="leadership-title">
          <div className="section-kicker">
            Meet our leadership <span />
          </div>
          <h2 id="leadership-title">
            The professionals behind <span>Overdrive.</span>
          </h2>
          <div className="leadership-grid">
            {leadership.map((person) => (
              <article className="leader-card" key={person.name}>
                <div className="leader-image">
                  {person.isTechnology ? (
                    <div className="leader-tech-mark">
                      <MonitorCog size={74} strokeWidth={1.2} />
                    </div>
                  ) : (
                    <img src={person.image} alt={person.name} />
                  )}
                </div>
                <div className="leader-content">
                  <h3>{person.name}</h3>
                  <span>{person.role}</span>
                  <p>{person.bio}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="services-section section-pad" id="services">
          <div className="section-heading-row">
            <div>
              <div className="section-kicker">
                Services we offer <span />
              </div>
              <h2>
                Your premier partner for <span>comprehensive financial solutions.</span>
              </h2>
            </div>
            <p>Explore our comprehensive suite of financial services designed to drive your business’s success.</p>
          </div>
          <div className="services-grid">
            {services.map((service) => (
              <a
                className="service-card"
                href="#services"
                onClick={(event) => {
                  event.preventDefault()
                  setSelectedService(service)
                }}
                key={service.number}
              >
                <div className="service-image">
                  <img src={service.image} alt="" />
                  <span className="service-number">{service.number}</span>
                  <span className="service-arrow">
                    <ArrowUpRight size={19} />
                  </span>
                </div>
                <div className="service-content">
                  <h3>{service.title}</h3>
                  <span className="learn-more">
                    Learn more <ArrowUpRight size={15} />
                  </span>
                </div>
              </a>
            ))}
          </div>
          <a className="button button-outline" href="#contact">
            View all services <ArrowUpRight size={17} />
          </a>
        </section>

        <section className="partners-section section-pad" aria-labelledby="partners-title">
          <div className="partners-intro">
            <div>
              <div className="section-kicker">
                Highlighted partners <span />
              </div>
              <h2 id="partners-title">
                Highlighted <span>partners.</span>
              </h2>
            </div>
          </div>
          <div className="partner-marquee" aria-label="Overdrive clients and partners">
            <div className="partner-track">
              {[...partnerLogos, ...partnerLogos].map((partner, index) => (
                <div className="partner-logo" key={`${partner.name}-${index}`} aria-hidden={index >= partnerLogos.length}>
                  <img src={partner.image} alt={index >= partnerLogos.length ? '' : partner.name} loading="lazy" />
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="approach section-pad" id="approach">
          <div className="approach-image">
            <img src={'/images/LoanApplication.jpg'} alt="Business owner reviewing a financial plan" />
            <div className="image-stamp">
              <Sparkles size={17} />
              <span>
                Strategy
                <br />
                in motion
              </span>
            </div>
          </div>
          <div className="approach-copy">
            <div className="section-kicker">
              Overdrive Accounting Services <span />
            </div>
            <h2>
              Comprehensive <span>financial services.</span>
            </h2>
            <p className="large-copy">
              Overdrive Accounting Services provides a comprehensive suite of financial services designed to drive your business’s success.
              From meticulous accounting and bookkeeping to expert payroll management, business advising, business plan creation, and small
              business funding application assistance, our team is dedicated to delivering professional and personalized solutions.
            </p>
            <a className="text-link" href="#appointment">
              Schedule a free consultation <ArrowUpRight size={17} />
            </a>
          </div>
        </section>

        <section className="testimonial-section section-pad">
          <div className="testimonial-top">
            <div>
              <div className="section-kicker">
                Our clients say it best <span />
              </div>
              <h2>
                Our clients say <span>it best.</span>
              </h2>
            </div>
            <div className="slider-controls">
              <button
                onClick={() => setTestimonial((testimonial - 1 + testimonials.length) % testimonials.length)}
                aria-label="Previous testimonial"
              >
                ←
              </button>
              <span>
                0{testimonial + 1} <i>/</i> 0{testimonials.length}
              </span>
              <button onClick={() => setTestimonial((testimonial + 1) % testimonials.length)} aria-label="Next testimonial">
                →
              </button>
            </div>
          </div>
          <div className="testimonial-viewport" aria-live="polite">
            <div className="testimonial-track" style={{ transform: `translateX(-${testimonial * 100}%)` }}>
              {testimonials.map((review) => (
                <div className="testimonial-card" key={review.name}>
                  <div className="quote-mark">“</div>
                  <blockquote>{review.quote}</blockquote>
                  <div className="testimonial-author">
                    <span className="avatar">{review.initials}</span>
                    <span>
                      <strong>{review.name}</strong>
                      {review.role && <small>{review.role}</small>}
                    </span>
                  </div>
                  <div className="google-note">
                    <span className="google-g">G</span> Verified Google review
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="insights section-pad" id="insights">
          <div className="section-heading-row">
            <div>
              <div className="section-kicker">
                Recent blog posts <span />
              </div>
              <h2>
                Overdrive Accounting Services <span>blog.</span>
              </h2>
            </div>
            <a className="text-link" href="https://www.irs.gov/newsroom" target="_blank" rel="noreferrer">
              Follow IRS updates <ArrowUpRight size={17} />
            </a>
          </div>
          <div className="insight-filters" aria-label="Filter insights">
            {['All updates', 'Tax & IRS', 'Tax law', 'Accounting', 'Payroll & HR'].map((category) => (
              <button className={insightCategory === category ? 'active' : ''} key={category} onClick={() => setInsightCategory(category)}>
                {category}
              </button>
            ))}
          </div>
          <div className="insights-grid">
            <article className="featured-insight">
              <div className="insight-image">
                <img src={visibleInsights[0].image} alt="" />
                <span>{visibleInsights[0].category}</span>
              </div>
              <div className="insight-meta">
                {visibleInsights[0].date}
                {visibleInsights[0].source === 'Overdrive Accounting Services' && (
                  <>
                    <span>/</span> by Ghostnet
                  </>
                )}
                {visibleInsights[0].readTime && (
                  <>
                    <span>•</span> {visibleInsights[0].readTime}
                  </>
                )}
              </div>
              <h3>{visibleInsights[0].title}</h3>
              {visibleInsights[0].summary && <p className="insight-summary">{visibleInsights[0].summary}</p>}
              {visibleInsights[0].source === 'Overdrive Accounting Services' ? (
                <button className="text-link insight-button" onClick={() => openBlog(visibleInsights[0])}>
                  Read article <ArrowUpRight size={16} />
                </button>
              ) : (
                <a className="text-link" href={visibleInsights[0].sourceUrl} target="_blank" rel="noreferrer">
                  Read source: {visibleInsights[0].source} <ArrowUpRight size={16} />
                </a>
              )}
            </article>
            <div className="insight-list">
              {visibleInsights.slice(1, 4).map((post, index) => (
                <article key={post.title}>
                  <span className="insight-index">{String(index + 1).padStart(2, '0')}</span>
                  <div>
                    <div className="insight-meta">
                      {post.date}
                      {post.source === 'Overdrive Accounting Services' && (
                        <>
                          <span>/</span> by Ghostnet
                        </>
                      )}{' '}
                      <span>•</span> {post.category}
                    </div>
                    <h3>{post.title}</h3>
                    {post.summary && <p>{post.summary}</p>}
                    {post.source === 'Overdrive Accounting Services' ? (
                      <button className="insight-list-button" onClick={() => openBlog(post)}>
                        Read article <ArrowUpRight size={15} />
                      </button>
                    ) : (
                      <a href={post.sourceUrl} target="_blank" rel="noreferrer">
                        Read source <ArrowUpRight size={15} />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="appointment-section section-pad" id="appointment">
          <div className="appointment-layout">
            <div className="appointment-copy">
              <div className="section-kicker">
                Start with a conversation <span />
              </div>
              <h2>
                Let’s find the <span>right next step.</span>
              </h2>
              <p>Tell us a little about your business and choose a preferred date. Our team will follow up to confirm the conversation.</p>
              <div className="appointment-details">
                <span>01</span>
                <p>Submit your request</p>
                <span>02</span>
                <p>We confirm the time</p>
                <span>03</span>
                <p>We get to work</p>
              </div>
            </div>
            <div className="appointment-card">
              <div className="appointment-card-top">
                <span>Free consultation</span>
                <small>Usually 30 minutes</small>
              </div>
              <AppointmentForm />
            </div>
          </div>
        </section>

        <section className="contact-section" id="contact">
          <div className="contact-bg-word">OVERDRIVE</div>
          <div className="contact-inner">
            <div className="section-kicker eyebrow-light">
              Ready to get started <span />
            </div>
            <h2>
              Ready to push your business into <em>Overdrive?</em>
            </h2>
            <p>Schedule a free consultation and discover how Overdrive Accounting Services can elevate your business to new heights.</p>
            <a className="button button-accent" href="#appointment">
              Schedule a free consultation <ArrowUpRight size={18} />
            </a>
          </div>
          <div className="contact-curve" />
        </section>
        {blogError && <div className="blog-error">{blogError}</div>}
        {selectedBlog && <BlogModal article={selectedBlog} onClose={() => setSelectedBlog(null)} />}
        {selectedService && <ServiceModal service={selectedService} onClose={() => setSelectedService(null)} />}
      </main>

      <footer className="site-footer">
        <div className="footer-main">
          <div className="footer-brand">
            <img src={siteLogo} alt="Overdrive Accounting Services" />
            <p>Strategic accounting and business support for owners ready to move forward.</p>
            <a className="footer-email" href="mailto:Info@OverdriveAccountingServices.com">
              Info@OverdriveAccountingServices.com <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="footer-links">
            <div>
              <span>Explore</span>
              <a href="/about">About us</a>
              <a href="#services">Services</a>
              <a href="#insights">Insights</a>
            </div>
            <div>
              <span>Connect</span>
              <a href="tel:352-749-2459">(352) 749-2459</a>
              <a href="#appointment">Free consultation</a>
              <a href={clientPortalUrl}>Client portal</a>
            </div>
            <div>
              <span>Visit</span>
              <a href="https://maps.google.com/?q=9100+Conroy+Windermere+Road+Windermere+FL+34786">
                9100 Conroy Windermere Road
                <br />
                Suite 200
                <br />
                Windermere, FL 34786
              </a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© {copyrightYear} Overdrive Accounting Services, LLC</span>
        </div>
      </footer>
    </div>
  )
}
