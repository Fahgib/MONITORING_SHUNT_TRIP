import { formatRupiah, formatNumber } from '../utils/formatter.js';

const FILE_PREFIX = 'Langganan_Nunggak';

function tanggalHariIni() {
  const d = new Date();
  const iso = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const teks = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  return { iso, teks };
}

function namaFile(info, ext) {
  const bagian = [FILE_PREFIX, info.kodeFile, `${info.jumlah}_IDPEL`, tanggalHariIni().iso];
  return `${bagian.join('_').replace(/[^a-zA-Z0-9_-]+/g, '-')}.${ext}`;
}

function statusLunas(p) {
  return p.masihNunggak > 0 ? 'Belum Lunas' : 'Lunas';
}

function peringatan(pesan) {
  if (window.Swal) window.Swal.fire('Ekspor belum bisa dibuat', pesan, 'warning');
  else window.alert(pesan);
}

// info: { keterangan, kodeFile, jumlah, bulan } - bulan kosong berarti semua bulan
export function unduhExcelHabit(list, info) {
  if (!window.XLSX) return peringatan('Pustaka Excel belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
  if (list.length === 0) return peringatan('Tidak ada pelanggan yang cocok dengan filter ini.');

  const { utils } = window.XLSX;
  const header = [
    'No', 'IDPEL', 'Nama Pelanggan', 'Tarif', 'Daya (VA)', 'Lingkup Daerah', 'Alamat',
    'Jumlah Nunggak Setahun (Bulan)',
    info.bulan ? 'Bulan' : 'Riwayat Bulan',
    info.bulan ? `Status ${info.bulan}` : 'Belum Lunas (Bulan)',
    'Eks. Shuntrip (Kali)',
    info.bulan ? `Tagihan ${info.bulan} (Rp)` : 'Total Akumulasi Tagihan (Rp)'
  ];
  const baris = list.map((p, i) => [
    i + 1, p.idpel, p.nama, p.tarif, p.daya, p.daerah, p.alamat,
    p.frekuensi, p.bulanList.join(', '), info.bulan ? statusLunas(p) : p.masihNunggak, p.kaliShuntrip, p.totalTagihanAkumulasi
  ]);

  const ws = utils.aoa_to_sheet([header, ...baris]);
  ws['!cols'] = [5, 16, 30, 8, 11, 26, 45, 31, info.bulan ? 14 : 50, 20, 20, 28].map((wch) => ({ wch }));
  ws['!autofilter'] = { ref: ws['!ref'] };
  for (let r = 1; r <= baris.length; r++) {
    ws[utils.encode_cell({ r, c: 4 })].z = '#,##0';
    ws[utils.encode_cell({ r, c: 11 })].z = '#,##0';
  }

  const total = list.reduce((a, p) => a + p.totalTagihanAkumulasi, 0);
  const wsInfo = utils.aoa_to_sheet([
    ['Laporan', 'Pelanggan Langganan Nunggak - Monitoring Shunt Trip 2026'],
    ['Filter', info.keterangan],
    ['Jumlah pelanggan', list.length],
    [info.bulan ? `Total tagihan ${info.bulan} (Rp)` : 'Total akumulasi tagihan (Rp)', total],
    ['Tanggal ekspor', tanggalHariIni().teks]
  ]);
  wsInfo.B4.z = '#,##0';
  wsInfo['!cols'] = [{ wch: 30 }, { wch: 70 }];

  const wb = utils.book_new();
  utils.book_append_sheet(wb, ws, 'Langganan Nunggak');
  utils.book_append_sheet(wb, wsInfo, 'Keterangan');
  window.XLSX.writeFile(wb, namaFile(info, 'xlsx'));
}

export function unduhPdfHabit(list, info) {
  if (!window.jspdf) return peringatan('Pustaka PDF belum termuat. Periksa koneksi internet lalu muat ulang halaman.');
  if (list.length === 0) return peringatan('Tidak ada pelanggan yang cocok dengan filter ini.');

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('landscape', 'mm', 'a4');
  const lebar = doc.internal.pageSize.getWidth();
  const tinggi = doc.internal.pageSize.getHeight();
  const tanggal = tanggalHariIni().teks;
  const total = list.reduce((a, p) => a + p.totalTagihanAkumulasi, 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`DAFTAR PELANGGAN LANGGANAN NUNGGAK ${info.bulan ? `${info.bulan.toUpperCase()} ` : ''}2026`, 12, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const barisFilter = doc.splitTextToSize(`Filter: ${info.keterangan}`, lebar - 24);
  doc.text(barisFilter, 12, 20);
  const yRingkas = 20 + barisFilter.length * 4.5;
  doc.text(
    `Jumlah: ${formatNumber(list.length)} pelanggan   |   ${info.bulan ? `Total tagihan ${info.bulan}` : 'Total akumulasi tagihan'}: ${formatRupiah(total)}   |   Tanggal ekspor: ${tanggal}`,
    12, yRingkas
  );

  doc.autoTable({
    startY: yRingkas + 4,
    margin: { left: 12, right: 12, bottom: 14 },
    head: [['No', 'Nunggak', 'IDPEL', 'Nama Pelanggan', 'Tarif / Daya', 'Lingkup Daerah', info.bulan ? 'Bulan' : 'Riwayat Bulan', info.bulan ? 'Status' : 'Belum Lunas', 'Shuntrip', info.bulan ? 'Tagihan' : 'Total Tagihan']],
    body: list.map((p, i) => [
      i + 1,
      `${p.frekuensi}x`,
      p.idpel,
      p.nama,
      `${p.tarif} / ${formatNumber(p.daya)} VA`,
      p.daerah,
      p.bulanList.map((b) => (b === 'Agustus' ? 'Ags' : b.slice(0, 3))).join(', '),
      info.bulan ? statusLunas(p) : `${p.masihNunggak} bln`,
      `${p.kaliShuntrip}x`,
      formatRupiah(p.totalTagihanAkumulasi)
    ]),
    rowPageBreak: 'avoid',
    styles: { fontSize: 7.5, cellPadding: 1.6, valign: 'middle' },
    headStyles: { fillColor: [8, 145, 178], textColor: 255 },
    alternateRowStyles: { fillColor: [241, 245, 249] },
    columnStyles: {
      0: { cellWidth: 10, halign: 'right' },
      1: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 26 },
      4: { cellWidth: 30 },
      5: { cellWidth: 38 },
      6: { cellWidth: info.bulan ? 20 : 48 },
      7: { cellWidth: info.bulan ? 24 : 16, halign: 'center' },
      8: { cellWidth: 17, halign: 'center' },
      9: { cellWidth: 28, halign: 'right' }
    }
  });

  const jumlahHalaman = doc.internal.getNumberOfPages();
  doc.setFontSize(8);
  for (let i = 1; i <= jumlahHalaman; i++) {
    doc.setPage(i);
    doc.text(`Halaman ${i} dari ${jumlahHalaman}`, lebar - 12, tinggi - 6, { align: 'right' });
  }
  doc.save(namaFile(info, 'pdf'));
}
