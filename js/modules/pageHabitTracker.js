import { CONFIG } from '../config.js';
import { formatRupiah, formatNumber } from '../utils/formatter.js';
import { unduhExcelHabit, unduhPdfHabit } from './habitExport.js';

const BATAS_TAMPIL = 200;

// Filter diingat selama halaman web terbuka, jadi tidak hilang saat pindah menu
const HABIT_STATE = {
  frekuensi: new Set(), // kosong = semua
  cari: ''
};

function kelompokEkspor(jenis, label) {
  const tombol = (format, teks, ikon, warna) => `
    <button type="button" data-ekspor="${jenis}" data-format="${format}" aria-label="${label}, ${teks}" class="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-bold transition disabled:opacity-40 disabled:cursor-not-allowed ${warna}">
      <i data-lucide="${ikon}" class="w-4 h-4"></i><span>${teks}</span>
    </button>`;
  return `
    <div class="flex items-center gap-2">
      <span class="text-xs font-semibold text-slate-400">${label}</span>
      ${tombol('excel', 'Excel', 'file-spreadsheet', 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/30')}
      ${tombol('pdf', 'PDF', 'file-text', 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-500/30')}
    </div>`;
}

export function renderPageHabitTracker(container, allRecords) {
  const mapPelanggan = {};
  allRecords.forEach((r) => {
    if (!mapPelanggan[r.idpel]) {
      mapPelanggan[r.idpel] = {
        idpel: r.idpel,
        nama: r.nama,
        tarif: r.tarif,
        daya: r.daya,
        daerah: r.daerah,
        alamat: r.alamat,
        frekuensi: 0,
        bulanList: [],
        totalTagihanAkumulasi: 0,
        kaliShuntrip: 0,
        masihNunggak: 0
      };
    }
    const item = mapPelanggan[r.idpel];
    if (!item.bulanList.includes(r.bulan)) item.bulanList.push(r.bulan);
    item.totalTagihanAkumulasi += r.rptag;
    if (r.eksekusiTE === 'Shuntrip') item.kaliShuntrip += 1;
    if (!r.isLunas) item.masihNunggak += 1;
  });

  // Frekuensi = jumlah bulan berbeda, jadi baris ganda di bulan yang sama tidak dihitung dua kali
  Object.values(mapPelanggan).forEach((p) => {
    p.bulanList.sort((a, b) => CONFIG.MONTH_ORDER.indexOf(a) - CONFIG.MONTH_ORDER.indexOf(b));
    p.frekuensi = p.bulanList.length;
  });

  const habitList = Object.values(mapPelanggan)
    .filter((p) => p.frekuensi >= 2)
    .sort((a, b) => b.frekuensi - a.frekuensi || b.totalTagihanAkumulasi - a.totalTagihanAkumulasi);

  const jumlahPerFrekuensi = {};
  habitList.forEach((p) => {
    jumlahPerFrekuensi[p.frekuensi] = (jumlahPerFrekuensi[p.frekuensi] || 0) + 1;
  });
  const pilihanFrekuensi = Object.keys(jumlahPerFrekuensi).map(Number).sort((a, b) => a - b);
  // Buang pilihan yang sudah tidak ada setelah data dimuat ulang
  HABIT_STATE.frekuensi.forEach((f) => {
    if (!jumlahPerFrekuensi[f]) HABIT_STATE.frekuensi.delete(f);
  });

  container.innerHTML = `
    <div class="glass-card p-6">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">ANALITIK HABIT PELANGGAN</span>
          <h3 class="text-lg font-extrabold text-white mt-2">Detektor Pelanggan Langganan Nunggak (${formatNumber(habitList.length)} IDPEL)</h3>
          <p class="text-xs text-slate-400">Daftar pelanggan yang muncul berulang kali (2 bulan atau lebih) pada daftar monitoring Shunt Trip 2026</p>
        </div>
        <input id="search-habit" type="text" placeholder="Cari IDPEL, Nama, atau Daerah..." class="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 w-full md:w-72" />
      </div>

      <div class="mt-5 pt-5 border-t border-slate-800">
        <p class="text-xs font-bold text-slate-300">Nunggak berapa kali dalam setahun? <span class="font-medium text-slate-400">Boleh pilih lebih dari satu.</span></p>
        <div id="habit-frekuensi" class="flex flex-wrap gap-2 mt-2.5"></div>
      </div>

      <div class="mt-5 pt-5 border-t border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <p id="habit-ringkasan" class="text-xs text-slate-300" aria-live="polite"></p>
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3 shrink-0">
          ${kelompokEkspor('filter', 'Ekspor sesuai filter')}
          ${kelompokEkspor('semua', `Ekspor semua (${formatNumber(habitList.length)})`)}
        </div>
      </div>
    </div>

    <div class="glass-card overflow-hidden">
      <div class="overflow-x-auto max-h-[540px]">
        <table class="w-full text-left data-table text-xs">
          <thead class="sticky top-0 z-10">
            <tr>
              <th class="py-3.5 px-4">Frekuensi</th>
              <th class="py-3.5 px-4">IDPEL & Nama Pelanggan</th>
              <th class="py-3.5 px-4">Tarif / Daya</th>
              <th class="py-3.5 px-4">Lingkup Daerah</th>
              <th class="py-3.5 px-4">Riwayat Bulan Muncul</th>
              <th class="py-3.5 px-4 text-right">Eks. Shuntrip</th>
              <th class="py-3.5 px-4 text-right">Total Akumulasi Tagihan</th>
            </tr>
          </thead>
          <tbody id="tbody-habit-tracker"></tbody>
        </table>
      </div>
    </div>
  `;

  const inputCari = document.getElementById('search-habit');
  inputCari.value = HABIT_STATE.cari;

  const getFiltered = () => {
    const q = HABIT_STATE.cari.toLowerCase().trim();
    return habitList.filter((p) =>
      (HABIT_STATE.frekuensi.size === 0 || HABIT_STATE.frekuensi.has(p.frekuensi)) &&
      `${p.idpel} ${p.nama} ${p.daerah}`.toLowerCase().includes(q)
    );
  };

  const infoEkspor = (jenis, jumlah) => {
    const dipilih = jenis === 'filter' ? [...HABIT_STATE.frekuensi].sort((a, b) => a - b) : [];
    const cari = jenis === 'filter' ? HABIT_STATE.cari.trim() : '';
    const bagian = [dipilih.length ? `Nunggak ${dipilih.map((f) => `${f}x`).join(', ')} dalam setahun` : 'Semua yang nunggak 2 kali atau lebih dalam setahun'];
    if (cari) bagian.push(`Pencarian "${cari}"`);
    const kode = [dipilih.length ? dipilih.map((f) => `${f}x`).join('-') : 'Semua'];
    if (cari) kode.push(`Cari-${cari.slice(0, 25)}`);
    return { keterangan: bagian.join('; '), kodeFile: kode.join('_'), jumlah };
  };

  const renderChips = () => {
    const chip = (nilai, label, jumlah, aktif) => `
      <button type="button" data-frekuensi="${nilai}" aria-pressed="${aktif}" class="px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
        aktif ? 'bg-amber-400 border-amber-400 text-slate-950' : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-amber-400'
      }">${label} <span class="font-medium">(${formatNumber(jumlah)})</span></button>`;
    document.getElementById('habit-frekuensi').innerHTML =
      chip('semua', 'Semua', habitList.length, HABIT_STATE.frekuensi.size === 0) +
      pilihanFrekuensi.map((f) => chip(f, `${f}x`, jumlahPerFrekuensi[f], HABIT_STATE.frekuensi.has(f))).join('');
  };

  const renderRows = () => {
    const filtered = getFiltered();
    const total = filtered.reduce((a, p) => a + p.totalTagihanAkumulasi, 0);
    document.getElementById('habit-ringkasan').innerHTML =
      `<strong class="text-white">${formatNumber(filtered.length)} pelanggan</strong> cocok dengan filter, total tagihan <strong class="text-white">${formatRupiah(total)}</strong>.` +
      (filtered.length > BATAS_TAMPIL ? ` Tabel menampilkan ${BATAS_TAMPIL} teratas, hasil ekspor memuat semuanya.` : '');
    container.querySelectorAll('[data-ekspor="filter"]').forEach((btn) => { btn.disabled = filtered.length === 0; });

    if (filtered.length === 0) {
      document.getElementById('tbody-habit-tracker').innerHTML =
        '<tr><td colspan="7" class="py-10 px-4 text-center text-slate-400">Tidak ada pelanggan yang cocok. Ubah pilihan jumlah nunggak atau kata pencarian.</td></tr>';
      return;
    }

    document.getElementById('tbody-habit-tracker').innerHTML = filtered.slice(0, BATAS_TAMPIL).map((p) => `
      <tr>
        <td class="py-3 px-4">
          <span class="whitespace-nowrap px-2.5 py-1 rounded-full text-xs font-extrabold ${
            p.frekuensi >= 6 ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' : 'bg-amber-500/20 text-amber-300'
          }">${p.frekuensi}x Bulan</span>
        </td>
        <td class="py-3 px-4">
          <div class="font-bold text-white">${p.nama}</div>
          <div class="font-mono text-[11px] text-cyan-400">${p.idpel}</div>
        </td>
        <td class="py-3 px-4 font-semibold text-amber-300">${p.tarif} / ${formatNumber(p.daya)} VA</td>
        <td class="py-3 px-4 font-semibold text-purple-300">${p.daerah}</td>
        <td class="py-3 px-4 max-w-xs">
          <div class="flex flex-wrap gap-1">
            ${p.bulanList.map((b) => `<span class="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-slate-300">${b}</span>`).join('')}
          </div>
        </td>
        <td class="py-3 px-4 text-right font-bold text-cyan-400">${p.kaliShuntrip}x</td>
        <td class="py-3 px-4 text-right font-extrabold text-white">${formatRupiah(p.totalTagihanAkumulasi)}</td>
      </tr>
    `).join('');
  };

  inputCari.addEventListener('input', () => {
    HABIT_STATE.cari = inputCari.value;
    renderRows();
  });

  document.getElementById('habit-frekuensi').addEventListener('click', (e) => {
    const nilai = e.target.closest('[data-frekuensi]')?.dataset.frekuensi;
    if (!nilai) return;
    if (nilai === 'semua') HABIT_STATE.frekuensi.clear();
    else if (!HABIT_STATE.frekuensi.delete(Number(nilai))) HABIT_STATE.frekuensi.add(Number(nilai));
    renderChips();
    renderRows();
  });

  container.querySelectorAll('[data-ekspor]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const jenis = btn.dataset.ekspor;
      const list = jenis === 'semua' ? habitList : getFiltered();
      const unduh = btn.dataset.format === 'pdf' ? unduhPdfHabit : unduhExcelHabit;
      unduh(list, infoEkspor(jenis, list.length));
    });
  });

  renderChips();
  renderRows();
  if (window.lucide) window.lucide.createIcons();
}
