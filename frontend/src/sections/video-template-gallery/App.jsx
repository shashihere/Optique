import React, {useEffect, useRef, useState} from 'react';
import gallery from './gallery.json';
const names=['All','Beauty','Christmas','Food & Drink','Ads','Motion','Black Friday','Dresses','UGC','Product Unboxing','Tops','Bottoms','Outerwear','Accessories','Footwear','Bags','Furniture'];
function VideoCard({card}) {
 const ref=useRef(null);
 useEffect(()=>{const video=ref.current;const observer=new IntersectionObserver(([entry])=>{if(entry.isIntersecting)video.play().catch(()=>{});else video.pause();},{threshold:0.01});observer.observe(video);return ()=>observer.disconnect();},[]);
 return <li><a className="template" href={card.href} aria-label={card.label}><video ref={ref} src={card.src} poster={card.poster} muted loop playsInline disablePictureInPicture preload="none"/><span aria-hidden="true">Use template</span></a></li>;
}
export default function App(){
 const [category,setCategory]=useState('Beauty');const tabs=useRef([]);
 const group=gallery.find(g=>g.name===category);
 function choose(name,index,focus=false){setCategory(name);if(focus){tabs.current[index].focus();tabs.current[index].scrollIntoView({block:'nearest',inline:'nearest'});}}
 function onKey(e,index){let next=index;if(e.key==='ArrowRight')next=(index+1)%names.length;else if(e.key==='ArrowLeft')next=(index-1+names.length)%names.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=names.length-1;else return;e.preventDefault();choose(names[next],next,true);}
 return <main><section className="video-gallery" aria-label="Video template gallery"><div className="content"><header><div className="eyebrow">Video templates</div><div className="title-row"><h2>Video ideas for every product and every season</h2><a className="discover" href="https://app.photoroom.com/u/ai-images/video-generator?templateGroup=all" target="_blank" rel="noreferrer">Discover all templates</a></div></header><div className="gallery-body"><div className="tabs" role="tablist" aria-label="Product video categories">{names.map((name,i)=><button key={name} ref={el=>tabs.current[i]=el} role="tab" id={'tab-'+i} aria-controls="templates" aria-selected={category===name} tabIndex={category===name?0:-1} onKeyDown={e=>onKey(e,i)} onClick={()=>choose(name,i)}>{name}</button>)}</div><div role="tabpanel" id="templates" aria-labelledby={'tab-'+names.indexOf(category)} tabIndex={0}><ul key={category}>{group.cards.map(card=><VideoCard key={card.href} card={card}/>)}</ul></div></div><a className="discover mobile" href="https://app.photoroom.com/u/ai-images/video-generator?templateGroup=all" target="_blank" rel="noreferrer">Discover all templates</a></div></section></main>;
}
