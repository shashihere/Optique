const brands = [
  { name: 'Naver', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/naver_16_9.webp' },
  { name: 'Mercari', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/mercari_16_9.webp' },
  { name: 'Depop', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/depop_16_9.webp' },
  { name: 'Printify', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/printify_16_9.webp' },
  { name: 'DoorDash', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/doordash_16_9.webp' },
  { name: 'Rappi', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/rappi_16-9.webp' },
  { name: 'Decathlon', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/decathlon_16-9.webp' },
  { name: 'Wolt', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/wolt_16-9.webp' },
  { name: 'Palm Angels', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/palm_angels_16-9.webp' },
  { name: 'Layer', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/layer_16_9.webp' },
  { name: 'Yuka', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/yuka_16_9.webp' },
  { name: 'Selency', image: 'https://assets.21st.dev/42nd/studio/0551b163226983c86526ccd58c38d522fa34b40e04e516da37a54ba9bdaa1c25/assets/selency_16_9.webp' },
];

export default function App() {
  return (
    <main>
      <section className="customer-showcase" aria-label="Our customers">
        <div className="showcase-panel">
          <div className="showcase-copy">
            <p>Join <strong>1M+ businesses</strong> selling more with Photoroom</p>
            <a className="case-studies" href="https://www.photoroom.com/customer-stories">Discover our case studies</a>
          </div>
          <div className="brand-grid">
            {brands.map(({ name, image }) => (
              <div className="brand-tile" key={name}>
                <div className="brand-image"><img src={image} alt={name} /></div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
