import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Layers,
  Upload,
  X,
} from 'lucide-react';
import {
  evaluateListingEconomics,
  fmtINR,
  round2,
  solveRecommendedPrice,
} from '../../lib/listingEconomics';
import { buildZipBlob, dataUrlToUint8Array } from '../../lib/zipBuilder';

/**
 * Detect tight bounding box of non-white subject pixels so excess padding/borders are trimmed cleanly.
 */
function findTightSubjectBounds(img, canvasSize = 400) {
  const tmp = document.createElement('canvas');
  const scale = Math.min(canvasSize / img.width, canvasSize / img.height, 1);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  tmp.width = w;
  tmp.height = h;
  const ctx = tmp.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];
      if (a > 20 && (r < 242 || g < 242 || b < 242)) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        found = true;
      }
    }
  }

  if (!found || maxX - minX < 10 || maxY - minY < 10) {
    return { sx: 0, sy: 0, sw: img.width, sh: img.height };
  }

  const invScale = 1 / scale;
  return {
    sx: Math.max(0, Math.floor(minX * invScale)),
    sy: Math.max(0, Math.floor(minY * invScale)),
    sw: Math.min(img.width, Math.ceil((maxX - minX + 1) * invScale)),
    sh: Math.min(img.height, Math.ceil((maxY - minY + 1) * invScale)),
  };
}

// 12 ListIQ / AILabelCrop style low-shipping border & framing variants (1000x1000 JPEG < 100KB)
const IMAGE_VARIANTS = [
  { id: 'v01', label: 'Tight 86% • Pure White', fill: 86, border: null, borderWidth: 0, shiftX: 0, shiftY: 0 },
  { id: 'v02', label: 'Tight 80% • Pure White', fill: 80, border: null, borderWidth: 0, shiftX: 0, shiftY: 0 },
  { id: 'v03', label: 'Balanced 74% • Pure White', fill: 74, border: null, borderWidth: 0, shiftX: 0, shiftY: 0 },
  { id: 'v04', label: 'Classic 66% • Pure White', fill: 66, border: null, borderWidth: 0, shiftX: 0, shiftY: 0 },
  { id: 'v05', label: '80% • Slate Border 4px', fill: 80, border: '#CBD5E1', borderWidth: 4, shiftX: 0, shiftY: 0 },
  { id: 'v06', label: '76% • Soft Mist 8px', fill: 76, border: '#E2E8F0', borderWidth: 8, shiftX: 0, shiftY: 0 },
  { id: 'v07', label: '78% • Warm Pearl 6px', fill: 78, border: '#F1F5F9', borderWidth: 6, shiftX: 0, shiftY: 0 },
  { id: 'v08', label: '72% • Slate Dark 3px', fill: 72, border: '#334155', borderWidth: 3, shiftX: 0, shiftY: 0 },
  { id: 'v09', label: '78% • Offset Up + Hairline', fill: 78, border: '#E2E8F0', borderWidth: 3, shiftX: 0, shiftY: -22 },
  { id: 'v10', label: '78% • Offset Down + Hairline', fill: 78, border: '#E2E8F0', borderWidth: 3, shiftX: 0, shiftY: 22 },
  { id: 'v11', label: '74% • Inset Card Frame', fill: 74, border: '#94A3B8', borderWidth: 2, inset: 28, shiftX: 0, shiftY: 0 },
  { id: 'v12', label: '70% • Emerald Accent 3px', fill: 70, border: '#10B981', borderWidth: 3, shiftX: 0, shiftY: 0 },
];

function renderVariantDataUrl(img, bounds, cfg, autoTrim) {
  const size = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const src = autoTrim ? bounds : { sx: 0, sy: 0, sw: img.width, sh: img.height };
  const targetBox = (size * cfg.fill) / 100;
  const scale = Math.min(targetBox / src.sw, targetBox / src.sh);
  const dw = src.sw * scale;
  const dh = src.sh * scale;
  const dx = (size - dw) / 2 + (cfg.shiftX || 0);
  const dy = (size - dh) / 2 + (cfg.shiftY || 0);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, src.sx, src.sy, src.sw, src.sh, dx, dy, dw, dh);

  if (cfg.border && cfg.borderWidth > 0) {
    const inset = cfg.inset || 0;
    const pad = inset + cfg.borderWidth / 2;
    ctx.strokeStyle = cfg.border;
    ctx.lineWidth = cfg.borderWidth;
    ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);
  }

  // Export compressed under 100 KB when possible
  let quality = 0.88;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length * 0.75 > 98000 && quality > 0.55) {
    quality -= 0.08;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  return {
    dataUrl,
    kb: Math.round((dataUrl.length * 0.75) / 1024),
  };
}

export default function MeeshoStrategyModal({
  isOpen,
  initialTab = 'ladder',
  onClose,
  platform = 'Meesho',
  wCost = 170,
  tagCost = 0,
  packCost = 7.5,
  gstRate = 5,
  commRate = 0,
  closingFee = 0,
  shipFee = 61,
  shipDeducted = false,
  rtoPct = 12,
  dtoPct = 8,
  reverseReturnFee = 155,
  marginRate = 20,
  weightSlab = '250-500g',
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [testPriceInput, setTestPriceInput] = useState('249');
  const [loadedImg, setLoadedImg] = useState(null);
  const [fileName, setFileName] = useState('');
  const [autoTrim, setAutoTrim] = useState(true);
  const [cropBounds, setCropBounds] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  // Combo shipping estimate (~500g-1kg slab when 2 garments are packed together)
  const comboShipFee = useMemo(() => {
    if (weightSlab === '0-250g') return Math.max(shipFee, 61);
    if (weightSlab === '250-500g') return Math.max(shipFee, 86);
    return Math.round(shipFee * 1.35);
  }, [weightSlab, shipFee]);

  const testEval = useMemo(() => {
    return evaluateListingEconomics({
      sellingPrice: Number(testPriceInput) || 0,
      wCost,
      tagCost,
      packCost,
      gstRate,
      commRate,
      closingFee,
      forwardShipFee: shipFee,
      shipDeductedFromSeller: shipDeducted,
      rtoPct,
      dtoPct,
      reverseReturnFee,
    });
  }, [
    testPriceInput,
    wCost,
    tagCost,
    packCost,
    gstRate,
    commRate,
    closingFee,
    shipFee,
    shipDeducted,
    rtoPct,
    dtoPct,
    reverseReturnFee,
  ]);

  const tiers = useMemo(() => {
    const solveAndEval = (opts) => {
      const { recommendedPrice } = solveRecommendedPrice(opts);
      return evaluateListingEconomics({ ...opts, sellingPrice: recommendedPrice });
    };

    const wdrp = solveAndEval({
      wCost,
      tagCost,
      packCost,
      gstRate,
      commRate,
      closingFee,
      forwardShipFee: shipFee,
      shipDeductedFromSeller: shipDeducted,
      rtoPct,
      dtoPct: Math.min(2, dtoPct),
      reverseReturnFee,
      targetMarginPct: Math.max(8, Math.min(12, marginRate - 3)),
    });

    const core = solveAndEval({
      wCost,
      tagCost,
      packCost,
      gstRate,
      commRate,
      closingFee,
      forwardShipFee: shipFee,
      shipDeductedFromSeller: shipDeducted,
      rtoPct,
      dtoPct,
      reverseReturnFee,
      targetMarginPct: marginRate,
    });

    const combo2 = solveAndEval({
      wCost: wCost * 2,
      tagCost: tagCost * 2,
      packCost, // 1 polybag + 1 label for Pack of 2
      gstRate,
      commRate,
      closingFee,
      forwardShipFee: comboShipFee,
      shipDeductedFromSeller: shipDeducted,
      rtoPct,
      dtoPct: round2(dtoPct * 0.75),
      reverseReturnFee: Math.max(reverseReturnFee, 175),
      targetMarginPct: marginRate,
    });

    const adBoost = solveAndEval({
      wCost,
      tagCost,
      packCost,
      gstRate,
      commRate,
      closingFee,
      forwardShipFee: shipFee,
      shipDeductedFromSeller: shipDeducted,
      rtoPct,
      dtoPct,
      reverseReturnFee,
      targetMarginPct: marginRate,
      adSpendPerOrder: 20,
    });

    return [
      {
        id: 'wdrp',
        badge: 'Listing 1 • WDRP Rank Booster',
        title: 'Wrong / Defective Return Price',
        note: 'Meesho Dual Pricing ka lower box — buyer sirf defect/wrong item return kar sakta hai (DTO ~2%), isliye sabse sasta app rate milta hai.',
        data: wdrp,
        perPcLabel: null,
        highlight: false,
      },
      {
        id: 'core',
        badge: 'Listing 2 • Main Catalog',
        title: 'Standard Easy-Return Price',
        note: `Aapke full ${rtoPct}% RTO + ${dtoPct}% Customer Return reserve aur ${marginRate}% net margin ke saath safe everyday rate.`,
        data: core,
        perPcLabel: null,
        highlight: true,
      },
      {
        id: 'combo',
        badge: 'Listing 3 • Pack of 2 Combo',
        title: `Pack of 2 Combo (${fmtINR(Math.round(combo2.sellingPrice / 2))}/pc seller)`,
        note: `2 pieces ek polybag + ek hi courier trip me jate hain — customer ko sasta padta hai aur aapka ₹ profit sabse zyada hota hai.`,
        data: combo2,
        perPcLabel: `${fmtINR(Math.round(combo2.customerAppPrice / 2))}/pc app par`,
        highlight: false,
      },
      {
        id: 'ad',
        badge: 'Listing 4 • Ad-Boosted / New Color',
        title: 'Meesho Ads Cushion (+₹20/order)',
        note: 'Trending item par Meesho Ads chalane ya alag color/angle catalog ke liye ₹20/order ad budget include kiya gaya hai.',
        data: adBoost,
        perPcLabel: null,
        highlight: false,
      },
    ];
  }, [
    wCost,
    tagCost,
    packCost,
    gstRate,
    commRate,
    closingFee,
    shipFee,
    shipDeducted,
    comboShipFee,
    rtoPct,
    dtoPct,
    reverseReturnFee,
    marginRate,
  ]);

  const generatedVariants = useMemo(() => {
    if (!loadedImg || !cropBounds || activeTab !== 'image') return [];
    return IMAGE_VARIANTS.map((cfg) => ({
      ...cfg,
      ...renderVariantDataUrl(loadedImg, cropBounds, cfg, autoTrim),
    }));
  }, [loadedImg, cropBounds, autoTrim, activeTab]);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        setCropBounds(findTightSubjectBounds(img));
        setLoadedImg(img);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const cleanBaseName = (fileName || 'meesho-product').replace(/\.[^.]+$/, '');

  const handleDownloadSingle = (variant) => {
    const a = document.createElement('a');
    a.href = variant.dataUrl;
    a.download = `${cleanBaseName}_${variant.id}_1000x1000.jpg`;
    a.click();
  };

  const handleDownloadAllZip = () => {
    if (generatedVariants.length === 0) return;
    const entries = generatedVariants.map((v) => ({
      name: `${cleanBaseName}_${v.id}_1000x1000.jpg`,
      bytes: dataUrlToUint8Array(v.dataUrl),
    }));
    const blob = buildZipBlob(entries);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cleanBaseName}_12_meesho_variants.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {platform} Real Profit Check, 4-Listing Ladder & 12 Image Variants
            </h3>
            <p className="text-xs text-slate-500">
              ₹{wCost} wholesale product ka exact return-adjusted profit aur ListIQ-style low-shipping image variants.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-tab Switcher */}
        <div className="border-b border-slate-100 px-6 py-2.5 bg-slate-50/70">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('ladder')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'ladder'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Price Check & 4-Listing Tiers
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('image')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'image'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              12-Variant Image Generator (.zip)
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {activeTab === 'ladder' ? (
            <>
              {/* Reverse "Check Any Selling Price" Sandbox */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 tabular-nums">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      Test Any {platform} Price (Reverse Profit Check)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Apna manpasand price daalkar turant dekhein Delivered Payout aur {rtoPct}% RTO + {dtoPct}% Return ke baad Asli Bachat.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-600">
                      {platform === 'Meesho' && !shipDeducted ? 'Meesho Price ₹' : 'Selling Price ₹'}
                    </span>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={testPriceInput}
                      onChange={(e) => setTestPriceInput(e.target.value)}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <p className="text-[10.5px] text-slate-500">
                      {platform === 'Meesho' && !shipDeducted ? 'Buyer App Price' : 'Bank Settlement'}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">
                      {platform === 'Meesho' && !shipDeducted
                        ? fmtINR(testEval.customerAppPrice)
                        : fmtINR(testEval.bankPayoutDelivered)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <p className="text-[10.5px] text-slate-500">Delivered Profit/pc</p>
                    <p
                      className={`mt-0.5 text-sm font-bold ${
                        testEval.deliveredProfit >= 0 ? 'text-slate-900' : 'text-rose-600'
                      }`}
                    >
                      {testEval.deliveredProfit >= 0 ? '+' : ''}
                      {fmtINR(testEval.deliveredProfit)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <p className="text-[10.5px] text-slate-500">Avg Return Loss/Order</p>
                    <p className="mt-0.5 text-sm font-bold text-slate-700">
                      -{fmtINR(testEval.avgReturnLossPerOrder)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                    <p className="text-[10.5px] text-slate-500">True Net Profit/Order</p>
                    <p
                      className={`mt-0.5 text-sm font-bold ${
                        testEval.trueProfitPerOrder >= 0 ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {testEval.trueProfitPerOrder >= 0 ? '+' : ''}
                      {fmtINR(testEval.trueProfitPerOrder)} ({testEval.trueMarginPct}%)
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 text-xs text-slate-600 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900">Meesho Safe Multi-Listing Tip:</strong>{' '}
                  Bilkul identical single photo baar-baar duplicate daalne se QC reject aa sakti hai. Alag price chalane ke liye <strong>WDRP Dual Pricing</strong>, <strong>Pack of 2 Combo</strong>, ya niche <strong>12-Variant Image Generator</strong> se alag-alag framed photo use karein.
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 tabular-nums">
                {tiers.map((tier) => (
                  <div
                    key={tier.id}
                    className={`rounded-2xl border p-4 space-y-2.5 ${
                      tier.highlight
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[10.5px] font-semibold ${
                            tier.highlight
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {tier.badge}
                        </span>
                        <h4 className="mt-1.5 text-sm font-bold text-slate-900">{tier.title}</h4>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xl font-extrabold text-slate-900">
                          {fmtINR(tier.data.sellingPrice)}
                        </p>
                        {platform === 'Meesho' && !shipDeducted && (
                          <p className="text-[11px] font-semibold text-slate-600">
                            App: {fmtINR(tier.data.customerAppPrice)}
                          </p>
                        )}
                        {tier.perPcLabel && (
                          <p className="text-[11px] font-semibold text-emerald-700">
                            {tier.perPcLabel}
                          </p>
                        )}
                      </div>
                    </div>

                    <p className="text-[11.5px] text-slate-600 leading-relaxed">{tier.note}</p>

                    <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-2.5 text-[11px]">
                      <div>
                        <span className="text-slate-500">Delivered Profit:</span>{' '}
                        <strong className="text-slate-900">+{fmtINR(tier.data.deliveredProfit)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Avg Return Loss:</span>{' '}
                        <strong className="text-slate-900">-{fmtINR(tier.data.avgReturnLossPerOrder)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Ready Cost + GST:</span>{' '}
                        <strong className="text-slate-900">
                          {fmtINR(tier.data.baseUnitCost + tier.data.gstDeduction)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">True Net Profit:</span>{' '}
                        <strong className="text-emerald-700">
                          +{fmtINR(tier.data.trueProfitPerOrder)} ({tier.data.trueMarginPct}%)
                        </strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-center">
                <div className="lg:col-span-7">
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3.5 hover:border-emerald-500 hover:bg-emerald-50/30 transition-colors">
                    <Upload className="h-5 w-5 text-slate-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-800">
                        {fileName ? fileName : 'Upload Product Photo (1000×1000 • 12 Low-Shipping Variants)'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Pure #FFFFFF background, 66%–86% fill, hairline borders & &lt;100KB compression (browser-local).
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="lg:col-span-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoTrim}
                      onChange={(e) => setAutoTrim(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                    />
                    Auto-trim margins
                  </label>

                  <button
                    type="button"
                    disabled={generatedVariants.length === 0}
                    onClick={handleDownloadAllZip}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Download All 12 (.zip)
                  </button>
                </div>
              </div>

              {generatedVariants.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                  {generatedVariants.map((v) => (
                    <div
                      key={v.id}
                      className="overflow-hidden rounded-xl border border-slate-200 bg-white flex flex-col justify-between"
                    >
                      <div className="bg-slate-50 p-2">
                        <img
                          src={v.dataUrl}
                          alt={v.label}
                          className="mx-auto aspect-square w-full rounded-lg border border-slate-200/80 object-contain bg-white"
                        />
                      </div>
                      <div className="p-2.5 space-y-1.5 border-t border-slate-100">
                        <p className="truncate text-[11px] font-bold text-slate-800">{v.label}</p>
                        <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                          <span>1000×1000 • {v.kb} KB</span>
                          <button
                            type="button"
                            onClick={() => handleDownloadSingle(v)}
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            <Download className="h-3 w-3" /> Save
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 py-14 text-center space-y-2">
                  <CheckCircle2 className="mx-auto h-9 w-9 text-slate-300" />
                  <p className="text-xs font-bold text-slate-700">
                    Upload 1 photo → get 12 Meesho Low-Shipping Variants at once
                  </p>
                  <p className="mx-auto max-w-md text-[11px] text-slate-500">
                    Upload ke baad Meesho Catalog panel me inme se jo image sabse kam shipping slab (₹55–₹61) dikhaye, usse live kar dein.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
