import { CONFIG } from '../config.js';
import {
  cleanRupiah,
  cleanDaya,
  formatRupiah,
  formatNumber,
  formatTanggalIndo
} from '../utils/formatter.js';

let PRA_TUL_STATE = {
  fileName: '',
  rawRows: [],
  filterStatus: 'ALL',
  searchQuery: ''
};

// Selalu mengambil data histori terbaru langsung dari STATE utama (mencegah 0 baris riwayat)
function getLatestMasterRecords(fallbackRecords) {
  if (typeof window.__GET_ALL_RECORDS__ === 'function') {
    const live = window.__GET_ALL_RECORDS__();
    if (Array.isArray(live) && live.length > 0) return live;
  }
  return Array.isArray(fallbackRecords) ? fallbackRecords : [];
}

function cleanIdpelLocal(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    if (!isFinite(val) || val <= 0) return '';
    return String(Math.trunc(val));
  }
  const str = String(val).replace(/^['"\s]+|['"\s]+$/g, '').replace(/\s+/g, '');
  if (!str) return '';
  if (/e\+/i.test(str)) {
    const num = Number(str.replace(',', '.'));
    if (!isNaN(num) && isFinite(num)) return String(Math.trunc(num));
  }
  const withoutDec = str.replace(/\.0+$/, '');
  const digitsOnly = withoutDec.replace(/[^\d]/g, '');
  return digitsOnly || withoutDec;
}

function getColFlex(row, aliases) {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const target = alias.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const found = keys.find((k) => k.toUpperCase().replace(/[^A-Z0-9]/g, '') === target);
    if (found !== undefined && row[found] !== '') {
      return row[found];
    }
  }
  return '';
}

function findHeaderRow(sheet) {
  const matrix = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const maxScan = Math.min(matrix.length, 10);
  for (let i = 0; i < maxScan; i++) {
    const cells = (matrix[i] || []).map((c) => String(c).trim().toUpperCase().replace(/[^A-Z0-9]/g, ''));
    if (cells.includes('IDPEL') || cells.includes('IDPELANGGAN')) {
      return i;
    }
  }
  return 0;
}

function buildHistoryMap(allRecords) {
  const map = new Map();
  (allRecords || []).forEach((r) => {
    const id = cleanIdpelLocal(r.idpel);
    if (!id) return;
    if (!map.has(id)) map.set(id, []);
    map.get(id).push({
      bulan: r.bulan,
      rptag: Number(r.rptag) || 0,
      eksekusiTE: r.eksekusiTE || 'Belum Eksekusi',
      isLunas: Boolean(r.isLunas),
      tanggalLunas: r.tanggalLunas || '',
      daerah: r.daerah || '-'
    });
  });
  return map;
}

function evaluatePraTulRows(rawRows, allRecords) {
  const historyMap = buildHistoryMap(allRecords);

  return rawRows.map((row, index) => {
    const histList = historyMap.get(row.idpel) || [];
    const sortedHist = [...histList].sort(
      (a, b) => CONFIG.MONTH_ORDER.indexOf(a.bulan) - CONFIG.MONTH_ORDER.indexOf(b.bulan)
    );

    const bulanList = [...new Set(sortedHist.map((h) => h.bulan).filter(Boolean))];
    const pernahMenunggak = bulanList.length > 0;
    const bulanTunggakText = pernahMenunggak ? bulanList.join(', ') : '';
    const totalRupiahRiwayat = sortedHist.reduce((acc, h) => acc + h.rptag, 0);
    const riwayatEksekusi = [...new Set(
      sortedHist.map((h) => h.eksekusiTE).filter((e) => e && e !== 'Belum Eksekusi')
    )].join(', ');

    return {
      ...row,
      no: index + 1,
      pernahMenunggak,
      bulanList,
      bulanTunggakText,
      frekuensiTunggak: sortedHist.length,
      totalRupiahRiwayat,
      riwayatEksekusi,
      histDetails: sortedHist
    };
  });
}

function unduhExcelHasilCek(evaluatedRows) {
  if (!window.XLSX) return;

  const pernahList = evaluatedRows.filter((r) => r.pernahMenunggak);
  const tidakPernahList = evaluatedRows.filter((r) => !r.pernahMenunggak);

  const sheetPernahData = pernahList.map((r, i) => ({
    No: i + 1,
    Idpel: r.idpel,
    Trf: r.trf,
    Daya: r.daya,
    Nama: r.nama,
    Alamat: r.alamat,
    Rupiah: r.rupiah,
    'Bulan Menunggak Sebelumnya': r.bulanTunggakText,
    'Jumlah Bulan Menunggak': r.bulanList.length,
    'Total Rupiah Riwayat Sebelumnya': r.totalRupiahRiwayat,
    'Riwayat Eksekusi TE': r.riwayatEksekusi || '-',
    X: r.x,
    Y: r.y
  }));

  const sheetTidakPernahData = tidakPernahList.map((r, i) => ({
    No: i + 1,
    Idpel: r.idpel,
    Trf: r.trf,
    Daya: r.daya,
    Nama: r.nama,
    Alamat: r.alamat,
    Rupiah: r.rupiah,
    'Bulan Menunggak Sebelumnya': '',
    X: r.x,
    Y: r.y
  }));

  const sheetGabunganData = evaluatedRows.map((r, i) => ({
    No: i + 1,
    Idpel: r.idpel,
    Trf: r.trf,
    Daya: r.daya,
    Nama: r.nama,
    Alamat: r.alamat,
    Rupiah: r.rupiah,
    'Bulan Menunggak Sebelumnya': r.bulanTunggakText,
    X: r.x,
    Y: r.y
  }));

  const wb = window.XLSX.utils.book_new();
  const ws1 = window.XLSX.utils.json_to_sheet(
    sheetPernahData.length ? sheetPernahData : [{ Info: 'Tidak ada IDPEL yang pernah menunggak sebelumnya' }]
  );
  const ws2 = window.XLSX.utils.json_to_sheet(
    sheetTidakPernahData.length ? sheetTidakPernahData : [{ Info: 'Semua IDPEL pernah menunggak sebelumnya' }]
  );
  const ws3 = window.XLSX.utils.json_to_sheet(sheetGabunganData);

  window.XLSX.utils.book_append_sheet(wb, ws1, 'Pernah Menunggak');
  window.XLSX.utils.book_append_sheet(wb, ws2, 'Tidak Pernah Menunggak');
  window.XLSX.utils.book_append_sheet(wb, ws3, 'Semua Data (Gabungan)');

  const today = new Date().toISOString().split('T')[0];
  window.XLSX.writeFile(wb, `Hasil_Cek_Riwayat_Pra_TUL_${today}.xlsx`);
}

function renderLembarPdfPelanggan(doc, item, todayStr, urutan = null, totalLembar = null) {
  doc.setFillColor(15, 23, 42);
  doc.rect(14, 12, 182, 22, 'F');

  doc.setTextColor(255, 230, 0);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('PT PLN (PERSERO)', 20, 21);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text('UNIT LAYANAN PELANGGAN (ULP) JATINEGARA', 20, 27);

  doc.setFontSize(8.5);
  doc.text(`Tanggal Cetak: ${todayStr}`, 190, 22, { align: 'right' });
  if (urutan !== null && totalLembar !== null) {
    doc.setTextColor(148, 163, 184);
    doc.text(`Lembar ${urutan} dari ${totalLembar}`, 190, 28, { align: 'right' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11.5);
  doc.setFont('helvetica', 'bold');
  doc.text('KARTU INFORMASI & RIWAYAT TUNGGAKAN PELANGGAN (TO PRA-TUL)', 105, 43, { align: 'center' });

  doc.setDrawColor(203, 213, 225);
  doc.line(14, 46, 196, 46);

  doc.autoTable({
    startY: 50,
    theme: 'grid',
    styles: { fontSize: 9, cellPadding: 2.6, textColor: [30, 41, 59] },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [241, 245, 249], cellWidth: 56 },
      1: { cellWidth: 126 }
    },
    body: [
      ['ID Pelanggan (IDPEL)', item.idpel],
      ['Nama Pelanggan', item.nama || '-'],
      ['Tarif / Kapasitas Daya', `${item.trf || '-'} / ${formatNumber(item.daya)} VA`],
      ['Alamat Lokasi', item.alamat || '-'],
      ['Tagihan TO Pra-TUL Saat Ini', formatRupiah(item.rupiah)],
      [
        'Status Riwayat Tunggakan',
        item.pernahMenunggak
          ? `PERNAH MENUNGGAK (${item.bulanList.length} Bulan: ${item.bulanTunggakText})`
          : 'TIDAK PERNAH MENUNGGAK PADA BULAN-BULAN SEBELUMNYA'
      ]
    ]
  });

  let currentY = doc.lastAutoTable.finalY + 8;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('RINCIAN RIWAYAT MONITORING BULAN-BULAN SEBELUMNYA', 14, currentY);
  currentY += 3.5;

  if (item.pernahMenunggak && item.histDetails.length > 0) {
    const isDense = item.histDetails.length > 6;
    const histBody = item.histDetails.map((h, i) => [
      i + 1,
      `${h.bulan} 2026`,
      formatRupiah(h.rptag),
      h.eksekusiTE,
      h.isLunas ? `Lunas (${formatTanggalIndo(h.tanggalLunas)})` : 'Belum Lunas'
    ]);

    doc.autoTable({
      startY: currentY,
      head: [['No', 'Bulan', 'Tagihan (Rp)', 'Tindakan / Eksekusi TE', 'Keterangan Pembayaran']],
      body: histBody,
      foot: [['', 'TOTAL RIWAYAT', formatRupiah(item.totalRupiahRiwayat), '', `${item.bulanList.length} Bulan Tercatat`]],
      theme: 'striped',
      headStyles: { fillColor: [14, 116, 144], textColor: 255, fontSize: isDense ? 8 : 8.5 },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: isDense ? 8 : 8.5 },
      styles: { fontSize: isDense ? 8 : 8.5, cellPadding: isDense ? 2 : 2.5 }
    });

    currentY = doc.lastAutoTable.finalY + 8;
  } else {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, currentY, 182, 16, 2, 2, 'FD');
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Tidak ditemukan riwayat tunggakan pada bulan-bulan sebelumnya dalam catatan monitoring.',
      20,
      currentY + 10
    );
    currentY += 23;
  }

  if (currentY > 225) {
    doc.addPage();
    currentY = 20;
  }

  doc.setFillColor(254, 249, 195);
  doc.setDrawColor(250, 204, 21);
  doc.roundedRect(14, currentY, 182, 22, 2, 2, 'FD');
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(113, 63, 18);
  doc.text('IMBAUAN PELAYANAN PELANGGAN:', 18, currentY + 6);
  doc.setFont('helvetica', 'normal');
  const noteLines = doc.splitTextToSize(
    'Mohon agar pembayaran tagihan listrik dilakukan tepat waktu sebelum tanggal 20 setiap bulannya melalui aplikasi PLN Mobile atau kanal pembayaran resmi untuk menghindari pemutusan sementara (Shunt Trip / Tusbung).',
    174
  );
  doc.text(noteLines, 18, currentY + 11.5);

  currentY += 31;

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.text('Diterima Oleh,', 45, currentY, { align: 'center' });
  doc.text('Petugas PLN ULP Jatinegara,', 155, currentY, { align: 'center' });

  doc.text('( _________________________ )', 45, currentY + 20, { align: 'center' });
  doc.text('( _________________________ )', 155, currentY + 20, { align: 'center' });
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('Pelanggan / Perwakilan', 45, currentY + 25, { align: 'center' });
  doc.text('Tim Pengendalian Piutang & AMR', 155, currentY + 25, { align: 'center' });
}

function unduhPdfPerIdpel(item) {
  if (!window.jspdf) {
    alert('Library PDF belum siap, silakan muat ulang halaman.');
    return;
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('portrait', 'mm', 'a4');
  const todayStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  renderLembarPdfPelanggan(doc, item, todayStr);

  const safeName = String(item.nama || 'Pelanggan')
    .replace(/[^a-zA-Z0-9]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 25);

  doc.save(`Riwayat_Pelanggan_${item.idpel}_${safeName}.pdf`);
}

function unduhSemuaPdfPernahMenunggak(evaluatedRows) {
  if (!window.jspdf) {
    alert('Library PDF belum siap, silakan muat ulang halaman.');
    return;
  }

  const pernahList = evaluatedRows.filter((r) => r.pernahMenunggak);
  if (pernahList.length === 0) {
    if (window.Swal) {
      window.Swal.fire({
        title: 'Tidak Ada Data',
        text: 'Tidak ditemukan pelanggan yang pernah menunggak pada file ini.',
        icon: 'info',
        background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
        color: document.documentElement.classList.contains('dark') ? '#f8fafc' : '#0f172a'
      });
    } else {
      alert('Tidak ditemukan pelanggan yang pernah menunggak pada file ini.');
    }
    return;
  }

  if (window.Swal) {
    window.Swal.fire({
      title: 'Menyusun PDF Gabungan...',
      text: `Memproses ${pernahList.length} lembar surat pelanggan yang pernah menunggak...`,
      allowOutsideClick: false,
      didOpen: () => window.Swal.showLoading(),
      background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
      color: document.documentElement.classList.contains('dark') ? '#f8fafc' : '#0f172a'
    });
  }

  setTimeout(() => {
    try {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF('portrait', 'mm', 'a4');
      const todayStr = new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      });

      pernahList.forEach((item, idx) => {
        if (idx > 0) doc.addPage();
        renderLembarPdfPelanggan(doc, item, todayStr, idx + 1, pernahList.length);
      });

      const todayIso = new Date().toISOString().split('T')[0];
      doc.save(`Semua_Surat_Pernah_Menunggak_${pernahList.length}_Pelanggan_${todayIso}.pdf`);

      if (window.Swal) {
        window.Swal.fire({
          title: 'PDF Gabungan Siap!',
          text: `Berhasil menggabungkan ${pernahList.length} pelanggan yang pernah menunggak ke dalam 1 file PDF siap cetak.`,
          icon: 'success',
          timer: 2500,
          showConfirmButton: false,
          background: document.documentElement.classList.contains('dark') ? '#0f172a' : '#ffffff',
          color: document.documentElement.classList.contains('dark') ? '#f8fafc' : '#0f172a'
        });
      }
    } catch (err) {
      console.error('Gagal menyusun PDF gabungan:', err);
      if (window.Swal) {
        window.Swal.fire('Gagal Membuat PDF', 'Terjadi kendala saat menyusun file PDF gabungan.', 'error');
      }
    }
  }, 150);
}

export function renderPageCekPraTul(container, allRecords) {
  const masterRecords = getLatestMasterRecords(allRecords);
  const hasMasterData = masterRecords.length > 0;
  const evaluatedRows = evaluatePraTulRows(PRA_TUL_STATE.rawRows, masterRecords);

  const totalUpload = evaluatedRows.length;
  const pernahCount = evaluatedRows.filter((r) => r.pernahMenunggak).length;
  const tidakPernahCount = totalUpload - pernahCount;
  const totalRpPraTul = evaluatedRows.reduce((acc, r) => acc + r.rupiah, 0);

  container.innerHTML = `
    <!-- PANEL UPLOAD EXCEL TO PRA-TUL -->
    <div class="glass-card p-6">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span class="px-2.5 py-1 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">VERIFIKASI RIWAYAT PELANGGAN</span>
          <h3 class="text-lg font-extrabold text-white mt-2">Cek Riwayat Tunggakan Pelanggan (TO Pra-TUL)</h3>
          <p class="text-xs text-slate-400 mt-0.5">
            Unggah file Excel daftar pelanggan (seperti <code>TO PRA TUL PELANGGAN AMR.xlsx</code>) untuk mengecek riwayat tunggakan bulan sebelumnya, ekspor Excel 2 kategori, dan cetak PDF satuan maupun gabungan penuh.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <label for="input-pra-tul-file" class="cursor-pointer flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-cyan-500/20">
            <i data-lucide="upload-cloud" class="w-4 h-4"></i>
            <span>${PRA_TUL_STATE.fileName ? 'Ganti File Excel Pra-TUL' : 'Upload Excel TO Pra-TUL'}</span>
          </label>
          <input type="file" id="input-pra-tul-file" accept=".xlsx,.xls,.csv" class="hidden" />

          ${
            totalUpload > 0
              ? `<button id="btn-download-excel-pratul" class="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition shadow-lg shadow-emerald-500/20">
                  <i data-lucide="file-spreadsheet" class="w-4 h-4"></i>
                  <span>Unduh Excel (2 Kategori)</span>
                </button>`
              : ''
          }

          ${
            pernahCount > 0
              ? `<button id="btn-download-all-pdf-pernah" class="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-xs transition shadow-lg shadow-rose-500/20">
                  <i data-lucide="printer" class="w-4 h-4"></i>
                  <span>Cetak Semua PDF Pernah Menunggak (${formatNumber(pernahCount)})</span>
                </button>`
              : ''
          }
        </div>
      </div>

      ${
        !hasMasterData
          ? `<div class="mt-4 p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-300 flex items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <i data-lucide="alert-triangle" class="w-4 h-4 shrink-0"></i>
                <span>Data histori utama sedang dimuat atau belum terhubung. Tunggu status pojok kiri bawah menjadi <strong>Terhubung</strong>, lalu klik tombol Cocokkan Ulang.</span>
              </div>
              <button id="btn-resync-pratul" class="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold text-[11px] shrink-0">Cocokkan Ulang</button>
            </div>`
          : ''
      }

      ${
        PRA_TUL_STATE.fileName
          ? `<div class="mt-4 flex items-center justify-between text-xs text-slate-400 bg-slate-950/80 border border-slate-800 rounded-xl px-4 py-2.5">
              <span>File aktif: <strong class="text-cyan-400">${PRA_TUL_STATE.fileName}</strong></span>
              <span>Database pembanding: <strong class="text-emerald-400">${formatNumber(masterRecords.length)} baris riwayat</strong></span>
            </div>`
          : ''
      }

      <!-- 4 KARTU RINGKASAN HASIL PENGECEKAN -->
      ${
        totalUpload > 0
          ? `<div class="grid grid-cols-1 md:grid-cols-4 gap-4 mt-5">
              <div class="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
                <span class="text-[11px] text-slate-400 font-semibold">Total IDPEL Diunggah</span>
                <p class="text-xl font-extrabold text-white mt-1">${formatNumber(totalUpload)} Pelanggan</p>
              </div>
              <div class="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
                <span class="text-[11px] text-slate-400 font-semibold">Pernah Menunggak Sebelumnya</span>
                <p class="text-xl font-extrabold text-rose-400 mt-1">${formatNumber(pernahCount)} Pelanggan</p>
              </div>
              <div class="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
                <span class="text-[11px] text-slate-400 font-semibold">Tidak Pernah Menunggak (Kosong)</span>
                <p class="text-xl font-extrabold text-emerald-400 mt-1">${formatNumber(tidakPernahCount)} Pelanggan</p>
              </div>
              <div class="p-4 rounded-xl bg-slate-950/80 border border-slate-800">
                <span class="text-[11px] text-slate-400 font-semibold">Total Rupiah TO Pra-TUL</span>
                <p class="text-xl font-extrabold text-cyan-400 mt-1">${formatRupiah(totalRpPraTul)}</p>
              </div>
            </div>`
          : ''
      }
    </div>

    ${
      totalUpload === 0
        ? `<div class="glass-card p-12 text-center max-w-xl mx-auto">
            <div class="w-16 h-16 rounded-2xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center mx-auto mb-4">
              <i data-lucide="file-check-2" class="w-8 h-8"></i>
            </div>
            <h4 class="text-base font-extrabold text-white">Belum Ada File TO Pra-TUL Diunggah</h4>
            <p class="text-xs text-slate-400 mt-2 leading-relaxed">
              Klik tombol <strong>Upload Excel TO Pra-TUL</strong> di atas untuk memuat daftar IDPEL pelanggan. Sistem akan otomatis menandai bulan-bulan menunggak sebelumnya, mengosongkan yang bersih, serta menyediakan cetak PDF satuan maupun gabungan penuh.
            </p>
          </div>`
        : `
          <!-- TABEL HASIL PENGECEKAN & TOMBOL CETAK PDF PER IDPEL -->
          <div class="glass-card overflow-hidden">
            <div class="p-5 border-b border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2">
                <button data-status="ALL" class="filter-pratul-btn px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  PRA_TUL_STATE.filterStatus === 'ALL'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300'
                }">Semua (${formatNumber(totalUpload)})</button>

                <button data-status="PERNAH" class="filter-pratul-btn px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  PRA_TUL_STATE.filterStatus === 'PERNAH'
                    ? 'bg-rose-500 text-white'
                    : 'bg-slate-800 text-rose-400'
                }">Pernah Menunggak (${formatNumber(pernahCount)})</button>

                <button data-status="TIDAK" class="filter-pratul-btn px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  PRA_TUL_STATE.filterStatus === 'TIDAK'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-emerald-400'
                }">Tidak Pernah (${formatNumber(tidakPernahCount)})</button>
              </div>

              <input id="search-pratul-input" type="text" value="${PRA_TUL_STATE.searchQuery}" placeholder="Cari IDPEL / Nama / Alamat..." class="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-cyan-500 w-full md:w-72" />
            </div>

            <div class="overflow-x-auto max-h-[540px]">
              <table class="w-full text-left data-table text-xs">
                <thead class="sticky top-0 z-10">
                  <tr>
                    <th class="py-3.5 px-4">No</th>
                    <th class="py-3.5 px-4">IDPEL</th>
                    <th class="py-3.5 px-4">Nama & Alamat Pelanggan</th>
                    <th class="py-3.5 px-4">Tarif / Daya</th>
                    <th class="py-3.5 px-4 text-right">Rupiah Pra-TUL</th>
                    <th class="py-3.5 px-4">Riwayat Bulan Menunggak</th>
                    <th class="py-3.5 px-4 text-center">Cetak PDF Satuan</th>
                  </tr>
                </thead>
                <tbody id="tbody-cek-pratul"></tbody>
              </table>
            </div>
          </div>
        `
    }
  `;

  // Handler tombol Cocokkan Ulang jika user sempat masuk saat data utama belum selesai unduh
  const btnResync = document.getElementById('btn-resync-pratul');
  if (btnResync) {
    btnResync.addEventListener('click', () => {
      renderPageCekPraTul(container, getLatestMasterRecords(allRecords));
    });
  }

  // Handler upload file Excel TO Pra-TUL (selalu mengambil data histori terbaru)
  const inputFile = document.getElementById('input-pra-tul-file');
  if (inputFile) {
    inputFile.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const buf = await file.arrayBuffer();
      const wb = window.XLSX.read(new Uint8Array(buf), { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      const sheet = wb.Sheets[firstSheetName];
      const headerRow = findHeaderRow(sheet);
      const jsonRows = window.XLSX.utils.sheet_to_json(sheet, { range: headerRow, defval: '' });

      const parsedRows = [];
      jsonRows.forEach((r) => {
        const idpel = cleanIdpelLocal(getColFlex(r, ['Idpel', 'IDPEL', 'ID Pelanggan', 'No Pelanggan']));
        if (!idpel) return;

        parsedRows.push({
          idpel,
          trf: String(getColFlex(r, ['Trf', 'TARIF', 'Golongan Tarif']) || '-').trim().toUpperCase(),
          daya: cleanDaya(getColFlex(r, ['Daya', 'DAYA', 'Daya (VA)'])),
          nama: String(getColFlex(r, ['Nama', 'NAMA', 'Nama Pelanggan']) || '-').trim(),
          alamat: String(getColFlex(r, ['Alamat', 'ALAMAT', 'Lokasi']) || '-').trim(),
          rupiah: cleanRupiah(getColFlex(r, ['Rupiah', 'RPTAG', 'Tagihan', 'Nominal'])),
          x: getColFlex(r, ['X', 'Lat', 'Latitude']),
          y: getColFlex(r, ['Y', 'Lng', 'Lon', 'Longitude'])
        });
      });

      PRA_TUL_STATE.fileName = file.name;
      PRA_TUL_STATE.rawRows = parsedRows;
      renderPageCekPraTul(container, getLatestMasterRecords(allRecords));
    });
  }

  const btnDownloadExcel = document.getElementById('btn-download-excel-pratul');
  if (btnDownloadExcel) {
    btnDownloadExcel.addEventListener('click', () => {
      unduhExcelHasilCek(evaluatedRows);
    });
  }

  const btnDownloadAllPdf = document.getElementById('btn-download-all-pdf-pernah');
  if (btnDownloadAllPdf) {
    btnDownloadAllPdf.addEventListener('click', () => {
      unduhSemuaPdfPernahMenunggak(evaluatedRows);
    });
  }

  if (totalUpload > 0) {
    const renderTableBody = () => {
      const q = PRA_TUL_STATE.searchQuery.toLowerCase().trim();
      const filtered = evaluatedRows.filter((r) => {
        if (PRA_TUL_STATE.filterStatus === 'PERNAH' && !r.pernahMenunggak) return false;
        if (PRA_TUL_STATE.filterStatus === 'TIDAK' && r.pernahMenunggak) return false;
        if (q && !(`${r.idpel} ${r.nama} ${r.alamat} ${r.bulanTunggakText}`.toLowerCase().includes(q))) {
          return false;
        }
        return true;
      });

      const tbody = document.getElementById('tbody-cek-pratul');
      if (!tbody) return;

      if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-500">Tidak ada data yang cocok dengan pencarian Anda.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtered.map((r) => `
        <tr>
          <td class="py-3 px-4 font-semibold text-slate-400">${r.no}</td>
          <td class="py-3 px-4 font-mono text-cyan-400 font-bold">${r.idpel}</td>
          <td class="py-3 px-4 max-w-xs">
            <div class="font-bold text-white">${r.nama}</div>
            <div class="text-[11px] text-slate-400 truncate" title="${r.alamat}">${r.alamat}</div>
          </td>
          <td class="py-3 px-4">
            <span class="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-bold">${r.trf}</span>
            <span class="ml-1 text-slate-200 font-semibold">${formatNumber(r.daya)} VA</span>
          </td>
          <td class="py-3 px-4 text-right font-bold text-white">${formatRupiah(r.rupiah)}</td>
          <td class="py-3 px-4">
            ${
              r.pernahMenunggak
                ? `<div class="flex flex-wrap gap-1">
                    ${r.bulanList.map((b) => `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">${b}</span>`).join('')}
                   </div>`
                : `<span class="text-slate-500"></span>`
            }
          </td>
          <td class="py-3 px-4 text-center">
            <button data-no="${r.no}" class="btn-pdf-idpel px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 text-rose-300 hover:text-white font-bold text-xs transition inline-flex items-center gap-1.5">
              <i data-lucide="file-text" class="w-3.5 h-3.5"></i>
              <span>Unduh PDF</span>
            </button>
          </td>
        </tr>
      `).join('');

      tbody.querySelectorAll('.btn-pdf-idpel').forEach((btn) => {
        btn.addEventListener('click', () => {
          const no = Number(btn.getAttribute('data-no'));
          const item = evaluatedRows.find((x) => x.no === no);
          if (item) unduhPdfPerIdpel(item);
        });
      });

      if (window.lucide) window.lucide.createIcons();
    };

    container.querySelectorAll('.filter-pratul-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        PRA_TUL_STATE.filterStatus = btn.getAttribute('data-status');
        renderPageCekPraTul(container, getLatestMasterRecords(allRecords));
      });
    });

    const searchInput = document.getElementById('search-pratul-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        PRA_TUL_STATE.searchQuery = e.target.value;
        renderTableBody();
      });
    }

    renderTableBody();
  }

  if (window.lucide) window.lucide.createIcons();
}
