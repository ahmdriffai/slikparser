/**
 * SLIK OJK Analyzer - Business Logic & Financial Calculations
 * Didesain khusus untuk kebutuhan Analis Kredit, AO, dan Komite Kredit BPR.
 */

class SlikAnalyzer {
  /**
   * Menganalisis data debitur dan seluruh fasilitas
   */
  static analyze(data) {
    if (!data || !Array.isArray(data.fasilitas)) {
      return null;
    }

    const fasilitas = data.fasilitas;

    // Normalisasi & Validasi Kepatuhan Standar OJK (POJK No. 40/POJK.03/2019)
    // Kolektibilitas wajib selaras dengan Jumlah Hari Tunggakan (DPD)
    fasilitas.forEach(f => {
      const dpd = Number(f.dpd) || 0;
      const kolFromDpd = this.dpdToKol(dpd);
      let kol = Number(f.kualitasCurrent) || 1;

      // Standar POJK: Kualitas tidak boleh lebih rendah dari batas DPD
      if (kolFromDpd > kol) {
        kol = kolFromDpd;
      }
      if (f.kondisi && (f.kondisi.toLowerCase().includes("macet") || f.kondisi.toLowerCase().includes("hapus") || f.kondisi.toLowerCase().includes("wo"))) {
        kol = 5;
      }

      f.kualitasCurrent = kol;
      f.kualitasDesc = this.getKolDescription(kol).label;

      // Pastikan history 12 bulan tidak palsu / selaras dengan DPD
      f.historyKol = this.reconcileHistoryKol(f.historyKol, kol, dpd);
    });

    const fasilitasAktif = fasilitas.filter(f => Number(f.bakiDebet) > 0 && !(f.statusKredit || "").toLowerCase().includes("lunas"));
    const fasilitasLunas = fasilitas.filter(f => Number(f.bakiDebet) === 0 || (f.statusKredit || "").toLowerCase().includes("lunas"));

    // 1. Perhitungan Agregat Finansial & Indikator Risiko Master
    let totalPlafon = 0;
    let totalBakiDebet = 0;
    let totalAngsuran = 0;
    let totalTunggakanPokok = 0;
    let totalTunggakanBunga = 0;
    let maxDpd = 0;
    let worstKolCurrent = 1;
    // Inisialisasi Kolektibilitas Terburuk Historis dari Ringkasan Metadata SLIK OJK Resmi
    let worstKolHistorical = Math.max(Number(data.metadata?.summaryWorstKol) || 1, 1);

    fasilitasAktif.forEach(f => {
      totalPlafon += (Number(f.plafonEfektif) || Number(f.plafonAwal) || 0);
      totalBakiDebet += (Number(f.bakiDebet) || 0);
      totalAngsuran += (Number(f.angsuranBulanan) || 0);
      totalTunggakanPokok += (Number(f.tunggakanPokok) || 0);
      totalTunggakanBunga += (Number(f.tunggakanBunga) || 0);
      if (Number(f.dpd) > maxDpd) maxDpd = Number(f.dpd);
      if (Number(f.kualitasCurrent) > worstKolCurrent) worstKolCurrent = Number(f.kualitasCurrent);
      if (Number(f.kualitasCurrent) > worstKolHistorical) worstKolHistorical = Number(f.kualitasCurrent);

      if (Array.isArray(f.historyKol)) {
        f.historyKol.forEach(k => {
          if (Number(k) > worstKolHistorical) worstKolHistorical = Number(k);
        });
      }
    });

    // Periksa juga fasilitas lunas apakah pernah macet di masa lalu
    fasilitasLunas.forEach(f => {
      if (Number(f.kualitasCurrent) > worstKolHistorical) worstKolHistorical = Number(f.kualitasCurrent);
      if (Array.isArray(f.historyKol)) {
        f.historyKol.forEach(k => {
          if (Number(k) > worstKolHistorical) worstKolHistorical = Number(k);
        });
      }
    });

    // 2. Pengelompokan Berdasarkan Tipe Lembaga Jasa Keuangan (LJK)
    const kelompokLjk = {
      bankUmum: { label: "Bank Umum / BUMN", count: 0, bakiDebet: 0, angsuran: 0, items: [] },
      bpr: { label: "BPR / BPRS", count: 0, bakiDebet: 0, angsuran: 0, items: [] },
      multifinance: { label: "Multifinance / Leasing", count: 0, bakiDebet: 0, angsuran: 0, items: [] },
      fintech: { label: "Fintech / Pinjol / Paylater", count: 0, bakiDebet: 0, angsuran: 0, items: [] },
      lainnya: { label: "Lembaga Lainnya", count: 0, bakiDebet: 0, angsuran: 0, items: [] }
    };

    fasilitasAktif.forEach(f => {
      const type = this.classifyLjk(f.ljk, f.jenisLjk || f.jenisFasilitas, f.keterangan);
      if (kelompokLjk[type]) {
        kelompokLjk[type].count++;
        kelompokLjk[type].bakiDebet += Number(f.bakiDebet) || 0;
        kelompokLjk[type].angsuran += Number(f.angsuranBulanan) || 0;
        kelompokLjk[type].items.push(f);
      }
    });

    // 3. Status Rekomendasi Awal Komite Kredit
    const rekomendasi = this.evaluateEligibility(worstKolCurrent, worstKolHistorical, maxDpd, kelompokLjk.fintech.count);

    return {
      debitur: data.debitur || {},
      metadata: data.metadata || {},
      ringkasan: {
        totalFasilitasSemua: fasilitas.length,
        totalFasilitasAktif: fasilitasAktif.length,
        totalFasilitasLunas: fasilitasLunas.length,
        totalLjkUnik: new Set(fasilitas.map(f => f.ljk)).size,
        totalPlafon,
        totalBakiDebet,
        totalAngsuran,
        totalTunggakanPokok,
        totalTunggakanBunga,
        totalTunggakan: totalTunggakanPokok + totalTunggakanBunga,
        maxDpd,
        worstKolCurrent,
        worstKolDesc: this.getKolDescription(worstKolCurrent),
        worstKolHistorical,
        worstKolHistDesc: this.getKolDescription(worstKolHistorical),
        kelompokLjk,
        rekomendasi
      },
      fasilitasAktif,
      fasilitasLunas
    };
  }

  /**
   * Klasifikasi jenis lembaga keuangan
   */
  static classifyLjk(namaLjk = "", jenisLjkHint = "", keterangan = "") {
    const text = (namaLjk + " " + jenisLjkHint + " " + keterangan).toUpperCase();
    if (text.includes("PAYLATER") || text.includes("BNPL") || text.includes("BUY NOW PAY LATER") ||
        text.includes("FINTECH") || text.includes("COMMERCE") || text.includes("AKULAKU") || 
        text.includes("KREDIVO") || text.includes("EASYCASH") || text.includes("ADAKAMI") || 
        text.includes("INDODANA") || text.includes("SHOPEE") || text.includes("SHPEE") || 
        text.includes("GOJEK") || text.includes("GOTO") || text.includes("P2P") ||
        text.includes("LPBBTI") || text.includes("PINJOL") || text.includes("PENDANAAN")) {
      return "fintech";
    }
    if (text.includes("BPR") || text.includes("BPRS") || text.includes("PERKREDITAN RAKYAT") || text.includes("PEREKONOMIAN RAKYAT")) {
      return "bpr";
    }
    if (text.includes("FINANCE") || text.includes("LEASING") || text.includes("ADIRA") || 
        text.includes("FIF") || text.includes("OTO") || text.includes("ACC") || 
        text.includes("BAF") || text.includes("MULTIFINANCE") || text.includes("CLIPAN")) {
      return "multifinance";
    }
    if (text.includes("BANK") || text.includes("BRI") || text.includes("MANDIRI") || 
        text.includes("BCA") || text.includes("BNI") || text.includes("DANAMON") || 
        text.includes("CIMB") || text.includes("PERMATA") || text.includes("BTN") || 
        text.includes("PANIN") || text.includes("MEGA") || text.includes("BSI") || 
        text.includes("SEABANK")) {
      return "bankUmum";
    }
    return "lainnya";
  }

  /**
   * Konversi Jumlah Hari Tunggakan (DPD) ke Standar Kolektibilitas OJK
   * Berdasarkan POJK No. 40/POJK.03/2019 & Regulasi SLIK OJK:
   * 0 hari: Kol 1 (Lancar)
   * 1 - 90 hari: Kol 2 (Dalam Perhatian Khusus / DPK)
   * 91 - 120 hari: Kol 3 (Kurang Lancar)
   * 121 - 180 hari: Kol 4 (Diragukan)
   * > 180 hari: Kol 5 (Macet)
   */
  static dpdToKol(dpd) {
    const d = Number(dpd) || 0;
    if (d <= 0) return 1;
    if (d <= 90) return 2;
    if (d <= 120) return 3;
    if (d <= 180) return 4;
    return 5;
  }

  /**
   * Rekonsiliasi riwayat bulanan (12 bulan terakhir) dengan durasi hari tunggakan (DPD)
   * Memastikan debitur yang menunggak >180 hari tidak menampilkan riwayat palsu Kol 1.
   */
  static reconcileHistoryKol(existingHistory, currentKol, dpd) {
    const history = [];
    const numDpd = Number(dpd) || 0;
    const cur = Number(currentKol) || 1;
    for (let i = 0; i < 12; i++) {
      const estDpd = Math.max(0, numDpd - (i * 30));
      const kolEst = this.dpdToKol(estDpd);
      const hasExisting = Array.isArray(existingHistory) && existingHistory.length > i;
      const histVal = hasExisting ? (Number(existingHistory[i]) || 1) : (i === 0 ? cur : 1);
      const baseVal = (i === 0) ? Math.max(cur, histVal) : histVal;
      history.push(Math.max(baseVal, kolEst));
    }
    return history;
  }

  /**
   * Deskripsi & Status Warna Kolektibilitas
   */
  static getKolDescription(kol) {
    const k = Number(kol);
    switch (k) {
      case 1:
        return { code: 1, label: "Kol 1 - Lancar", badgeClass: "badge-kol-1", color: "#10b981", status: "AMAN" };
      case 2:
        return { code: 2, label: "Kol 2 - Dalam Perhatian Khusus (DPK)", badgeClass: "badge-kol-2", color: "#f59e0b", status: "PERHATIAN" };
      case 3:
        return { code: 3, label: "Kol 3 - Kurang Lancar", badgeClass: "badge-kol-3", color: "#ef4444", status: "BERISIKO" };
      case 4:
        return { code: 4, label: "Kol 4 - Diragukan", badgeClass: "badge-kol-4", color: "#dc2626", status: "BERISIKO TINGGI" };
      case 5:
        return { code: 5, label: "Kol 5 - Macet", badgeClass: "badge-kol-5", color: "#991b1b", status: "MACET (NPL)" };
      default:
        return { code: 0, label: "Belum Ada Data", badgeClass: "badge-secondary", color: "#6b7280", status: "-" };
    }
  }

  /**
   * Evaluasi Awal untuk Komite Kredit BPR
   */
  static evaluateEligibility(currentKol, histKol, maxDpd, fintechCount) {
    if (currentKol >= 3 || histKol >= 4 || maxDpd > 90) {
      const isCurrentBad = currentKol >= 3 || maxDpd > 90;
      const kolLabel = isCurrentBad 
        ? (currentKol >= 5 || maxDpd > 180 ? "Kolektibilitas 5 (Macet)" : `Kolektibilitas ${currentKol}`)
        : (histKol >= 5 ? "Kolektibilitas 5 (Macet)" : `Kolektibilitas ${histKol}`);
      const timeframeNote = isCurrentBad 
        ? `berjalan dengan DPD ${maxDpd} hari` 
        : `dalam catatan riwayat SLIK OJK resmi`;
      return {
        status: "DITOLAK / HIGH RISK",
        badge: "bg-red-500 text-white",
        icon: "alert-octagon",
        alasan: `Debitur memiliki catatan riwayat ${kolLabel} ${timeframeNote}. Standar BPR mensyaratkan klarifikasi pelunasan penuh dan persetujuan khusus komite kredit.`
      };
    }
    if (currentKol === 2 || histKol === 3 || fintechCount >= 3 || maxDpd > 0) {
      const issues = [];
      if (currentKol === 2) issues.push("sedang Kolektibilitas 2 (DPK)");
      if (histKol === 3) issues.push("pernah Kolektibilitas 3 (Kurang Lancar)");
      if (fintechCount >= 3) issues.push(`memiliki ${fintechCount} fasilitas pinjol/paylater aktif`);
      if (maxDpd > 0) issues.push(`tunggakan tertinggi ${maxDpd} hari`);
      return {
        status: "PERTIMBANGAN KHUSUS (CONDITIONAL)",
        badge: "bg-amber-500 text-white",
        icon: "alert-triangle",
        alasan: `Debitur ${issues.join(", ")}. Direkomendasikan wawancara mendalam penyebab keterlambatan dan syarat take-over/pelunasan pinjaman konsumtif.`
      };
    }
    return {
      status: "LAYAK DIPROSES (PASS)",
      badge: "bg-emerald-600 text-white",
      icon: "check-circle",
      alasan: "Riwayat pembayaran bersih (Kolektibilitas 1 Lancar). Tidak ditemukan catatan tunggakan di lembaga keuangan lain."
    };
  }

  /**
   * Kalkulator DSR (Debt Service Ratio)
   */
  static calculateDsr(penghasilan, totalAngsuranBerjalan, usulanAngsuranBpr = 0) {
    const inc = Number(penghasilan) || 0;
    const angsuranLama = Number(totalAngsuranBerjalan) || 0;
    const angsuranBaru = Number(usulanAngsuranBpr) || 0;

    if (inc <= 0) {
      return { dsrExisting: 0, dsrTotal: 0, status: "Penghasilan belum diisi", badge: "bg-gray-400" };
    }

    const dsrExisting = (angsuranLama / inc) * 100;
    const dsrTotal = ((angsuranLama + angsuranBaru) / inc) * 100;
    const sisaPenghasilan = inc - (angsuranLama + angsuranBaru);

    let status = "AMAN (IDEAL)";
    let badge = "bg-emerald-600 text-white";
    let message = "DSR berada di bawah batas aman (<= 40%). Kapasitas bayar debitur sangat baik.";

    if (dsrTotal > 60) {
      status = "OVERCOMMITTED (KRITIS)";
      badge = "bg-red-600 text-white";
      message = "Total angsuran melebihi 60% penghasilan. Risiko tinggi gagal bayar!";
    } else if (dsrTotal > 40) {
      status = "MODERAT / WASPADA";
      badge = "bg-amber-500 text-white";
      message = "Total angsuran antara 40% - 60%. Perlu analisa ketat cashflow usaha/rumah tangga.";
    }

    return {
      penghasilan: inc,
      angsuranLama,
      angsuranBaru,
      sisaPenghasilan,
      dsrExisting: Number(dsrExisting.toFixed(1)),
      dsrTotal: Number(dsrTotal.toFixed(1)),
      status,
      badge,
      message
    };
  }

  /**
   * Format Nilai Mata Uang Rupiah
   */
  static formatRupiah(amount) {
    const val = Number(amount) || 0;
    return new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0
    }).format(val);
  }

  /**
   * Sensor Privasi Debitur (Privacy Mode)
   */
  static maskText(text, type = "general") {
    if (!text) return "";
    const str = String(text).trim();
    if (type === "nik") {
      if (str.length <= 6) return "******";
      return str.substring(0, 6) + "******" + str.substring(str.length - 4);
    }
    if (type === "name") {
      const parts = str.split(" ");
      return parts.map(p => {
        if (p.length <= 2) return p;
        return p.charAt(0) + "*".repeat(p.length - 2) + p.charAt(p.length - 1);
      }).join(" ");
    }
    return str;
  }
}

window.SlikAnalyzer = SlikAnalyzer;
