import { useState } from 'react';

const items = [
  {
    title: 'Thousands of images live in minutes, not launch cycles',
    image: 'https://assets.21st.dev/42nd/studio/fec7fd67ca291c5e9b040073bbc30ee71428a435868a89f61f98d41d802ec624/assets/visual-1.webp',
    points: [
      ['Batch editing at catalog scale:', ' Thousands of images in one job, from the web app or the API.'],
      ['Automated QA, not manual review:', ' Brand rules apply on upload, so checks that took hours run in minutes.'],
      ['One master image, every channel:', ' Marketplace, DTC, resale, and delivery formats from a single run.'],
      ['One queue for every source:', ' PIM, DAM, API, seller, and supplier inputs all flow into the same pipeline.'],
    ],
  },
  {
    title: 'Accurate to the product, consistent to the brand, every image',
    image: 'https://assets.21st.dev/42nd/studio/fec7fd67ca291c5e9b040073bbc30ee71428a435868a89f61f98d41d802ec624/assets/visual-2.webp',
    points: [
      ['Brand Library locks your rules:', ' Backgrounds, padding, colors, logos, and formats applied automatically, with role-based access.'],
      ['Edits that stay true to the product:', ' Models built for e‑commerce hold the real product, so what ships matches what arrives.'],
      ['Backed by Enterprise Guarantee:', " Pay only for outputs that pass your fidelity criteria set upfront. Anything that doesn't is regenerated or credited back."],
    ],
  },
  {
    title: 'The best model on your stack, no vendor lock-in',
    image: 'https://assets.21st.dev/42nd/studio/fec7fd67ca291c5e9b040073bbc30ee71428a435868a89f61f98d41d802ec624/assets/visual-3.webp',
    points: [
      ['Custom AI models tuned to your catalog:', ' Trained on your products and brand rules, on Enterprise contracts.'],
      ['A REST API that adopts new models:', ' Endpoint-level control with your Brand Library rules applied, so the same workflow runs as models evolve.'],
      ['Connects to your stack, across every surface:', ' Native PIM, DAM, and cloud connectors, on API, web, and mobile.'],
      ['Usage dashboards:', ' Track credits per key, feature, and user, with alerts before exhaustion.'],
    ],
  },
];

export default function App() {
  const [selected, setSelected] = useState(0);
  return <main><section className="production" aria-labelledby="production-title">
    <div className="heading">
      <div className="eyebrow">For teams that ship at scale</div>
      <h2 id="production-title">Built for visual production at scale</h2>
    </div>
    <div className="content">
      <ul className="accordion">
        {items.map((item, i) => <li key={item.title} className={`item ${selected === i ? 'selected' : ''}`}>
          <span className="accent" aria-hidden="true" />
          <h3><button id={`tab-${i}`} aria-expanded={selected === i} aria-controls={`panel-${i}`} onClick={() => setSelected(i)}>
            <span className="number">0{i + 1}</span><span>{item.title}</span>
          </button></h3>
          <div className="panel" role="region" id={`panel-${i}`} aria-labelledby={`tab-${i}`} inert={selected !== i}>
            <div className="panel-clip"><div className="description">
              <ul>{item.points.map(([lead, text]) => <li key={lead}><p><strong>{lead}</strong>{text}</p></li>)}</ul>
            </div></div>
          </div>
        </li>)}
      </ul>
      <div className="visual">
        {items.map((item, i) => <div key={item.image} className={`image-layer ${selected === i ? 'visible' : ''}`} aria-hidden={selected !== i}>
          <img src={item.image} alt={item.title} />
        </div>)}
      </div>
    </div>
  </section></main>;
}
