import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import BlogModal from '../components/BlogModal'
import { clientPortalUrl, copyrightYear, siteLogo } from '../config/site'
import { insights } from '../data/insights'
import { findArticle } from '../lib/blog'

export default function ResourcesPage() {
  const [category, setCategory] = useState('All updates')
  const [selectedBlog, setSelectedBlog] = useState(null)
  const categories = ['All updates', 'Tax strategy', 'Business growth', 'Accounting', 'Payroll & HR', 'Tax & IRS', 'Tax law']
  const posts = category === 'All updates' ? insights : insights.filter((post) => post.category === category)
  const openPost = (post) => {
    if (post.source !== 'Overdrive Accounting Services') return
    const article = findArticle(post)
    if (article) setSelectedBlog(article)
  }
  return (
    <div className="resources-page">
      <header className="resources-header">
        <a href="/" className="resources-brand">
          <img src={siteLogo} alt="Overdrive Accounting Services" />
        </a>
        <nav>
          <a href="/">Home</a>
          <a className="active" href="/insights">
            Insights
          </a>
          <a href="/faq">FAQ</a>
          <a href={clientPortalUrl}>Client portal</a>
          <a className="button button-small" href="/#appointment">
            Free consultation <ArrowUpRight size={15} />
          </a>
        </nav>
      </header>
      <main className="resources-main">
        <div className="resources-hero">
          <span className="section-kicker">Overdrive Accounting Services</span>
          <h1>
            Recent <em>blog posts.</em>
          </h1>
          <p>Tax preparation, accounting, payroll, and business guidance from the Overdrive team.</p>
        </div>
        <div className="resource-filters">
          {categories.map((item) => (
            <button className={category === item ? 'active' : ''} onClick={() => setCategory(item)} key={item}>
              {item}
            </button>
          ))}
        </div>
        <div className="resource-card-grid">
          {posts.map((post) => (
            <article className="resource-card" key={post.title}>
              <div className="resource-card-image">
                <img src={post.image} alt="" />
                <span>{post.category}</span>
              </div>
              <div className="resource-card-body">
                <div className="insight-meta">
                  {post.date}
                  {post.source === 'Overdrive Accounting Services' && (
                    <>
                      <span>/</span> by Ghostnet
                    </>
                  )}
                  {post.readTime && (
                    <>
                      <span>•</span> {post.readTime}
                    </>
                  )}
                </div>
                <h2>{post.title}</h2>
                {post.summary && <p>{post.summary}</p>}
                {post.source === 'Overdrive Accounting Services' ? (
                  <button className="text-link" onClick={() => openPost(post)}>
                    Read article <ArrowUpRight size={16} />
                  </button>
                ) : (
                  <a className="text-link" href={post.sourceUrl} target="_blank" rel="noreferrer">
                    Read source <ArrowUpRight size={16} />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      </main>
      <footer className="resources-footer">
        <span>© {copyrightYear} Overdrive Accounting Services, LLC</span>
        <a href="mailto:Info@OverdriveAccountingServices.com">Info@OverdriveAccountingServices.com</a>
      </footer>
      {selectedBlog && <BlogModal article={selectedBlog} onClose={() => setSelectedBlog(null)} />}
    </div>
  )
}
