import { ArrowUpRight } from 'lucide-react'

export default function ServiceModal({ service, onClose }) {
  return (
    <div className="blog-modal-backdrop" onMouseDown={onClose}>
      <article className="service-modal" onMouseDown={(event) => event.stopPropagation()}>
        <button className="blog-modal-close" onClick={onClose} aria-label="Close service details">
          X
        </button>
        <div className="service-modal-image">
          <img src={service.image} alt="" />
        </div>
        <span className="section-kicker">
          Services we offer <span />
        </span>
        <h2>{service.title}</h2>
        <p>{service.details}</p>
        <a className="button button-accent" href="#appointment" onClick={onClose}>
          Schedule a free consultation <ArrowUpRight size={17} />
        </a>
      </article>
    </div>
  )
}
