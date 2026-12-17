import { useEffect, useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';

const PLATFORMS = [
  { id: 'Meesho', defaultComm: 0 },
  { id: 'Flipkart', defaultComm: 12 },
  { id: 'Amazon', defaultComm: 15 },
];

function round2(n) {
  return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

function fmtINR(value) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: num % 1 === 0 ? 0 : 2,
  }).format(num);
}

export default function ListingPriceCalculator({ calculatorDefaults }) {
  const defaultBuf = calculatorDefaults?.defaultBufferSettings || {
    packagingCostPerOrder: 7.5,
    returnBufferPct: 12,
    targetMarginPct: 20,
  };
  const products = useMemo(() => calculatorDefaults?.products || [], [calculatorDefaults]);
  const recipes = useMemo(() => calculatorDefaults?.recipes || [], [calculatorDefaults]);

  const [platform, setPlatform] = useState('Meesho');
  const [selectedVariantKey, setSelectedVariantKey] = useState('custom');
  const [wholesaleCost, setWholesaleCost] = useState('170');
  const [gstPct, setGstPct] = useState('5');
  const [packingCost, setPackingCost] = useState(String(defaultBuf.packagingCostPerOrder ?? 7.5));
  const [commissionPct, setCommissionPct] = useState('0');
  const [returnBufferPct, setReturnBufferPct] = useState(String(defaultBuf.returnBufferPct ?? 12));
  const [targetMarginPct, setTargetMarginPct] = useState(String(defaultBuf.targetMarginPct ?? 20));

  const variantOptions = useMemo(() => {
    const list = [];
    for (const p of products) {
      for (const v of p.variants || []) {
        list.push({
          key: `${p._id}:${v._id}`,
          label: `${p.title} (${v.color} • ${v.size})`,
          costPrice: Number(v.costPrice) || 0,
          gstPct: Number(p.gstPct ?? 5),
        });
      }
    }
    return list;
  }, [products]);

  useEffect(() => {
    const platRecipes = recipes.filter((r) => r.platform === platform);
    const chosen = platRecipes.find((r) => r.isDefaultForPlatform) || platRecipes[0];
    if (chosen) {
      setPackingCost(String(chosen.totalPackagingCostPerOrder ?? 0));
    } else {
      setPackingCost(String(defaultBuf.packagingCostPerOrder ?? 7.5));
    }
  }, [platform, recipes, defaultBuf.packagingCostPerOrder]);

  const handlePlatformChange = (platObj) => {
    setPlatform(platObj.id);
    setCommissionPct(String(platObj.defaultComm));
  };

  const handleVariantPick = (key) => {
    setSelectedVariantKey(key);
    if (key === 'custom') return;
    const found = variantOptions.find((v) => v.key === key);
    if (found) {
      setWholesaleCost(String(found.costPrice));
      setGstPct(String(found.gstPct));
    }
  };

  const wCost = Math.max(0, Number(wholesaleCost) || 0);
  const pCost = Math.max(0, Number(packingCost) || 0);
  const gstRate = Math.max(0, Number(gstPct) || 0);
  const commRate = Math.max(0, Math.min(80, Number(commissionPct) || 0));
  const retBufRate = Math.max(0, Math.min(100, Number(returnBufferPct) || 0));
  const marginRate = Math.max(0, Math.min(80, Number(targetMarginPct) || 0));

  const baseUnitCost = round2(wCost + pCost);
  const returnBufferReserve = round2(baseUnitCost * (retBufRate / 100));
  const requiredNetRevenue = round2(baseUnitCost + returnBufferReserve);

  const gstShareOfListing = gstRate / (100 + gstRate);
  const denom = 1 - commRate / 100 - gstShareOfListing - marginRate / 100;
  const safeDenom = Math.max(0.08, denom);
  const recommendedListingPrice = Math.ceil(requiredNetRevenue / safeDenom);

  const marketplaceFee = round2(recommendedListingPrice * (commRate / 100));
  const expectedBankSettlement = round2(recommendedListingPrice - marketplaceFee);
  const gstDeduction = round2(recommendedListingPrice * gstShareOfListing);
  const netProfitDelivered = round2(expectedBankSettlement - gstDeduction - baseUnitCost);
  const netMarginPct =
    recommendedListingPrice > 0
      ? round2((netProfitDelivered / recommendedListingPrice) * 100)
      : 0;

  const inputCls =
    'mt-1 block w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/15';

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-bold text-slate-900 flex items-center gap-1.5">
              <Calculator className="h-4 w-4 text-emerald-600" />
              Quick Price Calculator
            </h3>
            <p className="text-xs text-slate-500">
              Simulate margins based on current operational buffers
            </p>
          </div>
        </div>

        {/* Platform Switcher Pills */}
        <div className="mt-3 inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          {PLATFORMS.map((plat) => (
            <button
              key={plat.id}
              type="button"
              onClick={() => handlePlatformChange(plat)}
              className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                platform === plat.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {plat.id}
            </button>
          ))}
        </div>

        {/* Compact Form Grid */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="col-span-3">
            <select
              value={selectedVariantKey}
              onChange={(e) => handleVariantPick(e.target.value)}
              aria-label="Pick product design or custom"
              className="block w-full rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              <option value="custom">Custom Cost Entry</option>
              {variantOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} (₹{opt.costPrice})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">Cost (₹)</label>
            <input
              type="number"
              min="0"
              step="1"
              value={wholesaleCost}
              onChange={(e) => setWholesaleCost(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">Pack (₹)</label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={packingCost}
              onChange={(e) => setPackingCost(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">RTO %</label>
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              value={returnBufferPct}
              onChange={(e) => setReturnBufferPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">GST %</label>
            <input
              type="number"
              min="0"
              max="28"
              step="0.5"
              value={gstPct}
              onChange={(e) => setGstPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">Comm %</label>
            <input
              type="number"
              min="0"
              max="80"
              step="0.5"
              value={commissionPct}
              onChange={(e) => setCommissionPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-500">Margin %</label>
            <input
              type="number"
              min="0"
              max="80"
              step="1"
              value={targetMarginPct}
              onChange={(e) => setTargetMarginPct(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      {/* Emerald Highlighted Result Strip */}
      <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 tabular-nums">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700">
            Recommended Price:{' '}
            <strong className="text-base font-extrabold text-slate-900">
              ₹{recommendedListingPrice.toLocaleString('en-IN')}
            </strong>
          </span>
          {denom <= 0.08 && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
              Capped
            </span>
          )}
        </div>
        <p className="mt-1 text-xs font-semibold text-emerald-700">
          Net Profit: {netProfitDelivered >= 0 ? `+${fmtINR(netProfitDelivered)}` : fmtINR(netProfitDelivered)}
          /order ({netMarginPct}% margin)
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          GST −{fmtINR(gstDeduction)} • RTO Buffer −{fmtINR(returnBufferReserve)}
        </p>
      </div>
    </section>
  );
}
