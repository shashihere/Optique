import React,{useRef,useState,useEffect} from 'react';
const articles=[
  {
    "title": "How to fix inaccurate AI product images",
    "description": "Learn how to fix inaccurate logos, colors, textures, materials, and missing details in AI product images with Photoroom’s AI Product Fixer.",
    "href": "https://www.photoroom.com/blog/how-to-fix-inaccurate-ai-product-images",
    "img": "https://assets.21st.dev/42nd/studio/52f841cf68fbe1ddadf6ba819d10838bdf95b5867105e5b237ca28b034a40afa/assets/card-0.webp"
  },
  {
    "title": "How to make AI product images look real",
    "description": "Learn how to make AI product images look realistic and preserve product fidelity with better source photos, lighting, shadows, scale, and materials.",
    "href": "https://www.photoroom.com/blog/how-to-make-ai-product-images-look-real-for-e-commerce",
    "img": "https://assets.21st.dev/42nd/studio/52f841cf68fbe1ddadf6ba819d10838bdf95b5867105e5b237ca28b034a40afa/assets/card-1.webp"
  },
  {
    "title": "The State of GenAI in Marketplaces Report 2026",
    "description": "Discover how leading marketplaces use AI to accelerate growth, improve trust, and unlock operational efficiency. Insights from Rappi, Wolt, Mercari, Vestiaire Collective, and top investors.",
    "href": "https://www.photoroom.com/industry-trends/state-of-genai-in-marketplaces-2026",
    "img": "https://assets.21st.dev/42nd/studio/52f841cf68fbe1ddadf6ba819d10838bdf95b5867105e5b237ca28b034a40afa/assets/card-2.webp"
  },
  {
    "title": "How to make your Shopify store look trustworthy",
    "description": "Learn how first impressions form, why visual consistency plays a central role in Shopify store trust, and where product presentation often weakens credibility.",
    "href": "https://www.photoroom.com/blog/shopify-store--trustworthy-to-first-time-visitors",
    "img": "https://assets.21st.dev/42nd/studio/52f841cf68fbe1ddadf6ba819d10838bdf95b5867105e5b237ca28b034a40afa/assets/card-3.webp"
  },
  {
    "title": "50 AI image prompts to create visuals for e‑commerce",
    "description": "This article will cover the prompt part, giving you 50 e‑commerce specific AI image prompts to get you started. ",
    "href": "https://www.photoroom.com/blog/image-prompting",
    "img": "https://assets.21st.dev/42nd/studio/52f841cf68fbe1ddadf6ba819d10838bdf95b5867105e5b237ca28b034a40afa/assets/card-4.webp"
  },
  {
    "title": "AI for e‑commerce sellers: Tools, benefits, and use cases",
    "description": "Learn what role e‑commerce AI plays in transforming catalog production, from editing listing images at scale to creating API-powered, automated workflows.\n",
    "href": "https://www.photoroom.com/blog/ecommerce-ai-tools",
    "img": "https://assets.21st.dev/42nd/studio/52f841cf68fbe1ddadf6ba819d10838bdf95b5867105e5b237ca28b034a40afa/assets/card-5.webp"
  },
  {
    "title": "Is your product catalog ready for AI shopping? Use this 25-point checklist",
    "description": "Check whether your products are ready for AI shopping with a 25-point audit covering product data, images, feeds, product visibility, and catalog workflows.",
    "href": "https://www.photoroom.com/blog/ai-catalog-readiness-checklist",
    "img": "https://assets.21st.dev/42nd/studio/52f841cf68fbe1ddadf6ba819d10838bdf95b5867105e5b237ca28b034a40afa/assets/card-6.webp"
  },
  {
    "title": "How AI is changing e‑commerce photo editing workflows",
    "description": "AI image workflows are changing how product photography and retouching get done, making them faster and easier to scale.",
    "href": "https://www.photoroom.com/blog/ai-image-editing-workflows",
    "img": "https://assets.21st.dev/42nd/studio/52f841cf68fbe1ddadf6ba819d10838bdf95b5867105e5b237ca28b034a40afa/assets/card-7.webp"
  }
];
function Arrow({back}){return <svg viewBox="0 0 24 24" aria-hidden="true" style={back?{transform:'rotate(180deg)'}:undefined}><path d="M11.2929 4.29289C11.6834 3.90237 12.3166 3.90237 12.7071 4.29289L19.7071 11.2929C20.0976 11.6834 20.0976 12.3166 19.7071 12.7071L12.7071 19.7071C12.3166 20.0976 11.6834 20.0976 11.2929 19.7071C10.9024 19.3166 10.9024 18.6834 11.2929 18.2929L16.5858 13H5C4.44772 13 4 12.5523 4 12C4 11.4477 4.44772 11 5 11H16.5858L11.2929 5.70711C10.9024 5.31658 10.9024 4.68342 11.2929 4.29289Z"/></svg>}
export default function App(){
 const rail=useRef(null);const [ends,setEnds]=useState({start:true,end:false});
 useEffect(()=>{const el=rail.current;const update=()=>setEnds({start:el.scrollLeft<2,end:el.scrollLeft>=el.scrollWidth-el.clientWidth-2});el.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);update();return ()=>{el.removeEventListener('scroll',update);window.removeEventListener('resize',update)}},[]);
 const move=dir=>{const el=rail.current;el.scrollBy({left:dir*el.clientWidth/2,behavior:'smooth'})};
 return <main><section className="resources" aria-labelledby="resources-title"><div className="section-heading container"><div className="eyebrow">Grow your business</div><div className="title-row"><h1 id="resources-title">Resources for e‑commerce growth</h1><a className="read-more desktop" href="https://www.photoroom.com/blog">Read more</a></div><p className="intro">Guides, tips, and tactics for selling with better visuals.</p></div><div className="carousel"><div className="rail" ref={rail} tabIndex="0" aria-label="Growth resources"><div className="track">{articles.map(article=><article key={article.href}><a className="card-link" href={article.href} aria-label={article.title}/><div className="card-content"><img src={article.img} alt="" draggable="false"/><div className="card-copy"><h2>{article.title}</h2><p>{article.description}</p></div></div></article>)}</div></div><div className="controls container"><a className="read-more mobile" href="https://www.photoroom.com/blog">Read more</a><div className="arrows"><button aria-label="Previous" disabled={ends.start} onClick={()=>move(-1)}><Arrow back/></button><button aria-label="Next" disabled={ends.end} onClick={()=>move(1)}><Arrow/></button></div></div></div></section></main>
}
