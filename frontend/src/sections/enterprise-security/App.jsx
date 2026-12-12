const cards = [
  { image: 'https://assets.21st.dev/42nd/studio/06aa5635da80455bec76dc0118b1836f9f8351dd26b60b43122a7d509f2a97f2/assets/soc2.webp', title: 'SOC 2 Type 2', description: 'Independently audited controls protect your data and integrations.' },
  { image: 'https://assets.21st.dev/42nd/studio/06aa5635da80455bec76dc0118b1836f9f8351dd26b60b43122a7d509f2a97f2/assets/gdpr.webp', title: 'GDPR compliant', description: 'Your data is handled with transparency, encryption, and strict access controls.' },
  { image: 'https://assets.21st.dev/42nd/studio/06aa5635da80455bec76dc0118b1836f9f8351dd26b60b43122a7d509f2a97f2/assets/infrastructure.webp', title: 'Built on GCP, AWS, and Cloudflare', description: 'World-class infrastructure with redundancy and fault tolerance.' },
  { image: 'https://assets.21st.dev/42nd/studio/06aa5635da80455bec76dc0118b1836f9f8351dd26b60b43122a7d509f2a97f2/assets/photoroom.webp', title: 'Responsible AI', description: 'Regular audits to reduce bias, ensure fairness, and maintain transparency.' },
];
function TrustLink({mobile = false}) {
  return <a className={`trust-link ${mobile ? 'mobile-link' : 'desktop-link'}`} href="https://trust.photoroom.com/" target="_blank" rel="noopener noreferrer">Visit Trust Center</a>;
}
export default function App() {
  return <main><section className="enterprise-security" aria-labelledby="security-title">
    <div className="container">
      <header className="section-heading">
        <div className="eyebrow">Security by design</div>
        <div className="title-row"><h1 id="security-title">Enterprise-grade security</h1><TrustLink /></div>
        <p className="intro">Built for businesses that take trust seriously.</p>
      </header>
      <div className="security-grid">
        {cards.map(card => <article className="security-card" key={card.title}>
          <div className="badge"><img src={card.image} alt="" /></div>
          <div className="card-copy"><h2>{card.title}</h2><p>{card.description}</p></div>
        </article>)}
      </div>
      <div className="mobile-action"><TrustLink mobile /></div>
    </div>
  </section></main>;
}
