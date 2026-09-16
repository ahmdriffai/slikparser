/**
 * SLIK OJK Analyzer - Exporter Engine
 * Menghasilkan file Excel (.xlsx) resmi standar perbankan dan lembar cetak Nota Analisa Komite Kredit BPR.
 */

class SlikExporter {
  /**
   * Export ke Excel berformat Nota Analisa Komite Kredit BPR
   * Menggunakan ExcelJS untuk hasil yang rapi, berkelas, dan elegan.
   */
  static exportToExcel(analyzedData, dsrData = null) {
    if (!analyzedData) {
      alert("Belum ada data SLIK yang dianalisis.");
      return;
    }

    if (typeof ExcelJS !== "undefined") {
      return this.exportWithExcelJs(analyzedData, dsrData);
    } else if (typeof XLSX !== "undefined") {
      return this.exportWithSheetJs(analyzedData, dsrData);
    } else {
      alert("Library spreadsheet (ExcelJS / SheetJS) belum termuat.");
    }
  }

  /**
   * Generator Excel menggunakan ExcelJS (High Quality Corporate Workbook)
   */
  static async exportWithExcelJs(analyzedData, dsrData) {
    const { debitur = {}, metadata = {}, ringkasan = {}, fasilitasAktif = [], fasilitasLunas = [] } = analyzedData;

    // Normalisasi data DSR jika tidak dikirimkan dari UI
    if (!dsrData) {
      dsrData = {
        penghasilan: 0,
        plafonBpr: 0,
        bungaBpr: 12,
        tenorBpr: 36,
        angsuranBpr: 0,
        angsuranBerjalan: ringkasan.totalAngsuran || 0,
        totalDanaTakeover: 0,
        takeOverSelectedIds: new Set(),
        dsrResult: {
          dsrExisting: 0,
          dsrTotal: 0,
          sisaPenghasilan: 0,
          status: "DSR BELUM DIHITUNG",
          badge: "",
          message: "Data simulasi DSR belum diisi di dashboard."
        }
      };
    }

    const bprProfile = (typeof BprConfigManager !== "undefined")
      ? BprConfigManager.getProfile()
      : (window.BPR_DEFAULT_CONFIG || { nama: "PT BPR MITRA SEJAHTERA BERSAMA" });
    const bprNamaUpper = (bprProfile.nama || "PT BPR MITRA SEJAHTERA BERSAMA").toUpperCase();

    const wb = new ExcelJS.Workbook();
    wb.creator = `SLIK OJK Analyzer - ${bprNamaUpper}`;
    wb.lastModifiedBy = "Komite Kredit BPR";
    wb.created = new Date();
    wb.modified = new Date();

    // ==========================================
    // DESIGN SYSTEM & PALET KORPORAT PERBANKAN
    // ==========================================
    const FONT_TITLE = { name: "Calibri", size: 13, bold: true, color: { argb: "FF1E3A8A" } };
    const FONT_SUBTITLE = { name: "Calibri", size: 10, bold: true, color: { argb: "FF334155" } };
    const FONT_META = { name: "Calibri", size: 9, italic: true, color: { argb: "FF64748B" } };
    const FONT_SECTION = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    const FONT_TH = { name: "Calibri", size: 9, bold: true, color: { argb: "FFFFFFFF" } };
    const FONT_BODY = { name: "Calibri", size: 9, color: { argb: "FF0F172A" } };
    const FONT_BODY_BOLD = { name: "Calibri", size: 9, bold: true, color: { argb: "FF0F172A" } };
    const FONT_LABEL = { name: "Calibri", size: 9, bold: true, color: { argb: "FF334155" } };

    const FILL_NAVY = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    const FILL_SLATE = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
    const FILL_MUTED_SLATE = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };
    const FILL_LABEL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
    const FILL_ZEBRA = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
    const FILL_TOTAL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    const FILL_GREEN_BADGE = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
    const FILL_YELLOW_BADGE = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF9C3" } };
    const FILL_RED_BADGE = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEE2E2" } };

    const BORDER_THIN = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } }
    };
    const BORDER_TOTAL = {
      top: { style: "thin", color: { argb: "FF0F172A" } },
      bottom: { style: "double", color: { argb: "FF0F172A" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } }
    };

    const FMT_CURRENCY = '"Rp "#,##0;("Rp "#,##0);"-"';
    const FMT_PERCENT = '0.00%';
    const FMT_DSR = '0.0%';

    function setRangeBorder(ws, range, borderStyle = BORDER_THIN) {
      const [start, end] = range.split(":");
      const startCol = start.replace(/[0-9]/g, "");
      const startRow = parseInt(start.replace(/[^0-9]/g, ""), 10);
      const endCol = end ? end.replace(/[0-9]/g, "") : startCol;
      const endRow = end ? parseInt(end.replace(/[^0-9]/g, ""), 10) : startRow;

      const colStartIdx = startCol.charCodeAt(0);
      const colEndIdx = endCol.charCodeAt(0);

      for (let r = startRow; r <= endRow; r++) {
        for (let c = colStartIdx; c <= colEndIdx; c++) {
          const colLetter = String.fromCharCode(c);
          ws.getCell(`${colLetter}${r}`).border = borderStyle;
        }
      }
    }

    function addSectionHeader(ws, rowNum, title, mergeRange) {
      ws.mergeCells(mergeRange);
      const startCell = mergeRange.split(":")[0];
      const cell = ws.getCell(startCell);
      cell.value = title;
      cell.font = FONT_SECTION;
      cell.fill = FILL_SLATE;
      cell.alignment = { vertical: "middle", indent: 1 };
      ws.getRow(rowNum).height = 24;
      setRangeBorder(ws, mergeRange);
    }

    // =========================================================================
    // SHEET 1: NOTA KOMITE KREDIT (EXECUTIVE CREDIT MEMO)
    // =========================================================================
    const ws1 = wb.addWorksheet("Nota Analisa Komite", {
      views: [{ showGridLines: true }],
      pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1 }
    });

    ws1.columns = [
      { width: 3 },   // A: Margin
      { width: 22 },  // B: Label 1
      { width: 20 },  // C: Val 1a
      { width: 16 },  // D: Val 1b
      { width: 3 },   // E: Spacer
      { width: 20 },  // F: Label 2
      { width: 22 },  // G: Val 2a
      { width: 18 }   // H: Val 2b
    ];

    // Header Lembaga
    ws1.mergeCells("B2:H2");
    const t1 = ws1.getCell("B2");
    t1.value = bprNamaUpper;
    t1.font = FONT_TITLE;

    ws1.mergeCells("B3:H3");
    const t2 = ws1.getCell("B3");
    t2.value = "NOTA ANALISIS SLIK OJK (iDeb) & KELAYAKAN KREDIT";
    t2.font = FONT_SUBTITLE;

    ws1.mergeCells("B4:H4");
    const t3 = ws1.getCell("B4");
    const tglCetak = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
    const bprMetaLine = [bprProfile.alamat, bprProfile.kota ? `Kota ${bprProfile.kota}` : "", bprProfile.telepon ? `Telp: ${bprProfile.telepon}` : ""].filter(Boolean).join(" • ");
    t3.value = `Tanggal Analisis: ${tglCetak}  |  ${bprMetaLine ? bprMetaLine + "  |  " : ""}No. Ref: ${metadata.nomorReferensi || "-"}  |  Klasifikasi: RAHASIA (INTERNAL BANK)`;
    t3.font = FONT_META;
    ws1.getRow(2).height = 22;
    ws1.getRow(3).height = 18;
    ws1.getRow(4).height = 16;

    // I. DATA POKOK CALON DEBITUR
    addSectionHeader(ws1, 6, "I. DATA POKOK CALON DEBITUR", "B6:H6");

    const debiturRows = [
      ["Nama Debitur", debitur.nama || "-", "Pekerjaan / Usaha", debitur.pekerjaan || "-"],
      ["NIK / No. KTP", debitur.nik || "-", "Status Perkawinan", debitur.statusKawin || "-"],
      ["Tempat, Tgl Lahir", `${debitur.tempatLahir || "-"}, ${debitur.tanggalLahir || "-"}`, "Nama Ibu Kandung", debitur.namaIbuKandung || "-"]
    ];

    if (debitur.npwp) {
      debiturRows.push(["NPWP", debitur.npwp || "-", "Tujuan Permintaan", metadata.tujuan || "-"]);
    }
    debiturRows.push(["Alamat Domisili", `${debitur.alamat || "-"}, ${debitur.kelurahan || "-"}, ${debitur.kecamatan || "-"}, ${debitur.kota || "-"}`, "Peminta / Operator", `${metadata.peminta || "-"} (${metadata.operator || "-"})`]);

    let rIdx = 7;
    debiturRows.forEach(([l1, v1, l2, v2]) => {
      ws1.mergeCells(`C${rIdx}:D${rIdx}`);
      ws1.mergeCells(`G${rIdx}:H${rIdx}`);

      const cellL1 = ws1.getCell(`B${rIdx}`);
      cellL1.value = l1; cellL1.font = FONT_LABEL; cellL1.fill = FILL_LABEL; cellL1.alignment = { vertical: "middle" };

      const cellV1 = ws1.getCell(`C${rIdx}`);
      cellV1.value = v1; cellV1.font = FONT_BODY_BOLD; cellV1.alignment = { vertical: "middle" };

      const cellL2 = ws1.getCell(`F${rIdx}`);
      cellL2.value = l2; cellL2.font = FONT_LABEL; cellL2.fill = FILL_LABEL; cellL2.alignment = { vertical: "middle" };

      const cellV2 = ws1.getCell(`G${rIdx}`);
      cellV2.value = v2; cellV2.font = FONT_BODY; cellV2.alignment = { vertical: "middle" };

      setRangeBorder(ws1, `B${rIdx}:D${rIdx}`);
      setRangeBorder(ws1, `F${rIdx}:H${rIdx}`);
      ws1.getRow(rIdx).height = 20;
      rIdx++;
    });

    // II. RINGKASAN EKSEKUTIF FASILITAS BERJALAN & RISIKO
    rIdx++;
    addSectionHeader(ws1, rIdx, "II. RINGKASAN EKSEKUTIF FASILITAS BERJALAN & RISIKO KREDIT", `B${rIdx}:H${rIdx}`);
    rIdx++;

    const summaryRows = [
      ["Total Fasilitas Berjalan", `${ringkasan.totalFasilitasAktif || 0} Fasilitas (${ringkasan.totalFasilitasSemua || 0} Total Pernah Ada)`, "Total Baki Debet", ringkasan.totalBakiDebet || 0],
      ["Total Plafon Pinjaman", ringkasan.totalPlafon || 0, "Estimasi Beban Angsuran/Bln", ringkasan.totalAngsuran || 0],
      ["Kolektibilitas Terburuk", ringkasan.worstKolDesc ? ringkasan.worstKolDesc.label : "Kol 1", "Maksimum DPD (Hari Nunggak)", `${ringkasan.maxDpd || 0} Hari`],
      ["Total Kewajiban Tunggakan", (ringkasan.totalTunggakan || 0), "Rekomendasi Awal Sistem", ringkasan.rekomendasi ? ringkasan.rekomendasi.status : "LAYAK"]
    ];

    summaryRows.forEach(([l1, v1, l2, v2]) => {
      ws1.mergeCells(`C${rIdx}:D${rIdx}`);
      ws1.mergeCells(`G${rIdx}:H${rIdx}`);

      const cellL1 = ws1.getCell(`B${rIdx}`);
      cellL1.value = l1; cellL1.font = FONT_LABEL; cellL1.fill = FILL_LABEL; cellL1.alignment = { vertical: "middle" };

      const cellV1 = ws1.getCell(`C${rIdx}`);
      cellV1.value = v1; cellV1.font = FONT_BODY_BOLD; cellV1.alignment = { vertical: "middle" };
      if (typeof v1 === "number") {
        cellV1.numFmt = FMT_CURRENCY;
        cellV1.alignment = { horizontal: "right", vertical: "middle" };
      }

      const cellL2 = ws1.getCell(`F${rIdx}`);
      cellL2.value = l2; cellL2.font = FONT_LABEL; cellL2.fill = FILL_LABEL; cellL2.alignment = { vertical: "middle" };

      const cellV2 = ws1.getCell(`G${rIdx}`);
      cellV2.value = v2; cellV2.font = FONT_BODY_BOLD; cellV2.alignment = { vertical: "middle" };
      if (typeof v2 === "number") {
        cellV2.numFmt = FMT_CURRENCY;
        cellV2.alignment = { horizontal: "right", vertical: "middle" };
      } else {
        if (String(v2).includes("LAYAK")) cellV2.fill = FILL_GREEN_BADGE;
        else if (String(v2).includes("PERTIMBANGKAN") || String(v2).includes("BERSYARAT")) cellV2.fill = FILL_YELLOW_BADGE;
        else if (String(v2).includes("TOLAK") || String(v2).includes("BERISIKO")) cellV2.fill = FILL_RED_BADGE;
      }

      setRangeBorder(ws1, `B${rIdx}:D${rIdx}`);
      setRangeBorder(ws1, `F${rIdx}:H${rIdx}`);
      ws1.getRow(rIdx).height = 20;
      rIdx++;
    });

    // III. SEBARAN LEMBAGA JASA KEUANGAN (LJK)
    rIdx++;
    addSectionHeader(ws1, rIdx, "III. SEBARAN LEMBAGA JASA KEUANGAN (LJK)", `B${rIdx}:H${rIdx}`);
    rIdx++;

    ws1.mergeCells(`B${rIdx}:C${rIdx}`);
    ws1.mergeCells(`D${rIdx}:E${rIdx}`);
    ws1.mergeCells(`F${rIdx}:G${rIdx}`);
    const thLjk = ws1.getCell(`B${rIdx}`);
    thLjk.value = "Kategori Lembaga Keuangan"; thLjk.font = FONT_TH; thLjk.fill = FILL_MUTED_SLATE; thLjk.alignment = { vertical: "middle" };

    const thCount = ws1.getCell(`D${rIdx}`);
    thCount.value = "Jumlah Fasilitas"; thCount.font = FONT_TH; thCount.fill = FILL_MUTED_SLATE; thCount.alignment = { horizontal: "center", vertical: "middle" };

    const thBaki = ws1.getCell(`F${rIdx}`);
    thBaki.value = "Total Baki Debet"; thBaki.font = FONT_TH; thBaki.fill = FILL_MUTED_SLATE; thBaki.alignment = { horizontal: "right", vertical: "middle" };

    const thAngs = ws1.getCell(`H${rIdx}`);
    thAngs.value = "Angsuran/Bln"; thAngs.font = FONT_TH; thAngs.fill = FILL_MUTED_SLATE; thAngs.alignment = { horizontal: "right", vertical: "middle" };

    setRangeBorder(ws1, `B${rIdx}:C${rIdx}`);
    setRangeBorder(ws1, `D${rIdx}:E${rIdx}`);
    setRangeBorder(ws1, `F${rIdx}:G${rIdx}`);
    ws1.getCell(`H${rIdx}`).border = BORDER_THIN;
    ws1.getRow(rIdx).height = 22;
    rIdx++;

    const kelompok = ringkasan.kelompokLjk || {};
    const ljkData = [
      ["Bank Umum / BUMN", (kelompok.bankUmum && kelompok.bankUmum.count) || 0, (kelompok.bankUmum && kelompok.bankUmum.bakiDebet) || 0, (kelompok.bankUmum && kelompok.bankUmum.angsuran) || 0],
      ["BPR / BPRS", (kelompok.bpr && kelompok.bpr.count) || 0, (kelompok.bpr && kelompok.bpr.bakiDebet) || 0, (kelompok.bpr && kelompok.bpr.angsuran) || 0],
      ["Multifinance / Leasing", (kelompok.multifinance && kelompok.multifinance.count) || 0, (kelompok.multifinance && kelompok.multifinance.bakiDebet) || 0, (kelompok.multifinance && kelompok.multifinance.angsuran) || 0],
      ["Fintech / Pinjol / Paylater", (kelompok.fintech && kelompok.fintech.count) || 0, (kelompok.fintech && kelompok.fintech.bakiDebet) || 0, (kelompok.fintech && kelompok.fintech.angsuran) || 0]
    ];

    const startLjkRow = rIdx;
    ljkData.forEach(([cat, count, baki, angs], idx) => {
      ws1.mergeCells(`B${rIdx}:C${rIdx}`);
      ws1.mergeCells(`D${rIdx}:E${rIdx}`);
      ws1.mergeCells(`F${rIdx}:G${rIdx}`);

      const fillRow = idx % 2 === 1 ? FILL_ZEBRA : { type: "pattern", pattern: "none" };

      const c1 = ws1.getCell(`B${rIdx}`);
      c1.value = cat; c1.font = FONT_BODY; c1.fill = fillRow; c1.alignment = { vertical: "middle" };

      const c2 = ws1.getCell(`D${rIdx}`);
      c2.value = count; c2.font = FONT_BODY; c2.fill = fillRow; c2.alignment = { horizontal: "center", vertical: "middle" };

      const c3 = ws1.getCell(`F${rIdx}`);
      c3.value = baki; c3.font = FONT_BODY; c3.fill = fillRow; c3.numFmt = FMT_CURRENCY; c3.alignment = { horizontal: "right", vertical: "middle" };

      const c4 = ws1.getCell(`H${rIdx}`);
      c4.value = angs; c4.font = FONT_BODY; c4.fill = fillRow; c4.numFmt = FMT_CURRENCY; c4.alignment = { horizontal: "right", vertical: "middle" };

      setRangeBorder(ws1, `B${rIdx}:C${rIdx}`);
      setRangeBorder(ws1, `D${rIdx}:E${rIdx}`);
      setRangeBorder(ws1, `F${rIdx}:G${rIdx}`);
      ws1.getCell(`H${rIdx}`).border = BORDER_THIN;
      ws1.getRow(rIdx).height = 19;
      rIdx++;
    });

    // Total Row LJK
    ws1.mergeCells(`B${rIdx}:C${rIdx}`);
    ws1.mergeCells(`D${rIdx}:E${rIdx}`);
    ws1.mergeCells(`F${rIdx}:G${rIdx}`);

    const totLjkLabel = ws1.getCell(`B${rIdx}`);
    totLjkLabel.value = "TOTAL EKSPOSUR LJK";
    totLjkLabel.font = FONT_BODY_BOLD; totLjkLabel.fill = FILL_TOTAL; totLjkLabel.alignment = { vertical: "middle" };

    const totLjkCount = ws1.getCell(`D${rIdx}`);
    totLjkCount.value = { formula: `SUM(D${startLjkRow}:D${rIdx - 1})` };
    totLjkCount.font = FONT_BODY_BOLD; totLjkCount.fill = FILL_TOTAL; totLjkCount.alignment = { horizontal: "center", vertical: "middle" };

    const totLjkBaki = ws1.getCell(`F${rIdx}`);
    totLjkBaki.value = { formula: `SUM(F${startLjkRow}:F${rIdx - 1})` };
    totLjkBaki.font = FONT_BODY_BOLD; totLjkBaki.fill = FILL_TOTAL; totLjkBaki.numFmt = FMT_CURRENCY; totLjkBaki.alignment = { horizontal: "right", vertical: "middle" };

    const totLjkAngs = ws1.getCell(`H${rIdx}`);
    totLjkAngs.value = { formula: `SUM(H${startLjkRow}:H${rIdx - 1})` };
    totLjkAngs.font = FONT_BODY_BOLD; totLjkAngs.fill = FILL_TOTAL; totLjkAngs.numFmt = FMT_CURRENCY; totLjkAngs.alignment = { horizontal: "right", vertical: "middle" };

    setRangeBorder(ws1, `B${rIdx}:C${rIdx}`, BORDER_TOTAL);
    setRangeBorder(ws1, `D${rIdx}:E${rIdx}`, BORDER_TOTAL);
    setRangeBorder(ws1, `F${rIdx}:G${rIdx}`, BORDER_TOTAL);
    ws1.getCell(`H${rIdx}`).border = BORDER_TOTAL;
    ws1.getRow(rIdx).height = 21;
    rIdx++;

    // IV. SIMULASI KAPASITAS ANGSURAN & DSR
    rIdx++;
    addSectionHeader(ws1, rIdx, "IV. SIMULASI KAPASITAS ANGSURAN & DSR (DEBT SERVICE RATIO)", `B${rIdx}:H${rIdx}`);
    rIdx++;

    const dsrItems = [
      ["1. Penghasilan Bersih Pemohon (Net Income)", dsrData.penghasilan || 0, "Kapasitas dasar pendapatan debitur per bulan"],
      ["2. Beban Angsuran Berjalan (Existing)", dsrData.angsuranBerjalan || 0, "Total cicilan kredit berjalan (dikurangi take-over jika ada)"],
      ["3. Rencana Plafon Pengajuan Baru di BPR", dsrData.plafonBpr || 0, `Suku Bunga: ${dsrData.bungaBpr || 12}% p.a. | Tenor: ${dsrData.tenorBpr || 36} Bulan`],
      ["4. Estimasi Angsuran Baru BPR", dsrData.angsuranBpr || 0, "Perhitungan angsuran fasilitas baru BPR"],
      ["5. Total Beban Angsuran Baru (Existing + BPR)", (dsrData.angsuranBerjalan || 0) + (dsrData.angsuranBpr || 0), "Total kewajiban angsuran per bulan jika disetujui"],
      ["6. Sisa Disposable Income (Dana Bebas)", (dsrData.dsrResult && dsrData.dsrResult.sisaPenghasilan) || 0, "Sisa dana bersih debitur untuk kebutuhan hidup keluarga"],
      ["7. Rasio DSR Berjalan (Existing)", ((dsrData.dsrResult && dsrData.dsrResult.dsrExisting) || 0) / 100, "Porsi cicilan kredit berjalan saat ini terhadap penghasilan", true],
      ["8. Rasio DSR Total Pengajuan Baru", ((dsrData.dsrResult && dsrData.dsrResult.dsrTotal) || 0) / 100, "Batas aman perbankan umum: maksimal 40% - 60%", true],
      ["9. Kesimpulan & Status Kelayakan DSR", (dsrData.dsrResult && dsrData.dsrResult.status) || "-", (dsrData.dsrResult && dsrData.dsrResult.message) || "-"]
    ];

    dsrItems.forEach(([label, val, note, isPct]) => {
      ws1.mergeCells(`B${rIdx}:D${rIdx}`);
      ws1.mergeCells(`F${rIdx}:H${rIdx}`);

      const cLabel = ws1.getCell(`B${rIdx}`);
      cLabel.value = label; cLabel.font = FONT_LABEL; cLabel.fill = FILL_LABEL; cLabel.alignment = { vertical: "middle" };

      const cVal = ws1.getCell(`E${rIdx}`);
      cVal.value = val; cVal.font = FONT_BODY_BOLD; cVal.alignment = { vertical: "middle" };
      if (typeof val === "number") {
        if (isPct) {
          cVal.numFmt = FMT_DSR;
          cVal.alignment = { horizontal: "right", vertical: "middle" };
        } else {
          cVal.numFmt = FMT_CURRENCY;
          cVal.alignment = { horizontal: "right", vertical: "middle" };
        }
      } else {
        cVal.alignment = { horizontal: "center", vertical: "middle" };
        if (String(val).includes("IDEAL")) cVal.fill = FILL_GREEN_BADGE;
        else if (String(val).includes("MODERATE")) cVal.fill = FILL_YELLOW_BADGE;
        else cVal.fill = FILL_RED_BADGE;
      }

      const cNote = ws1.getCell(`F${rIdx}`);
      cNote.value = note; cNote.font = FONT_BODY; cNote.alignment = { vertical: "middle" };

      setRangeBorder(ws1, `B${rIdx}:D${rIdx}`);
      cVal.border = BORDER_THIN;
      setRangeBorder(ws1, `F${rIdx}:H${rIdx}`);

      ws1.getRow(rIdx).height = 20;
      rIdx++;
    });

    // V. LEMBAR PENGESAHAN KOMITE KREDIT
    rIdx++;
    addSectionHeader(ws1, rIdx, "V. LEMBAR PENGESAHAN KOMITE KREDIT BPR", `B${rIdx}:H${rIdx}`);
    rIdx++;

    ws1.mergeCells(`B${rIdx}:C${rIdx}`);
    ws1.mergeCells(`D${rIdx}:E${rIdx}`);
    ws1.mergeCells(`F${rIdx}:G${rIdx}`);

    const sigHeaders = [
      { range: `B${rIdx}:C${rIdx}`, role: "Dibuat Oleh:", title: "Account Officer (AO)" },
      { range: `D${rIdx}:E${rIdx}`, role: "Diverifikasi Oleh:", title: "Analis Kredit" },
      { range: `F${rIdx}:G${rIdx}`, role: "Disetujui Oleh:", title: "Kepala Bagian Kredit" },
      { range: `H${rIdx}`, role: "Keputusan Komite:", title: "Direksi / Komite Kredit" }
    ];

    sigHeaders.forEach(s => {
      const startCell = s.range.split(":")[0];
      const cell = ws1.getCell(startCell);
      cell.value = `${s.role}\n${s.title}`;
      cell.font = FONT_LABEL;
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.fill = FILL_LABEL;
      setRangeBorder(ws1, s.range);
    });
    ws1.getRow(rIdx).height = 30;
    rIdx++;

    // Area kosong tanda tangan
    ws1.mergeCells(`B${rIdx}:C${rIdx + 2}`);
    ws1.mergeCells(`D${rIdx}:E${rIdx + 2}`);
    ws1.mergeCells(`F${rIdx}:G${rIdx + 2}`);
    ws1.mergeCells(`H${rIdx}:H${rIdx + 2}`);

    setRangeBorder(ws1, `B${rIdx}:C${rIdx + 2}`);
    setRangeBorder(ws1, `D${rIdx}:E${rIdx + 2}`);
    setRangeBorder(ws1, `F${rIdx}:G${rIdx + 2}`);
    setRangeBorder(ws1, `H${rIdx}:H${rIdx + 2}`);

    ws1.getRow(rIdx).height = 18;
    ws1.getRow(rIdx + 1).height = 18;
    ws1.getRow(rIdx + 2).height = 18;
    rIdx += 3;

    // Nama terang & tanggal
    const sigNames = [
      { range: `B${rIdx}:C${rIdx}`, name: "( ............................................ )", date: "Tgl: ................................." },
      { range: `D${rIdx}:E${rIdx}`, name: "( ............................................ )", date: "Tgl: ................................." },
      { range: `F${rIdx}:G${rIdx}`, name: "( ............................................ )", date: "Tgl: ................................." },
      { range: `H${rIdx}`, name: "( ............................................ )", date: "Tgl: ................................." }
    ];

    sigNames.forEach(s => {
      const startCell = s.range.split(":")[0];
      const cell = ws1.getCell(startCell);
      cell.value = `${s.name}\n${s.date}`;
      cell.font = FONT_BODY;
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      setRangeBorder(ws1, s.range);
    });
    ws1.getRow(rIdx).height = 32;

    // =========================================================================
    // SHEET 2: FASILITAS KREDIT AKTIF (DETAILED AUDIT TABLE)
    // =========================================================================
    const ws2 = wb.addWorksheet("Fasilitas Kredit Aktif", {
      views: [{ showGridLines: true, state: "frozen", xSplit: 0, ySplit: 4 }]
    });

    ws2.columns = [
      { key: "no", width: 5 },
      { key: "ljk", width: 34 },
      { key: "jenis", width: 22 },
      { key: "norek", width: 22 },
      { key: "mulai", width: 14 },
      { key: "tempo", width: 14 },
      { key: "plafon", width: 18 },
      { key: "baki", width: 18 },
      { key: "bunga", width: 12 },
      { key: "angsuran", width: 18 },
      { key: "kol", width: 8 },
      { key: "dpd", width: 11 },
      { key: "tung_pokok", width: 16 },
      { key: "tung_bunga", width: 16 },
      { key: "total_tung", width: 16 },
      { key: "riwayat", width: 24 },
      { key: "takeover", width: 16 },
      { key: "agunan", width: 45 }
    ];

    // Banner Sheet 2
    ws2.mergeCells("A1:R1");
    const h2_1 = ws2.getCell("A1");
    h2_1.value = `${bprNamaUpper} - DAFTAR RINCIAN FASILITAS KREDIT AKTIF`;
    h2_1.font = FONT_TITLE;

    ws2.mergeCells("A2:R2");
    const h2_2 = ws2.getCell("A2");
    h2_2.value = `Debitur: ${debitur.nama || "-"}  |  NIK: ${debitur.nik || "-"}  |  Total Fasilitas Aktif: ${fasilitasAktif.length} Rekening  |  Posisi Data: ${metadata.tglInformasi || tglCetak}`;
    h2_2.font = FONT_SUBTITLE;
    ws2.getRow(1).height = 24;
    ws2.getRow(2).height = 18;

    // Header Tabel Sheet 2
    const headers2 = [
      "No", "Nama Lembaga (LJK)", "Jenis Fasilitas", "No. Rekening",
      "Tgl Mulai", "Jatuh Tempo", "Plafon (Rp)", "Baki Debet (Rp)", "Bunga (%)",
      "Angsuran/Bln (Rp)", "Kol", "DPD (Hari)", "Tunggakan Pokok", "Tunggakan Bunga",
      "Total Tunggakan", "Riwayat 12 Bulan", "Rencana Take-Over", "Agunan / Jaminan"
    ];

    const headerRow2 = ws2.getRow(4);
    headerRow2.values = headers2;
    headerRow2.height = 26;
    headerRow2.font = FONT_TH;
    headerRow2.fill = FILL_NAVY;
    headerRow2.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    headerRow2.eachCell(c => c.border = BORDER_THIN);

    // Data Baris Fasilitas Aktif
    let s2RowIdx = 5;
    fasilitasAktif.forEach((f, idx) => {
      const row = ws2.getRow(s2RowIdx);
      const isZebra = idx % 2 === 1;
      const rowFill = isZebra ? FILL_ZEBRA : { type: "pattern", pattern: "none" };

      const rawHistory = f.historyKol || f.riwayatBulan || [];
      const riwayatStr = (Array.isArray(rawHistory) ? rawHistory.slice(0, 12) : [])
        .map(k => typeof k === "object" ? (k.kol || "1") : k)
        .join(" ");
      const isTakeover = dsrData.takeOverSelectedIds && dsrData.takeOverSelectedIds.has(f.id);

      row.values = [
        idx + 1,
        f.ljk,
        f.jenisFasilitas,
        f.noRekening,
        f.tglMulai || "-",
        f.tglJatuhTempo || "-",
        Number(f.plafonEfektif || f.plafonAwal) || 0,
        Number(f.bakiDebet) || 0,
        (Number(f.sukuBunga) || 0) / 100,
        Number(f.angsuranBulanan) || 0,
        Number(f.kualitasCurrent) || 1,
        Number(f.dpd) || 0,
        Number(f.tunggakanPokok) || 0,
        Number(f.tunggakanBunga) || 0,
        (Number(f.tunggakanPokok) || 0) + (Number(f.tunggakanBunga) || 0),
        riwayatStr,
        isTakeover ? "YA (DITAKEOVER)" : "TIDAK",
        f.agunan && f.agunan !== "-" ? f.agunan : "-"
      ];

      row.height = 22;
      row.font = FONT_BODY;
      row.eachCell((c, colNumber) => {
        c.fill = rowFill;
        c.border = BORDER_THIN;
        c.alignment = { vertical: "middle" };

        if (colNumber === 1) c.alignment = { horizontal: "center", vertical: "middle" };
        if (colNumber === 4 || colNumber === 5 || colNumber === 6) c.alignment = { horizontal: "center", vertical: "middle" };
        if (colNumber === 7 || colNumber === 8 || colNumber === 10 || colNumber === 13 || colNumber === 14 || colNumber === 15) {
          c.numFmt = FMT_CURRENCY;
          c.alignment = { horizontal: "right", vertical: "middle" };
        }
        if (colNumber === 9) {
          c.numFmt = FMT_PERCENT;
          c.alignment = { horizontal: "right", vertical: "middle" };
        }
        if (colNumber === 11) {
          c.alignment = { horizontal: "center", vertical: "middle" };
          c.font = FONT_BODY_BOLD;
          const kolVal = Number(c.value);
          if (kolVal === 1) c.fill = FILL_GREEN_BADGE;
          else if (kolVal === 2) c.fill = FILL_YELLOW_BADGE;
          else c.fill = FILL_RED_BADGE;
        }
        if (colNumber === 12) {
          c.alignment = { horizontal: "center", vertical: "middle" };
          if (Number(c.value) > 0) {
            c.fill = FILL_RED_BADGE;
            c.font = FONT_BODY_BOLD;
          }
        }
        if (colNumber === 16) {
          c.alignment = { horizontal: "center", vertical: "middle" };
          c.font = { name: "Consolas", size: 9, bold: true, color: { argb: "FF334155" } };
        }
        if (colNumber === 17) {
          c.alignment = { horizontal: "center", vertical: "middle" };
          if (String(c.value).includes("YA")) {
            c.fill = FILL_YELLOW_BADGE;
            c.font = FONT_BODY_BOLD;
          }
        }
        if (colNumber === 18) {
          c.alignment = { vertical: "middle", wrapText: true };
        }
      });

      s2RowIdx++;
    });

    // Baris Total Fasilitas Aktif
    const totalRow = ws2.getRow(s2RowIdx);
    totalRow.height = 24;
    totalRow.getCell(2).value = "TOTAL FASILITAS AKTIF";
    totalRow.getCell(2).font = FONT_BODY_BOLD;

    const lastDataRow = s2RowIdx - 1;
    if (fasilitasAktif.length > 0) {
      totalRow.getCell(7).value = { formula: `SUM(G5:G${lastDataRow})` };
      totalRow.getCell(8).value = { formula: `SUM(H5:H${lastDataRow})` };
      totalRow.getCell(10).value = { formula: `SUM(J5:J${lastDataRow})` };
      totalRow.getCell(13).value = { formula: `SUM(M5:M${lastDataRow})` };
      totalRow.getCell(14).value = { formula: `SUM(N5:N${lastDataRow})` };
      totalRow.getCell(15).value = { formula: `SUM(O5:O${lastDataRow})` };
    }

    for (let c = 1; c <= 18; c++) {
      const cell = totalRow.getCell(c);
      cell.fill = FILL_TOTAL;
      cell.border = BORDER_TOTAL;
      cell.font = FONT_BODY_BOLD;
      cell.alignment = { vertical: "middle" };
      if ([7, 8, 10, 13, 14, 15].includes(c)) {
        cell.numFmt = FMT_CURRENCY;
        cell.alignment = { horizontal: "right", vertical: "middle" };
      }
    }

    ws2.autoFilter = `A4:R${s2RowIdx}`;

    // =========================================================================
    // SHEET 3: RIWAYAT FASILITAS LUNAS (HISTORIS)
    // =========================================================================
    if (fasilitasLunas.length > 0) {
      const ws3 = wb.addWorksheet("Riwayat Lunas", {
        views: [{ showGridLines: true, state: "frozen", xSplit: 0, ySplit: 4 }]
      });

      ws3.columns = [
        { width: 5 },
        { width: 34 },
        { width: 22 },
        { width: 22 },
        { width: 18 },
        { width: 14 },
        { width: 14 },
        { width: 14 },
        { width: 32 }
      ];

      ws3.mergeCells("A1:I1");
      const h3_1 = ws3.getCell("A1");
      h3_1.value = `${bprNamaUpper} - RIWAYAT FASILITAS KREDIT LUNAS`;
      h3_1.font = FONT_TITLE;

      ws3.mergeCells("A2:I2");
      const h3_2 = ws3.getCell("A2");
      h3_2.value = `Debitur: ${debitur.nama || "-"}  |  NIK: ${debitur.nik || "-"}  |  Total Fasilitas Lunas: ${fasilitasLunas.length} Rekening`;
      h3_2.font = FONT_SUBTITLE;
      ws3.getRow(1).height = 24;
      ws3.getRow(2).height = 18;

      const headers3 = [
        "No", "Nama Lembaga (LJK)", "Jenis Fasilitas", "No. Rekening",
        "Plafon Awal (Rp)", "Tgl Mulai", "Tgl Jatuh Tempo", "Status Kredit", "Keterangan"
      ];
      const hRow3 = ws3.getRow(4);
      hRow3.values = headers3;
      hRow3.height = 26;
      hRow3.font = FONT_TH;
      hRow3.fill = FILL_MUTED_SLATE;
      hRow3.alignment = { vertical: "middle", horizontal: "center" };
      hRow3.eachCell(c => c.border = BORDER_THIN);

      let s3RowIdx = 5;
      fasilitasLunas.forEach((f, idx) => {
        const row = ws3.getRow(s3RowIdx);
        const isZebra = idx % 2 === 1;
        row.values = [
          idx + 1,
          f.ljk,
          f.jenisFasilitas,
          f.noRekening,
          Number(f.plafonAwal) || 0,
          f.tglMulai || "-",
          f.tglJatuhTempo || "-",
          "LUNAS",
          f.statusKredit || "Fasilitas selesai / lunas"
        ];
        row.height = 20;
        row.font = FONT_BODY;
        row.eachCell((c, colNum) => {
          c.fill = isZebra ? FILL_ZEBRA : { type: "pattern", pattern: "none" };
          c.border = BORDER_THIN;
          c.alignment = { vertical: "middle" };
          if (colNum === 1 || colNum === 4 || colNum === 6 || colNum === 7) c.alignment = { horizontal: "center", vertical: "middle" };
          if (colNum === 5) {
            c.numFmt = FMT_CURRENCY;
            c.alignment = { horizontal: "right", vertical: "middle" };
          }
          if (colNum === 8) {
            c.alignment = { horizontal: "center", vertical: "middle" };
            c.fill = FILL_GREEN_BADGE;
            c.font = FONT_BODY_BOLD;
          }
        });
        s3RowIdx++;
      });

      ws3.autoFilter = `A4:I${s3RowIdx - 1}`;
    }

    // =========================================================================
    // SHEET 4: PANDUAN KRITERIA OJK
    // =========================================================================
    const ws4 = wb.addWorksheet("Panduan Kriteria OJK", {
      views: [{ showGridLines: true }]
    });

    ws4.columns = [
      { width: 6 },
      { width: 28 },
      { width: 18 },
      { width: 55 }
    ];

    ws4.mergeCells("A1:D1");
    const h4_1 = ws4.getCell("A1");
    h4_1.value = "PANDUAN STANDAR KOLEKTIBILITAS OJK & METRIK DSR PERBANKAN";
    h4_1.font = FONT_TITLE;
    ws4.getRow(1).height = 24;

    const hRow4 = ws4.getRow(3);
    hRow4.values = ["Kol", "Kategori Kualitas", "Batas DPD", "Deskripsi & Tindak Lanjut Analis"];
    hRow4.height = 24;
    hRow4.font = FONT_TH;
    hRow4.fill = FILL_SLATE;
    hRow4.alignment = { vertical: "middle", horizontal: "center" };
    hRow4.eachCell(c => c.border = BORDER_THIN);

    const ojkGuideline = [
      [1, "LANCAR", "0 Hari", "Pembayaran pokok dan bunga selalu tepat waktu tanpa ada tunggakan. Memenuhi kriteria standar debitur prima."],
      [2, "DALAM PERHATIAN KHUSUS (DPK)", "1 - 90 Hari", "Terdapat keterlambatan pembayaran 1-90 hari. Wajib klarifikasi alasan keterlambatan dan minta bukti setoran."],
      [3, "KURANG LANCAR", "91 - 120 Hari", "Tunggakan 91-120 hari. Tergolong NPL (Non-Performing Loan). Umumnya memerlukan agunan likuid atau skema restrukturisasi."],
      [4, "DIRAGUKAN", "121 - 180 Hari", "Tunggakan 121-180 hari. Risiko gagal bayar sangat tinggi. Pengajuan fasilitas kredit baru biasanya ditolak."],
      [5, "MACET", "> 180 Hari", "Kredit macet lebih dari 180 hari atau dalam proses sita/lelang. Ditolak oleh Komite Kredit BPR."]
    ];

    let s4RowIdx = 4;
    ojkGuideline.forEach(([kol, label, dpd, desc]) => {
      const row = ws4.getRow(s4RowIdx);
      row.values = [kol, label, dpd, desc];
      row.height = 26;
      row.font = FONT_BODY;
      row.eachCell((c, colNum) => {
        c.border = BORDER_THIN;
        c.alignment = { vertical: "middle" };
        if (colNum === 1) {
          c.alignment = { horizontal: "center", vertical: "middle" };
          c.font = FONT_BODY_BOLD;
          if (kol === 1) c.fill = FILL_GREEN_BADGE;
          else if (kol === 2) c.fill = FILL_YELLOW_BADGE;
          else c.fill = FILL_RED_BADGE;
        }
        if (colNum === 2) c.font = FONT_BODY_BOLD;
        if (colNum === 3) c.alignment = { horizontal: "center", vertical: "middle" };
        if (colNum === 4) c.alignment = { wrapText: true, vertical: "middle" };
      });
      s4RowIdx++;
    });

    // ==========================================
    // UNDUH FILE DI BROWSER
    // ==========================================
    try {
      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });

      const safeName = (debitur.nama || "DEBITUR").replace(/[^a-zA-Z0-9]/g, "_");
      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const filename = `Nota_Analisa_SLIK_${safeName}_${dateStr}.xlsx`;

      if (typeof window !== "undefined" && window.navigator && window.navigator.msSaveOrOpenBlob) {
        window.navigator.msSaveOrOpenBlob(blob, filename);
        return;
      }

      const urlCreator = (typeof window !== "undefined" && (window.URL || window.webkitURL)) || (typeof URL !== "undefined" ? URL : null);
      if (urlCreator && typeof document !== "undefined" && document.createElement) {
        const url = urlCreator.createObjectURL(blob);
        const a = document.createElement("a");
        a.style.display = "none";
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          if (document.body && a.parentNode) {
            document.body.removeChild(a);
          }
          urlCreator.revokeObjectURL(url);
        }, 200);
      }
      return buffer;
    } catch (err) {
      console.error("Gagal mengekspor file Excel:", err);
      if (typeof alert !== "undefined") {
        alert("Terjadi kesalahan saat mengekspor file Excel: " + err.message);
      }
      throw err;
    }
  }

  /**
   * Fallback sederhana menggunakan SheetJS jika ExcelJS tidak tersedia
   */
  static exportWithSheetJs(analyzedData, dsrData) {
    const { debitur = {}, metadata = {}, ringkasan = {}, fasilitasAktif = [], fasilitasLunas = [] } = analyzedData;
    const bprProfile = (typeof BprConfigManager !== "undefined")
      ? BprConfigManager.getProfile()
      : (window.BPR_DEFAULT_CONFIG || { nama: "PT BPR MITRA SEJAHTERA BERSAMA" });
    const bprNamaUpper = (bprProfile.nama || "PT BPR MITRA SEJAHTERA BERSAMA").toUpperCase();

    rows.push([bprNamaUpper]);
    rows.push(["NOTA RINGKASAN ANALISA SLIK OJK (iDeb)"]);
    rows.push(["Tanggal Cetak: " + new Date().toLocaleDateString("id-ID") + " | Ref: " + (metadata.nomorReferensi || "-")]);
    rows.push([]);

    rows.push(["I. DATA POKOK CALON DEBITUR"]);
    rows.push(["Nama Debitur", debitur.nama || "-", "Pekerjaan", debitur.pekerjaan || "-"]);
    rows.push(["NIK / No. KTP", debitur.nik || "-", "Status Perkawinan", debitur.statusKawin || "-"]);
    rows.push(["Alamat Domisili", `${debitur.alamat || "-"}, ${debitur.kelurahan || "-"}, ${debitur.kecamatan || "-"}, ${debitur.kota || "-"}`]);
    rows.push([]);

    rows.push(["II. RINGKASAN EKSEKUTIF FASILITAS BERJALAN"]);
    rows.push(["Total Fasilitas Aktif", ringkasan.totalFasilitasAktif || 0, "Total Baki Debet", ringkasan.totalBakiDebet || 0]);
    rows.push(["Total Plafon Pinjaman", ringkasan.totalPlafon || 0, "Estimasi Angsuran/Bln", ringkasan.totalAngsuran || 0]);
    rows.push(["Kolektibilitas Terburuk", ringkasan.worstKolDesc ? ringkasan.worstKolDesc.label : "Kol 1", "Max DPD", (ringkasan.maxDpd || 0) + " Hari"]);
    rows.push([]);

    rows.push(["III. RINCIAN FASILITAS KREDIT AKTIF"]);
    rows.push(["No", "Nama Lembaga (LJK)", "Jenis Fasilitas", "No. Rekening", "Plafon (Rp)", "Baki Debet (Rp)", "Bunga (%)", "Angsuran/Bln (Rp)", "Kol", "DPD (Hari)", "Tunggakan (Rp)", "Agunan / Jaminan"]);

    fasilitasAktif.forEach((f, idx) => {
      rows.push([
        idx + 1,
        f.ljk,
        f.jenisFasilitas,
        f.noRekening,
        f.plafonEfektif || f.plafonAwal,
        f.bakiDebet,
        f.sukuBunga + "%",
        f.angsuranBulanan,
        f.kualitasCurrent,
        f.dpd,
        (f.tunggakanPokok || 0) + (f.tunggakanBunga || 0),
        f.agunan || "-"
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Nota Analisa SLIK");

    const safeName = (debitur.nama || "DEBITUR").replace(/[^a-zA-Z0-9]/g, "_");
    const filename = `Nota_Analisa_SLIK_${safeName}_${Date.now()}.xlsx`;
    XLSX.writeFile(wb, filename);
  }

  /**
   * Mode Cetak Browser (Print to Paper / PDF)
   */
  static printAnalysis() {
    window.print();
  }
}

window.SlikExporter = SlikExporter;
