const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderCardsPage(tags,symbolMap){
  const cards=tags.map(t=>`
      <div class="card-item" data-card-id="${esc(t.id)}" data-selected="false">
        <label class="card-choice controls">
          <input type="checkbox" data-card-choice value="${esc(t.id)}">
          <span>Pilih ${esc(t.id)}</span>
        </label>
        <article class="card" data-tag-id="${esc(t.id)}">
        <header>CareTag <b>AR</b> <strong>${esc(t.id)}</strong></header>
        <p>${esc(t.name)}</p>
        <div class="icons">${t.symbolIds.map(id=>{
          const s=symbolMap.get(id);if(!s)throw Error(id);
          return `<img src="/catalog/${esc(s.svgPath)}" alt="${esc(s.title)}" title="${esc(s.title)}">`;
        }).join('')}</div>
        <img class="marker" src="/markers/${esc(t.id.toLowerCase())}.svg" alt="Marker ${esc(t.id)}">
        <footer>Pindai CareTag · Kartu simulasi UAS</footer>
        </article>
      </div>`).join('');
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="theme-color" content="#F5F8F7">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/cards.css">
  <title>CareTag AR</title>
</head>
<body data-card-size="compact" data-selection-empty="true">
  <div class="cards-shell">
    <nav class="cards-topbar controls" aria-label="Navigasi kartu">
      <a class="cards-back" href="/"><svg class="cards-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>Beranda</a>
      <a class="cards-wordmark" href="/" aria-label="CareTag AR, beranda">CareTag <span>AR</span></a>
    </nav>
    <main class="cards-page">
      <section class="print-intro controls" aria-labelledby="cardsTitle">
        <p class="cards-eyebrow"><svg class="cards-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"/><path d="M17.5 12h1"/></svg>KARTU SIAP CETAK</p>
        <h1 id="cardsTitle">CareTag <span>AR</span></h1>
        <p class="cards-description">Pilih kartu yang ingin Anda cetak dan pindai melalui kamera.</p>
        <p class="cards-hero-meta"><span class="cards-count">${tags.length} kartu tersedia</span></p>
      </section>
    <section class="print-settings controls" aria-label="Pengaturan cetak">
      <div class="print-options">
        <label class="size-field" for="cardSize">
          <span>Ukuran CareTag</span>
          <select id="cardSize" aria-describedby="sizeInfo">
            <option value="compact" selected>Ukuran kecil — 50 × 70 mm</option>
            <option value="large">Ukuran standar — 70 × 100 mm</option>
          </select>
        </label>
        <p id="sizeInfo" class="size-info" role="status">Marker 35 mm. Cocok untuk label pakaian berukuran kecil; uji pemindaian sebelum mencetak banyak.</p>
      </div>
      <div class="print-note">
        <svg class="cards-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>
        <div><strong>Ukuran kertas bebas · Skala 100%</strong><p>Pilih kertas sesuai printer, gunakan ukuran sebenarnya dan nonaktifkan header/footer. Potong pada garis putus-putus; jaga marker dan margin putih utuh.</p></div>
      </div>
    </section>
    <section class="selection-toolbar controls" aria-label="Pilih kartu untuk dicetak">
      <div class="selection-summary">
        <h2>Pilih kartu</h2>
        <p id="selectedCount" role="status" aria-live="polite">0 dari ${tags.length} kartu dipilih</p>
      </div>
      <div class="selection-actions">
        <button id="selectAllCards" class="selection-button" type="button">Pilih semua</button>
        <button id="clearCards" class="selection-button" type="button" disabled>Hapus pilihan</button>
      </div>
      <button id="printCards" class="print-button" type="button" disabled aria-describedby="selectedCount">
        <svg class="cards-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v7H6z"/><path d="M17.5 12h1"/></svg>
        <span id="printLabel">Cetak pilihan</span>
      </button>
    </section>
    <p class="print-empty">Belum ada kartu yang dipilih. Kembali ke halaman CareTag AR untuk memilih kartu.</p>
    <section class="sheet" aria-label="Daftar kartu CareTag">${cards}
    </section>
    </main>
  </div>
  <script src="/cards.js" defer></script>
</body>
</html>
`;
}
