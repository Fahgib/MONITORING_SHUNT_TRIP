import { CONFIG } from '../config.js';
import {
  cleanRupiah,
  cleanDaya,
  cleanIdpel,
  cleanTarif,
  getKategoriDaya,
  cleanDate,
  normalizeEksekusiTE,
  normalizeRequestNiaga
} from '../utils/formatter.js';
import { detectLingkupDaerah } from './daerahMapper.js';

export function buildGoogleSheetExportUrl(rawUrl) {
  if (!rawUrl) return '';
  const match = rawUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=xlsx`;
  }
  return rawUrl;
}

export function getManualLunasUpdates() {
  try {
    const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.MANUAL_LUNAS);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveManualLunasUpdate(rowKey, tanggalLunas) {
  const current = getManualLunasUpdates();
  if (tanggalLunas) {
    current[rowKey] = tanggalLunas;
  } else {
    delete current[rowKey];
  }
  localStorage.setItem(CONFIG.STORAGE_KEYS.MANUAL_LUNAS, JSON.stringify(current));
}

// Mengambil nilai kolom secara fleksibel (tahan spasi ekstra, huruf besar/kecil, & nama kolom alternatif)
function getColValue(row, aliases) {
  const keys = Object.keys(row);
  for (const alias of aliases) {
    const target = alias.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const foundKey = keys.find((k) => k.toUpperCase().replace(/[^A-Z0-9]/g, '') === target);
    if (foundKey !== undefined && row[foundKey] !== '') {
      return row[foundKey];
    }
  }
  return '';
}

const BULAN_ALIASES = [
  { std: 'Januari', num: 1, keys: ['januari', 'january', 'jan'] },
  { std: 'Februari', num: 2, keys: ['februari', 'pebruari', 'february', 'feb'] },
  { std: 'Maret', num: 3, keys: ['maret', 'march', 'mar'] },
  { std: 'April', num: 4, keys: ['april', 'apr'] },
  { std: 'Mei', num: 5, keys: ['mei', 'may'] },
  { std: 'Juni', num: 6, keys: ['juni', 'june', 'jun'] },
  { std: 'Juli', num: 7, keys: ['juli', 'july', 'jul'] },
  { std: 'Agustus', num: 8, keys: ['agustus', 'august', 'ags', 'agu', 'aug'] },
  { std: 'September', num: 9, keys: ['september', 'sept', 'sep'] },
  { std: 'Oktober', num: 10, keys: ['oktober', 'october', 'okt', 'oct'] },
  { std: 'November', num: 11, keys: ['november', 'nopember', 'nov', 'nop'] },
  { std: 'Desember', num: 12, keys: ['desember', 'december', 'des', 'dec'] }
];

function normalizeBulan(rawBulan, sheetName) {
  const checkText = (txt) => {
    const s = String(txt || '').trim().toLowerCase();
    if (!s) return '';

    // Jika tertulis angka bulan 1 - 12 (misal "11" atau "12")
    const numOnly = parseInt(s, 10);
    if (/^\d{1,2}$/.test(s) && numOnly >= 1 && numOnly <= 12) {
      const byNum = BULAN_ALIASES.find((b) => b.num === numOnly);
      if (byNum) return byNum.std;
    }

    for (const item of BULAN_ALIASES) {
      if (item.keys.some((k) => new RegExp(`\\b${k}\\b`, 'i').test(s) || s.includes(k))) {
        return item.std;
      }
    }
    return '';
  };

  return checkText(rawBulan) || checkText(sheetName) || '';
}

// Mendeteksi baris judul kolom (header) otomatis walau ada baris judul/kop di atas tabel
function findHeaderRowIndex(sheet) {
  const matrix = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const maxScan = Math.min(matrix.length, 10);
  for (let i = 0; i < maxScan; i++) {
    const rowCells = (matrix[i] || []).map((c) => String(c).trim().toUpperCase().replace(/[^A-Z0-9]/g, ''));
    if (rowCells.includes('IDPEL') || rowCells.includes('IDPELANGGAN')) {
      return i;
    }
  }
  return 0;
}

// Mendeteksi semua sheet AMR bulanan secara fleksibel
function getValidTargetSheets(workbook) {
  const ignoredKeywords = ['LAPORAN', 'AMI', 'REKAP', 'SUMMARY', 'TEMPLATE', 'DASHBOARD'];
  const targetUpper = CONFIG.TARGET_SHEETS.map((s) => s.toUpperCase());

  return workbook.SheetNames.filter((name) => {
    const upper = name.trim().toUpperCase();
    if (targetUpper.includes(upper)) return true;
    if (ignoredKeywords.some((kw) => upper.includes(kw))) return false;
    return Boolean(normalizeBulan('', name));
  });
}

export function parseWorkbookToRecords(workbook) {
  const manualUpdates = getManualLunasUpdates();
  const records = [];
  const sheetsToRead = getValidTargetSheets(workbook);

  sheetsToRead.forEach((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) return;

    const headerRow = findHeaderRowIndex(sheet);
    const rows = window.XLSX.utils.sheet_to_json(sheet, { range: headerRow, defval: '' });

    rows.forEach((row, idx) => {
      const rawBulan = getColValue(row, ['Bulan', 'Periode', 'Bln']);
      const bulan = normalizeBulan(rawBulan, sheetName);
      const rawIdpel = getColValue(row, ['IDPEL', 'ID Pelanggan', 'No Pelanggan', 'ID']);
      const idpel = cleanIdpel(rawIdpel);

      if (!bulan || !idpel) return;

      const rowKey = `${bulan}_${idpel}_${idx}`;
      const daya = cleanDaya(getColValue(row, ['DAYA', 'Daya (VA)', 'Daya (kVA)', 'Kapasitas']));
      const rptag = cleanRupiah(getColValue(row, ['RPTAG', 'RP TAG', 'Tagihan', 'Rupiah', 'RPTOT', 'Nilai Tagihan', 'Nominal']));
      const alamat = String(getColValue(row, ['ALAMAT', 'Alamat Pelanggan', 'Lokasi']) || '').trim();
      const rawTglLunas = getColValue(row, ['Tanggal Lunas', 'Tgl Lunas', 'Pelunasan', 'Tgl Bayar', 'Status Lunas', 'Lunas']);
      const tanggalAsli = cleanDate(rawTglLunas);
      const tanggalLunas = manualUpdates[rowKey] !== undefined ? manualUpdates[rowKey] : tanggalAsli;

      const eksekusiTE = normalizeEksekusiTE(getColValue(row, ['Eksekusi TE', 'Eksekusi', 'Tindakan', 'Status Eksekusi', 'Ket Eksekusi']));
      const requestNiaga = normalizeRequestNiaga(getColValue(row, ['Request Niaga', 'Req Niaga', 'Request']));

      records.push({
        rowKey,
        sheetName,
        bulan,
        idpel,
        nama: String(getColValue(row, ['NAMA', 'Nama Pelanggan']) || '-').trim(),
        tarif: cleanTarif(getColValue(row, ['TARIF', 'Golongan Tarif', 'Gol Tarif'])),
        daya,
        kategoriDaya: getKategoriDaya(daya),
        alamat,
        daerah: detectLingkupDaerah(alamat),
        rptag,
        requestNiaga,
        eksekusiTE,
        tanggalLunas,
        isLunas: Boolean(tanggalLunas),
        isManualUpdate: Boolean(manualUpdates[rowKey])
      });
    });
  });

  return records;
}

export async function loadFromArrayBuffer(buffer) {
  const data = new Uint8Array(buffer);
  const workbook = window.XLSX.read(data, { type: 'array', cellDates: true });
  return parseWorkbookToRecords(workbook);
}