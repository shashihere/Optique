import React, {useRef} from 'react';

export default function App(){
  const inputRef = useRef(null);
  function clearError(){inputRef.current.setCustomValidity('');}
  function submit(event){
    const input=inputRef.current;
    let valid=false;
    try {
      const address=new URL(/^https?:\/\//i.test(input.value.trim())?input.value.trim():`https://${input.value.trim()}`);
      valid=['http:','https:'].includes(address.protocol)&&address.hostname.includes('.')&&!/\s/.test(input.value);
    } catch {}
    if(!valid){
      event.preventDefault();
      input.setCustomValidity('Enter a valid product page or store address');
      input.reportValidity();
    }
  }
  return <main><section className="assessment" aria-labelledby="assessment-title">
    <div className="assessment-card">
      <div className="assessment-content">
        <h2 id="assessment-title">Want to increase your conversion rate by 50%?</h2>
        <p>Enter your product page and we'll tell you what to fix.</p>
        <form action="https://www.photoroom.com/tools/product-page-rater" method="get" onSubmit={submit}>
          <div className="input-wrap"><input ref={inputRef} onInput={clearError} type="text" inputMode="url" autoComplete="url" required aria-label="Your product page or website URL" placeholder="yourstore.com/products/scarf" name="url"/></div>
          <button type="submit"><span>Rate product page</span><span className="free">Free</span><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M11.2929 4.29289C11.6834 3.90237 12.3166 3.90237 12.7071 4.29289L19.7071 11.2929C20.0976 11.6834 20.0976 12.3166 19.7071 12.7071L12.7071 19.7071C12.3166 20.0976 11.6834 20.0976 11.2929 19.7071C10.9024 19.3166 10.9024 18.6834 11.2929 18.2929L16.5858 13H5C4.44772 13 4 12.5523 4 12C4 11.4477 4.44772 11 5 11H16.5858L11.2929 5.70711C10.9024 5.31658 10.9024 4.68342 11.2929 4.29289Z" clipRule="evenodd"/></svg></button>
        </form>
      </div>
      <div className="comparison"><img src="https://assets.21st.dev/42nd/studio/c5e34263323ffdfbc3d9280d7cf6b178f983bea92fc2583646c99eec7550bc42/assets/banner.webp" alt=""/></div>
    </div>
  </section></main>;
}
