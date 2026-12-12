export default function App() {
  return (
    <main>
      <section className="selling-cta" aria-labelledby="selling-title">
        <img className="selling-backdrop" src="https://assets.21st.dev/42nd/studio/3547021eebcfe674ca0328be77fab8e4d924ff7d0c1fe7f06aa9f9b368ff42f4/assets/footer.webp" alt="" />
        <div className="selling-content">
          <h1 id="selling-title">Start selling at first sight</h1>
          <p>Get listing-ready product visuals in seconds.</p>
          <div className="selling-actions">
            <a className="cta trial" href="https://app.photoroom.com/u/create" target="_blank" rel="noopener noreferrer">
              <span>Start free trial</span>
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M11.2929 4.29289C11.6834 3.90237 12.3166 3.90237 12.7071 4.29289L19.7071 11.2929C20.0976 11.6834 20.0976 12.3166 19.7071 12.7071L12.7071 19.7071C12.3166 20.0976 11.6834 20.0976 11.2929 19.7071C10.9024 19.3166 10.9024 18.6834 11.2929 18.2929L16.5858 13H5C4.44772 13 4 12.5523 4 12C4 11.4477 4.44772 11 5 11H16.5858L11.2929 5.70711C10.9024 5.31658 10.9024 4.68342 11.2929 4.29289Z" clipRule="evenodd" /></svg>
            </a>
            <a className="cta sales" href="https://www.photoroom.com/contact-sales"><span>Contact sales</span></a>
          </div>
        </div>
      </section>
    </main>
  );
}
