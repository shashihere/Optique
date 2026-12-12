import React, {useState} from 'react';
const cards = [
  {
    "title": "Video Ad Maker",
    "description": "Turn your product photos into video ads with AI characters, music and voiceover, in every format for Meta, TikTok and YouTube.",
    "href": "https://www.photoroom.com/tools/video-generator/ad-maker",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/bento_video.webp"
  },
  {
    "title": "Brand library",
    "description": "Lock in your colors, logos, and layouts. Every image stays on brand, automatically.",
    "href": "https://www.photoroom.com/brand-kit",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/brand_kit.webp"
  },
  {
    "title": "Instant Resize",
    "description": "One image, every format. Resize for Instagram, Amazon, Shopify, and more.",
    "href": "https://www.photoroom.com/tools/bulk-resize-images",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/instant_resize.webp"
  },
  {
    "title": "AI Product Photography",
    "description": "Generate studio-quality product visuals without a studio.",
    "href": "https://www.photoroom.com/ai-product-photography",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/ai_product_photography.webp"
  },
  {
    "title": "Batch Edit",
    "description": "Run AI edits across thousands of images in one pass, via API or the web app. No queue infrastructure on your side.",
    "href": "https://www.photoroom.com/ai-product-photography",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/batch_edit.webp"
  },
  {
    "title": "Image API",
    "description": "Automate image production at scale.",
    "href": "https://www.photoroom.com/api",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/api.webp"
  },
  {
    "title": "Marketplace Sync",
    "description": "Publish on-brand to Shopify and any marketplace feeds.",
    "href": "https://www.photoroom.com/product-catalog",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/marketing_sync.webp"
  },
  {
    "title": "Enterprise",
    "description": "Custom models, dedicated capacity, custom endpoints, and SLA-backed uptime. SOC 2 Type 2.",
    "href": "https://www.photoroom.com/enterprise",
    "target": "_blank",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/entreprise.webp"
  },
  {
    "title": "Background Remover",
    "description": "The fastest, most precise background remover on the market",
    "href": "https://www.photoroom.com/tools/background-remover",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/background_remover.webp"
  },
  {
    "title": "AI Shadow",
    "description": "Add natural shadows that make products look real.",
    "href": "https://www.photoroom.com/tools/instant-shadows",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/ai_shadows.webp"
  },
  {
    "title": "Recolor",
    "description": "Change product colors instantly.",
    "href": "https://www.photoroom.com/tools/recolor",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/recolor.webp"
  },
  {
    "title": "Product Staging",
    "description": "Drop your product into lifestyle scenes and seasonal contexts.",
    "href": "https://www.photoroom.com/tools/product-staging",
    "target": "",
    "asset": "https://assets.21st.dev/42nd/studio/b36f6ab229118d630439197b004f0352b94f3bd27927bd0f1336587c523d361f/assets/product_staging.webp"
  }
];
const tabs = ['Create', 'Scale & Automate', 'Edit'];
export default function App(){
 const [active,setActive]=useState(0);
 function onKey(e){let next=active;if(e.key==='ArrowRight'||e.key==='ArrowDown')next=(active+1)%3;else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=(active+2)%3;else if(e.key==='Home')next=0;else if(e.key==='End')next=2;else return;e.preventDefault();setActive(next);e.currentTarget.children[next].focus();}
 return <main><section className="solution" aria-labelledby="solution-title"><div className="container">
 <header className="intro"><div className="eyebrow">A complete solution</div><h1 id="solution-title">The full AI photo and video solution for e‑commerce</h1><p>Whether you're listing your first product or managing millions of SKUs.</p></header>
 <div className="tabs" role="radiogroup" aria-label="Solutions" onKeyDown={onKey}>{tabs.map((tab,i)=><button key={tab} role="radio" aria-checked={active===i} tabIndex={active===i?0:-1} onClick={()=>setActive(i)}>{tab}</button>)}</div>
 <div className="panels">{tabs.map((tab,i)=><div key={tab} className="panel" aria-hidden={i!==active} inert={i!==active?true:undefined} style={{opacity:active===i?1:0,transform:`translateX(${(i-active)*16}px)`}}>{[0,1].map(row=><div className={'card-row row-'+row} key={row}>{cards.slice(i*4+row*2,i*4+row*2+2).map(card=><article className="card" key={card.title}><div className="art"><img src={card.asset} alt="" /></div><div className="card-body"><div className="copy"><h2>{card.title}</h2><p>{card.description}</p></div><a href={card.href} target={card.target||undefined} rel={card.target?'noopener noreferrer':undefined}>Learn more</a></div></article>)}</div>)}</div>)}</div>
 </div></section></main>
}
