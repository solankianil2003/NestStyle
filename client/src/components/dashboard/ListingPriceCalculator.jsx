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
    maximumFractionDigits: 2,
  }).format(num);
}

export default function ListingPriceCalculator({ calculatorDefaults }) {
  const defaultBuf = calculatorDefaults?.defaultBufferSettings || {
    packagingCostPerOrder: 12,
    returnBufferPct: 15,
    targetMarginPct: 20,
  };
  const products = useMemo(() => calculatorDefaults?.products || [], [calculatorDefaults]);
  const recipes = useMemo(() => calculatorDefaults?.recipes || [], [calculatorDefaults]);

  const [platform, setPlatform] = useState('Meesho');
  const [selectedVariantKey, setSelectedVariantKey] = useState('custom');
  const [wholesaleCost, setWholesaleCost] = useState('170');
  const [gstPct, setGstPct] = useState('5');
  const [packingCost, setPackingCost] = useState(String(defaultBuf.packagingCostPerOrder ?? 12));
  const [commissionPct, setCommissionPct] = useState('0');
  const [returnBufferPct, setReturnBufferPct] = useState(String(defaultBuf.returnBufferPct ?? 15));
  const [targetMarginPct, setTargetMarginPct] = useState(String(defaultBuf.targetMarginPct ?? 20));

  const variantOptions = useMemo(() => {
    const list = [];
    for (const p of products) {
      for (const v of p.variants || []) {
        list.push({
          key: `${p._id}:${v._id}`,
          label: `${v.sku} — ${p.title} (${v.color}/${v.size})`,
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
      setPackingCost(String(defaultBuf.packagingCostPerOrder ?? 12));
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
  const netProfitAfterBuffer = round2(netProfitDelivered - returnBufferReserve);

  const inputCls =
    'mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3 py-2 text-sm text-white tabular-nums focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20';

  return (
    <section className="flex h-full flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#111522] p-5 shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/[0.07] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-500/30 bg-indigo-500/15 text-indigo-400">
            <Calculator className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-white truncate">
              Smart Listing Price &amp; Margin Calculator
            </h3>
            <p className="text-xs text-slate-400 truncate">
              Pre-fills real SKU costs, platform recipes &amp; return buffers.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 gap-1 rounded-xl border border-white/[0.07] bg-[#0D101B] p-1">
          {PLATFORMS.map((plat) => (
            <button
              key={plat.id}
              type="button"
              onClick={() => handlePlatformChange(plat)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                platform === plat.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {plat.id}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left Inputs */}
        <div className="xl:col-span-7 grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="block text-[11px] font-semibold text-slate-400">
              Load Product SKU (or Custom)
            </label>
            <select
              value={selectedVariantKey}
              onChange={(e) => handleVariantPick(e.target.value)}
              className="mt-1 block w-full rounded-xl border border-white/[0.08] bg-[#0D101B] px-3 py-2 text-xs text-white focus:border-indigo-500/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="custom">Custom Wholesale Cost</option>
              {variantOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} (₹{opt.costPrice})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400">
              Garment Cost (₹)
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={wholesaleCost}
              onChange={(e) => setWholesaleCost(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400">
              {platform} Packing (₹)
            </label>
            <input
              type="number"
              min="0"
              step="0.1"
              value={packingCost}
              onChange={(e) => setPackingCost(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-400">GST Rate (%)</label>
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
            <label className="block text-[11px] font-semibold text-slate-400">
              Marketplace Comm (%)
            </label>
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
            <label className="block text-[11px] font-semibold text-slate-400">
              Return Buffer (%)
            </label>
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
            <label className="block text-[11px] font-semibold text-slate-400">
              Target Margin (%)
            </label>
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

        {/* Highlighted Output Card */}
        <div className="xl:col-span-5 flex flex-col justify-between rounded-2xl border border-indigo-500/25 bg-[#151B33] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                Recommended {platform} Price
              </span>
              {denom <= 0.08 && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                  Capped
                </span>
              )}
            </div>
            <p className="mt-1.5 text-3xl font-extrabold text-white tabular-nums tracking-tight">
              ₹{recommendedListingPrice.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="mt-4 space-y-2 border-t border-white/[0.08] pt-3 text-xs tabular-nums">
            <div className="flex justify-between text-slate-300">
              <span>Expected Settlement</span>
              <span className="font-semibold text-white">{fmtINR(expectedBankSettlement)}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>GST ({gstRate}%) + Buffer</span>
              <span>
                −{fmtINR(gstDeduction)} / −{fmtINR(returnBufferReserve)}
              </span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Garment + Pack Cost</span>
              <span>−{fmtINR(baseUnitCost)}</span>
            </div>
            <div className="flex justify-between border-t border-white/[0.08] pt-2.5 text-[13px] font-bold">
              <span className="text-slate-200">Net Profit / Order</span>
              <span className={netProfitDelivered >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {fmtINR(netProfitDelivered)}
              </span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>After Buffer Reserve</span>
              <span className="font-semibold text-indigo-300">
                {fmtINR(netProfitAfterBuffer)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
