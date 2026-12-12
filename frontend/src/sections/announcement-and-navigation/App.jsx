import React, {useEffect, useRef, useState} from 'react';
import menus from './menus.json';

const names=['Product','Solutions','Resources','Enterprise'];
const create='https://app.photoroom.com/u/create';
function Chevron({right=false}){return <svg className={right?'chevron right':'chevron'} viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>}
function MenuItem({item,editorial=false}){
 const [title,description]=item.text.split('\n');
 return <a href={item.url} className={`menu-item ${item.footer?'menu-footer':''} ${editorial&&!item.footer?'editorial':''}`}>
 {item.img && <img src={item.img} alt=""/>}
 <span className="item-copy"><span>{title}</span>{description&&<small>{description}</small>}</span><span className="item-arrow"><Chevron right/></span>
 </a>
}
function Menu({index}){return <div className={`mega-menu menu-${index}`} id="navigation-panel" role="region" aria-label={names[index]}>
 {menus[index].map((group,i)=><div className={`menu-column col-${i}`} key={group.title}>
 <div className="column-title">{index===0&&i===0?'Images':group.title}</div>
 {index===3&&i===2?<div className="sales-card"><div className="sales-icon">♧</div><h2>Scale your visual operations</h2><p>Custom plan, dedicated onboarding, and a team that knows e-commerce imaging.</p><a className="button dark" href="https://www.photoroom.com/contact-sales">Contact sales</a></div>:<div className="menu-links">{group.items.map(item=><MenuItem key={item.url} item={item} editorial={index===2&&i===2}/>)}</div>}
 </div>)}
 </div>}
export default function App(){
 const [announcement,setAnnouncement]=useState(()=>{try{return sessionStorage.getItem('announcement-dismissed')!=='1'}catch{return true}});
 const [open,setOpen]=useState(null); const [mobile,setMobile]=useState(false);
 const timeout=useRef();const header=useRef(); const hover=useRef();
 const cancel=()=>clearTimeout(timeout.current);
 const closeLater=()=>{cancel();timeout.current=setTimeout(()=>setOpen(null),150)};
 const openMenu=(i)=>{cancel();clearTimeout(hover.current);hover.current=setTimeout(()=>setOpen(i),open===null?200:0)};
 useEffect(()=>{const key=e=>{if(e.key==='Escape'){setOpen(null);setMobile(false)} };const outside=e=>{if(!header.current?.contains(e.target))setOpen(null)};document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside);return()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside)}},[]);
 function dismiss(){setAnnouncement(false);try{sessionStorage.setItem('announcement-dismissed','1')}catch{}}
 return <div id="reconstruction">
 <a className="skip" href="#main-content">Skip to content</a>
 {announcement&&<div className="announcement"><div className="announcement-copy"><span className="new"><i/>New</span><p>Selling online? Turn your product photos into video ads in a few clicks.</p><a href="https://www.photoroom.com/tools/video-generator/ad-maker">Make my video ad</a></div><button aria-label="Close" className="dismiss" onClick={dismiss}>×</button></div>}
 <header ref={header} onMouseEnter={cancel} onMouseLeave={()=>{clearTimeout(hover.current);closeLater()}}>
 <div className="header-inner"><div className="header-left"><a className="brand" aria-label="Photoroom home" href="/"><img src="https://assets.21st.dev/42nd/studio/7ab84502ba4b3ad7c52e7dc87404a7204d05cb189b4e9684b1a8a7a7d98daa4b/assets/logo.svg" alt="Photoroom"/></a>
 <nav aria-label="Main">{names.map((name,i)=><div key={name} className={`nav-item ${open===i?'selected':''}`} onMouseEnter={()=>openMenu(i)} onMouseLeave={()=>clearTimeout(hover.current)}>{i===3?<><a href="https://www.photoroom.com/enterprise">Enterprise</a><button aria-label="More Enterprise pages" aria-expanded={open===i} onClick={()=>{cancel();setOpen(open===i?null:i)}}><Chevron/></button></>:<button aria-expanded={open===i} aria-controls="navigation-panel" onClick={()=>{clearTimeout(hover.current);cancel();setOpen(open===i?null:i)}} onKeyDown={e=>{if(e.key==='ArrowDown'){e.preventDefault();setOpen(i);setTimeout(()=>document.querySelector('.mega-menu a')?.focus(),30)}}}>{name}<Chevron/></button>}</div>)}<a className="pricing" href="https://www.photoroom.com/pricing" onMouseEnter={()=>setOpen(null)}>Pricing</a></nav></div>
 <div className="header-actions"><a className="button login" href={create} target="_blank">Log in</a><a className="button outlined" href="https://www.photoroom.com/contact-sales">Contact sales</a><a className="button dark" href={create} target="_blank">Start creating</a></div>
 <button className="mobile-toggle" aria-label={mobile?'Close navigation':'Open navigation'} onClick={()=>{setOpen(null);setMobile(!mobile)}}>{mobile?'×':<span className="hamburger"><i/><i/><i/></span>}</button>
 </div>
 {open!==null&&<div className="menu-position" onMouseEnter={cancel} onMouseLeave={closeLater}><Menu index={open}/></div>}
 {mobile&&<div className="mobile-navigation"><div className="mobile-top"><button aria-label="Close navigation" onClick={()=>{setMobile(false);setOpen(null)}}>×</button></div><div className="mobile-scroll">{names.map((name,i)=><div className="mobile-row" key={name}><button aria-expanded={open===i} onClick={()=>setOpen(open===i?null:i)}>{name}<Chevron right={open!==i}/></button>{open===i&&<Menu index={i}/>}</div>)}<a className="mobile-pricing" href="https://www.photoroom.com/pricing">Pricing</a><div className="mobile-bottom"><a className="button" href={create}>Manage subscription</a><a className="button" href="https://www.photoroom.com/contact-sales">Contact sales</a><a className="store-badge" href="https://apps.apple.com/app/photoroom-ai-photo-editor/id1455009060"><span>●</span><div><small>Download on the</small>App Store</div></a><a className="store-badge" href="https://play.google.com/store/apps/details?id=com.photoroom.app"><span>▷</span><div><small>GET IT ON</small>Google Play</div></a><div className="socials"><a href="https://www.facebook.com/photoroom">f</a><a href="https://www.instagram.com/photoroom">◎</a><a href="https://www.tiktok.com/@photoroom">♪</a><a href="https://x.com/photoroom">𝕏</a><a href="https://www.youtube.com/@photoroom">▶</a></div></div></div></div>}

 </header>
 <main id="main-content"><section className="hero"><div className="desktop-media" aria-hidden="true"><video autoPlay muted playsInline loop preload="auto" src="https://assets.21st.dev/42nd/studio/7ab84502ba4b3ad7c52e7dc87404a7204d05cb189b4e9684b1a8a7a7d98daa4b/assets/hero-desktop.mp4"/></div><div className="hero-copy"><h1>Sell at first sight</h1><p>Turn your product photos into listing images and videos that help you sell.</p><a className="button purple" href={create} target="_blank">Start creating</a></div><div className="mobile-media" aria-hidden="true"><video autoPlay muted playsInline loop src="https://assets.21st.dev/42nd/studio/7ab84502ba4b3ad7c52e7dc87404a7204d05cb189b4e9684b1a8a7a7d98daa4b/assets/hero-mobile.mp4"/></div></section></main>
 </div>
}
