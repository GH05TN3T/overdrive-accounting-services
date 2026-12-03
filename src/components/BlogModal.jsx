import DOMPurify from 'dompurify'

export default function BlogModal({ article, onClose }) {
  return (
    <div className="blog-modal-backdrop" onMouseDown={onClose}>
      <article className="blog-modal" onMouseDown={(event) => event.stopPropagation()}>
        <button className="blog-modal-close" onClick={onClose} aria-label="Close article">
          X
        </button>
        <span className="section-kicker">
          Overdrive Accounting Services Blog <span />
        </span>
        <h2>{article.title}</h2>
        <div className="blog-modal-date">
          {new Date(article.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })} / by Ghostnet
        </div>
        <div className="blog-modal-content" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(article.content) }} />
      </article>
    </div>
  )
}
