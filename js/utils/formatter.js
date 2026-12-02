const MONTH_NAME_MAP = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, pebruari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  ags: 8, agu: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oct: 10, oktober: 10, october: 10,
  nov: 11, nop: 11, november: 11, nopember: 11,
  des: 12, dec: 12, desember: 12, december: 12
};

// Membersihkan nilai RPTAG dari segala format mata uang, ribuan, desimal, & satuan singkatan
export function cleanRupiah(val) {
  if (val === null || val === undefined || val === '') return 0;

  if (typeof val === 'number') {
    if (!isFinite(val) || val <= 0) return 0;
    // Angka desimal ribuan di Excel US-locale (misal 840.844 -> 840844, 42.7 -> 42700)
    if (val < 1000) {
      return Math.round(val * 1000);
    }
    return Math.round(val);
  }

  let s = String(val).trim();
  if (!s) return 0;

  // Hapus teks mata uang (Rp, Rp., IDR) dan akhiran ,- atau .-
  s = s.replace(/(rp\.?|idr)/gi, '').trim();
  s = s.replace(/[,.\-]+$/, '').trim();
  s = s.replace(/\s+/g, '');

  if (!s || s === '-' || s === '0' || /^(nan|null|n\/a)$/i.test(s)) return 0;

  // Dukungan singkatan satuan uang (contoh: 1,5Jt, 2.5Juta, 500Rb)
  const unitMatch = s.match(/^([\d.,]+)(jt|juta|m|rb|ribu|k)$/i);
  if (unitMatch) {
    const base = parseFloat(unitMatch[1].replace(',', '.'));
    const unit = unitMatch[2].toLowerCase();
    if (!isNaN(base)) {
      if (unit === 'jt' || unit === 'juta') return Math.round(base * 1_000_000);
      if (unit === 'm') return Math.round(base * 1_000_000_000);
      if (unit === 'rb' || unit === 'ribu' || unit === 'k') return Math.round(base * 1_000);
    }
  }

  const hasDot = s.includes('.');
  const hasComma = s.includes(',');

  // Jika memiliki titik dan koma sekaligus (misal "7.074.416,50" atau "7,074,416.50")
  if (hasDot && hasComma) {
    const lastDot = s.lastIndexOf('.');
    const lastComma = s.lastIndexOf(',');
    const normalized = lastComma > lastDot
      ? s.replace(/\./g, '').replace(',', '.') // Format Indonesia: titik ribuan, koma desimal
      : s.replace(/,/g, '');                   // Format US: koma ribuan, titik desimal
    const num = parseFloat(normalized);
    if (!isNaN(num) && isFinite(num)) {
      if (num <= 0) return 0;
      return num < 1000 ? Math.round(num * 1000) : Math.round(num);
    }
  }

  // Jika hanya memiliki titik (misal "7.074.416", "840.844", "42.7", atau "8726132.50")
  if (hasDot && !hasComma) {
    const parts = s.split('.');
    if (parts.length === 2 && (parts[1].length === 1 || parts[1].length === 2)) {
      const num = parseFloat(s);
      if (!isNaN(num) && isFinite(num)) {
        if (num <= 0) return 0;
        return num < 1000 ? Math.round(num * 1000) : Math.round(num);
      }
    }
    const digits = s.replace(/\./g, '');
    return /^\d+$/.test(digits) ? parseInt(digits, 10) : 0;
  }

  // Jika hanya memiliki koma (misal "2,052,772", "42,7", atau "8726132,50")
  if (hasComma && !hasDot) {
    const parts = s.split(',');
    if (parts.length === 2 && (parts[1].length === 1 || parts[1].length === 2)) {
      const num = parseFloat(s.replace(',', '.'));
      if (!isNaN(num) && isFinite(num)) {
        if (num <= 0) return 0;
        return num < 1000 ? Math.round(num * 1000) : Math.round(num);
      }
    }
    const digits = s.replace(/,/g, '');
    return /^\d+$/.test(digits) ? parseInt(digits, 10) : 0;
  }

  const digitsOnly = s.replace(/[^\d]/g, '');
  return digitsOnly ? parseInt(digitsOnly, 10) : 0;
}

// Membersihkan nilai DAYA (mengubah kVA, teks '33.000 VA', atau '16,5 kVA' menjadi satuan VA)
export function cleanDaya(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') {
    if (!isFinite(val) || val <= 0) return 0;
    return val < 1000 ? Math.round(val * 1000) : Math.round(val);
  }

  const str = String(val).trim().toUpperCase();
  const isKva = str.includes('KVA');
  let numStr = str.replace(/KVA|VA/g, '').trim();

  // Jika tertulis ribuan bertitik seperti "33.000" atau "10.600" (3 digit setelah titik)
  if (!isKva && /^\d{1,3}(\.\d{3})+$/.test(numStr)) {
    return parseInt(numStr.replace(/\./g, ''), 10);
  }
  if (!isKva && /^\d{1,3}(,\d{3})+$/.test(numStr)) {
    return parseInt(numStr.replace(/,/g, ''), 10);
  }

  const num = parseFloat(numStr.replace(/,/g, '.'));
  if (isNaN(num) || !isFinite(num) || num <= 0) return 0;
  if (isKva || num < 1000) {
    return Math.round(num * 1000);
  }
  return Math.round(num);
}

// Membersihkan IDPEL dari tanda petik, spasi, akhiran .0, atau notasi ilmiah Excel (5.441E+11)
export function cleanIdpel(val) {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number') {
    if (!isFinite(val) || val <= 0) return '';
    return String(Math.trunc(val));
  }
  const str = String(val).replace(/^['"\s]+|['"\s]+$/g, '').replace(/\s+/g, '');
  if (!str) return '';

  // Jika berbentuk notasi ilmiah seperti "5.441E+11" atau "5,441E+11"
  if (/e\+/i.test(str)) {
    const num = Number(str.replace(',', '.'));
    if (!isNaN(num) && isFinite(num)) return String(Math.trunc(num));
  }

  // Hapus akhiran .0 jika tersimpan sebagai teks desimal
  const withoutDec = str.replace(/\.0+$/, '');
  const digitsOnly = withoutDec.replace(/[^\d]/g, '');
  return digitsOnly || withoutDec;
}

// Menyeragamkan kode golongan tarif (misal "R-3", "R3 / 33000" -> "R3")
export function cleanTarif(val) {
  if (!val) return '-';
  const clean = String(val).trim().toUpperCase().split('/')[0].replace(/[\s\-]+/g, '');
  return clean || '-';
}

// Menyeragamkan variasi penulisan Eksekusi TE
export function normalizeEksekusiTE(val) {
  if (!val) return 'Belum Eksekusi';
  const clean = String(val).trim().toUpperCase().replace(/[\s\-_]+/g, '');
  if (!clean || ['-', 'BELUM', 'NONE', 'NULL', 'KOSONG'].includes(clean)) {
    return 'Belum Eksekusi';
  }
  if (clean.includes('SHUNT') || clean === 'ST') {
    return 'Shuntrip';
  }
  if (clean.includes('MODEM') || clean.includes('OFFLINE') || clean.includes('MATI')) {
    return 'Modem Off';
  }
  return String(val).trim();
}

// Menyeragamkan variasi penulisan Request Niaga
export function normalizeRequestNiaga(val) {
  if (!val) return 'Belum Request';
  const clean = String(val).trim();
  if (!clean || clean === '-') return 'Belum Request';
  if (/^req/i.test(clean)) return 'Request';
  return clean;
}

// Mengelompokkan kapasitas Daya ke dalam kategori analisis
export function getKategoriDaya(dayaVA) {
  if (dayaVA <= 6600) return '6.600 VA ke Bawah';
  if (dayaVA <= 16500) return '7.700 - 16.500 VA';
  if (dayaVA <= 41500) return '23.000 - 41.500 VA';
  return '53.000 VA ke Atas';
}

// Menyusun tanggal valid YYYY-MM-DD dan menyesuaikan batas hari kalender (misal 31/11/26 -> 2026-11-30)
function buildSafeISODate(day, month, year) {
  let y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return '';
  if (y < 100) y += 2000;

  const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const maxDays = [0, 31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const safeDay = Math.min(d, maxDays[m]);

  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
}

// Mengubah berbagai format tanggal & teks status lunas
export function cleanDate(val) {
  if (val === null || val === undefined || val === '') return '';

  if (val instanceof Date && !isNaN(val)) {
    const shifted = new Date(val.getTime() + 12 * 3600 * 1000);
    return shifted.toISOString().split('T')[0];
  }

  if (typeof val === 'number') {
    const numStr = String(Math.trunc(val));
    if (val > 10000 && val < 40000 && numStr.endsWith('26')) {
      if (numStr.length === 5) {
        return buildSafeISODate(numStr.slice(0, 2), numStr.slice(2, 3), numStr.slice(3, 5));
      }
      if (numStr.length === 6) {
        return buildSafeISODate(numStr.slice(0, 2), numStr.slice(2, 4), numStr.slice(4, 6));
      }
    }
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const date = new Date(excelEpoch.getTime() + val * 86400000);
    if (!isNaN(date)) return date.toISOString().split('T')[0];
  }

  const str = String(val).trim();
  const upper = str.toUpperCase();

  if (['-', 'BELUM', 'BELUM LUNAS', 'TUNGGAK', 'MENUNGGAK', 'N/A', 'NULL', 'KOSONG'].includes(upper)) {
    return '';
  }

  if (['LUNAS', 'SUDAH LUNAS', 'OK', 'PAID', 'V', '✓', '✔', 'YA', 'YES'].includes(upper)) {
    return 'LUNAS_TANPA_TGL';
  }

  const matchISO = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (matchISO) {
    return buildSafeISODate(matchISO[3], matchISO[2], matchISO[1]);
  }

  const matchDMY = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (matchDMY) {
    return buildSafeISODate(matchDMY[1], matchDMY[2], matchDMY[3]);
  }

  const matchTextMonth = str.match(/^(\d{1,2})[\s\/\-\.]+([a-zA-Z]+)[\s\/\-\.,]+(\d{2,4})$/);
  if (matchTextMonth) {
    const mNum = MONTH_NAME_MAP[matchTextMonth[2].toLowerCase()];
    if (mNum) {
      return buildSafeISODate(matchTextMonth[1], mNum, matchTextMonth[3]);
    }
  }

  const matchMissingSlash = str.match(/^(\d{1,2})[\/\-\.](\d)(\d{2})$/);
  if (matchMissingSlash) {
    return buildSafeISODate(matchMissingSlash[1], matchMissingSlash[2], matchMissingSlash[3]);
  }

  const matchCompact5 = str.match(/^(\d{2})(\d)(\d{2})$/);
  if (matchCompact5) return buildSafeISODate(matchCompact5[1], matchCompact5[2], matchCompact5[3]);

  const matchCompact6 = str.match(/^(\d{2})(\d{2})(\d{2})$/);
  if (matchCompact6) return buildSafeISODate(matchCompact6[1], matchCompact6[2], matchCompact6[3]);

  const matchCompact8 = str.match(/^(\d{2})(\d{2})(\d{4})$/);
  if (matchCompact8) return buildSafeISODate(matchCompact8[1], matchCompact8[2], matchCompact8[3]);

  const parsed = new Date(str);
  if (!isNaN(parsed)) {
    const shifted = new Date(parsed.getTime() + 12 * 3600 * 1000);
    return shifted.toISOString().split('T')[0];
  }
  return '';
}

export function formatRupiah(num) {
  const n = Number(num) || 0;
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(n);
}

export function formatRupiahSingkat(num) {
  const n = Number(num) || 0;
  if (n >= 1_000_000_000) {
    return `Rp ${(n / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (n >= 1_000_000) {
    return `Rp ${(n / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  return formatRupiah(n);
}

export function formatNumber(num) {
  return new Intl.NumberFormat('id-ID').format(Number(num) || 0);
}

export function formatTanggalIndo(dateStr) {
  if (!dateStr) return 'Belum Lunas';
  if (dateStr === 'LUNAS_TANPA_TGL') return 'Lunas (Tanpa Tgl)';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const mIdx = parseInt(parts[1], 10) - 1;
  return `${parseInt(parts[2], 10)} ${months[mIdx] || parts[1]} ${parts[0]}`;
}