import { CONFIG } from '../config.js';
import { formatRupiah, formatNumber } from '../utils/formatter.js';
import { unduhExcelHabit, unduhPdfHabit } from './habitExport.js';

const BATAS_TAMPIL = 200;

// Filter diingat selama halaman web terbuka, jadi tidak hilang saat pindah menu
const HABIT_STATE = {
  frekuensi: 0, // 0 = semua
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

// Jumlah nunggak (frekuensi) selalu dihitung dari setahun penuh.
// Daftar, tagihan, shuntrip, dan ekspor mengikuti pilihan Bulan di atas halaman.
export function renderPageHabitTracker(container, allRecords, selectedMonth = 'ALL') {
  const bulanDipilih = selectedMonth === 'ALL' ? '' : selectedMonth;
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
        bulanSetahun: new Set(),
        bulanList: [],
        totalTagihanAkumulasi: 0,
        kaliShuntrip: 0,
        masihNunggak: 0
      };
    }
    const item = mapPelanggan[r.idpel];
    item.bulanSetahun.add(r.bulan);
    if (bulanDipilih && r.bulan !== bulanDipilih) return;
    if (!item.bulanList.includes(r.bulan)) item.bulanList.push(r.bulan);
    item.totalTagihanAkumulasi += r.rptag;
    if (r.eksekusiTE === 'Shuntrip') item.kaliShuntrip += 1;
    if (!r.isLunas) item.masihNunggak += 1;
  });

  // Frekuensi = jumlah bulan berbeda, jadi baris ganda di bulan yang sama tidak dihitung dua kali
  Object.values(mapPelanggan).forEach((p) => {
    p.bulanList.sort((a, b) => CONFIG.MONTH_ORDER.indexOf(a) - CONFIG.MONTH_ORDER.indexOf(b));
    p.frekuensi = p.bulanSetahun.size;
  });

  const langgananSetahun = Object.values(mapPelanggan).filter((p) => p.frekuensi >= 2);
  const habitList = langgananSetahun
    .filter((p) => p.bulanList.length > 0)
    .sort((a, b) => b.frekuensi - a.frekuensi || b.totalTagihanAkumulasi - a.totalTagihanAkumulasi);

  // Pilihan 2x, 3x, dst. tetap lengkap walau di bulan yang dipilih jumlahnya 0
  const jumlahPerFrekuensi = {};
  langgananSetahun.forEach((p) => { jumlahPerFrekuensi[p.frekuensi] = 0; });
  habitList.forEach((p) => { jumlahPerFrekuensi[p.frekuensi] += 1; });
  const pilihanFrekuensi = Object.keys(jumlahPerFrekuensi).map(Number).sort((a, b) => a - b);
  // Buang pilihan yang sudah tidak ada setelah data dimuat ulang
  if (!(HABIT_STATE.frekuensi in jumlahPerFrekuensi)) HABIT_STATE.frekuensi = 0;

  container.innerHTML = `
    <div class="glass-card p-6">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">ANALITIK HABIT PELANGGAN</span>
          <h3 class="text-lg font-extrabold text-white mt-2">Detektor Pelanggan Langganan Nunggak${bulanDipilih ? ` ${bulanDipilih} 2026` : ''} (${formatNumber(habitList.length)} IDPEL)</h3>
          <p class="text-xs text-slate-400">${bulanDipilih
            ? `Pelanggan yang nunggak di ${bulanDipilih} dan total nunggak 2 bulan atau lebih sepanjang 2026. Tagihan yang tampil hanya bulan ${bulanDipilih}.`
            : 'Daftar pelanggan yang muncul berulang kali (2 bulan atau lebih) pada daftar monitoring Shunt Trip 2026'}</p>
        </div>
        <div class="flex flex-col sm:flex-row sm:items-end gap-3 shrink-0">
          <label class="block">
            <span class="block text-xs font-semibold text-slate-400 mb-1.5">Jumlah nunggak dalam setahun</span>
            <select id="habit-frekuensi" class="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs font-bold text-white focus:outline-none focus:border-amber-400 cursor-pointer w-full sm:w-56">
              <option value="0">Semua (${formatNumber(habitList.length)} pelanggan)</option>
              ${pilihanFrekuensi.map((f) => `<option value="${f}">${f}x nunggak (${formatNumber(jumlahPerFrekuensi[f])} pelanggan)</option>`).join('')}
            </select>
          </label>
          <input id="search-habit" type="text" placeholder="Cari IDPEL, Nama, atau Daerah..." class="bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 w-full sm:w-64" />
        </div>
      </div>

      <div class="mt-5 pt-5 border-t border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <p id="habit-ringkasan" class="text-xs text-slate-300" aria-live="polite"></p>
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3 shrink-0">
          ${kelompokEkspor('filter', 'Ekspor sesuai filter')}
          ${kelompokEkspor('semua', `Ekspor semua${bulanDipilih ? ` ${bulanDipilih}` : ''} (${formatNumber(habitList.length)})`)}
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
              <th class="py-3.5 px-4">${bulanDipilih ? 'Bulan' : 'Riwayat Bulan Muncul'}</th>
              <th class="py-3.5 px-4 text-right">Eks. Shuntrip</th>
              <th class="py-3.5 px-4 text-right">${bulanDipilih ? `Tagihan ${bulanDipilih}` : 'Total Akumulasi Tagihan'}</th>
            </tr>
          </thead>
          <tbody id="tbody-habit-tracker"></tbody>
        </table>
      </div>
    </div>
  `;

  const inputCari = document.getElementById('search-habit');
  inputCari.value = HABIT_STATE.cari;
  const pilihFrekuensi = document.getElementById('habit-frekuensi');
  pilihFrekuensi.value = String(HABIT_STATE.frekuensi);

  const getFiltered = () => {
    const q = HABIT_STATE.cari.toLowerCase().trim();
    return habitList.filter((p) =>
      (!HABIT_STATE.frekuensi || p.frekuensi === HABIT_STATE.frekuensi) &&
      `${p.idpel} ${p.nama} ${p.daerah}`.toLowerCase().includes(q)
    );
  };

  const infoEkspor = (jenis, jumlah) => {
    const dipilih = jenis === 'filter' ? HABIT_STATE.frekuensi : 0;
    const cari = jenis === 'filter' ? HABIT_STATE.cari.trim() : '';
    const bagian = [bulanDipilih ? `Bulan ${bulanDipilih} 2026` : 'Semua bulan (Jan - Des 2026)'];
    bagian.push(dipilih ? `Nunggak ${dipilih}x dalam setahun` : 'Semua yang nunggak 2 kali atau lebih dalam setahun');
    if (cari) bagian.push(`Pencarian "${cari}"`);
    const kode = [dipilih ? `${dipilih}x` : 'Semua'];
    if (bulanDipilih) kode.unshift(bulanDipilih);
    if (cari) kode.push(`Cari-${cari.slice(0, 25)}`);
    return { keterangan: bagian.join('; '), kodeFile: kode.join('_'), jumlah, bulan: bulanDipilih };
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
        '<tr><td colspan="7" class="py-10 px-4 text-center text-slate-400">Tidak ada pelanggan yang cocok. Ubah pilihan bulan, jumlah nunggak, atau kata pencarian.</td></tr>';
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

  pilihFrekuensi.addEventListener('change', () => {
    HABIT_STATE.frekuensi = Number(pilihFrekuensi.value);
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

  renderRows();
  if (window.lucide) window.lucide.createIcons();
}
