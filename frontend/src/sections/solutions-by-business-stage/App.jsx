const stages = [
  {
    title: 'Growing brands',
    description: 'Professional product photos and video ads in minutes. Remove backgrounds, create lifestyle shots and turn them into ads that sell.',
    label: 'Start for free',
    href: 'https://app.photoroom.com/u/create',
    logo: 'https://assets.21st.dev/42nd/studio/56a1e1a36f0cfaa070b4e637da94158540a37f0b5cd6ffd3a6c32330854675d9/assets/layer.webp',
    brand: 'Layer',
    quote: '“It’s only simple, but it just adds a little bit extra. And we’re seeing so much more engagement, so many more followers and likes on our socials.”',
    author: 'Dan Bacon, Founder, Layer',
  },
  {
    title: 'Scaling businesses',
    description: 'Batch edit your products, publish them directly to Shopify and turn them into video ads, with your brand consistent across every channel, in the app or through the API.',
    label: 'Start for free',
    href: 'https://app.photoroom.com/create?modal=upsell-select-plan',
    logo: 'https://assets.21st.dev/42nd/studio/56a1e1a36f0cfaa070b4e637da94158540a37f0b5cd6ffd3a6c32330854675d9/assets/palm-angels.webp',
    brand: 'Palm Angels',
    quote: '"We were able to move from product assets to final live images very quickly. The entire process took just three to four days."',
    author: 'Marketing Manager',
  },
  {
    title: 'Enterprise',
    description: 'For global teams running visual production at catalogue scale. Custom AI models, API access and dedicated support to match.',
    label: 'Contact sales',
    href: 'https://www.photoroom.com/contact-sales',
    logo: 'https://assets.21st.dev/42nd/studio/56a1e1a36f0cfaa070b4e637da94158540a37f0b5cd6ffd3a6c32330854675d9/assets/depop.webp',
    brand: 'Depop',
    quote: '"We\'re proud to be the first fashion resale marketplace to partner with Photoroom, enabling sellers to quickly create high-quality product shots that help their listings stand out."',
    author: 'Sonia Biddle, Chief Product Officer, Depop',
    enterprise: true,
  },
];

function StageCard({ stage }) {
  return <article className={`stage-card${stage.enterprise ? ' enterprise' : ''}`}>
    <div className="stage-intro">
      <div className="stage-copy">
        <h3>{stage.title}</h3>
        <p>{stage.description}</p>
      </div>
      <a className="cta" href={stage.href} target={stage.enterprise ? undefined : '_blank'} rel={stage.enterprise ? undefined : 'noopener noreferrer'}>{stage.label}</a>
    </div>
    <div className="testimonial">
      <img className="brand-logo" src={stage.logo} alt={stage.brand} width="120" height="40" />
      <div className="quote-copy">
        <blockquote>{stage.quote}</blockquote>
        <cite>– {stage.author}</cite>
      </div>
    </div>
  </article>;
}

export default function App() {
  return <main>
    <section className="business-stages" aria-labelledby="business-heading">
      <div className="section-inner">
        <div className="section-heading">
          <div className="heading-title">
            <p className="eyebrow">One platform, every stage of growth</p>
            <h2 id="business-heading">Built for businesses that sell</h2>
          </div>
          <div className="subtitle-wrap"><p className="subtitle">From solo entrepreneurs to enterprise teams, Photoroom scales with you and helps you sell more.</p></div>
        </div>
        <div className="stage-grid">{stages.map(stage => <StageCard key={stage.title} stage={stage} />)}</div>
      </div>
    </section>
  </main>;
}
