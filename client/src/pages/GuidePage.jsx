import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Boxes,
  Calculator,
  CheckCircle2,
  Droplets,
  IndianRupee,
  Landmark,
  LayoutDashboard,
  Package,
  PackageCheck,
  Receipt,
  RotateCcw,
  Settings,
  Shirt,
  Sparkles,
} from 'lucide-react';
import brand from '../config/brand';

const FLOW_STEPS = {
  hinglish: [
    '1. Packing Starter Kit',
    '2. Maal Inward (Stock)',
    '3. Daily Orders & Kharcha',
    '4. Return QC / Wash Queue',
    '5. Bank Payout & Net Profit',
  ],
  english: [
    '1. Packing Starter Kit',
    '2. Stock Inward',
    '3. Daily Orders & Kharcha',
    '4. Return QC / Wash Queue',
    '5. Bank Payout & Net Profit',
  ],
};

const GUIDE_SECTIONS = {
  hinglish: [
    {
      step: 'Step 1',
      title: 'Settings & Business Profile Setup',
      subtitle: 'Store identity aur default packaging/return buffers save karein',
      to: '/settings',
      cta: 'Settings Kholein',
      icon: Settings,
      points: [
        'Owner Name, Legal Business Name, aur Brand Name set karein.',
        'Agar GST number hai toh GSTIN daalein — state automatically detect ho jayega.',
        'Default Packaging Cost (₹7.50 - ₹12), Return Buffer (12-15%), aur Target Margin (20%) set karein.',
      ],
    },
    {
      step: 'Step 2',
      title: 'Micro-Packaging & Packing Recipes (1-Click Setup)',
      subtitle: 'Polybag, inner cover, tag, tape aur thermal label ka chhota kharcha bhi track karein',
      to: '/inventory?tab=packaging',
      cta: 'Packaging Kholein',
      icon: Package,
      points: [
        'Inventory → Packaging & Consumables me "One-Click Starter Kit" dabayein (Meesho/Flipkart/Amazon polybags, PP cover, hang tag, tape, label turant add ho jayenge).',
        '"+ Bundle" par click karke batayein kitne ₹ me kitne pcs laaye (e.g. 500 pcs ₹950 → ₹1.90/pc auto-calculate).',
        'Platform Packing Recipes me 1 order me lagne wale items save karein — dispatch hone par stock apne aap minus hota hai.',
      ],
    },
    {
      step: 'Step 3',
      title: 'Inventory: Design Add & Manufacturer Lot Inward',
      subtitle: 'Sirf wholesale purchase stock — koi SKU typing ya selling price zaroori nahi',
      to: '/inventory',
      cta: 'Products & Ledger Kholein',
      icon: Shirt,
      points: [
        '"+ New Design" me sirf Design Name, Manufacturer, Wholesale Cost/pc, aur Color × Size (M, L, XL, XXL) quantity daalein.',
        'Dubara naya maal aaye toh "+ Add Lot" dabayein — Date-Wise Stock & Order Ledger apne aap update ho jayega.',
        'Har design ke niche Inward (+), Daily Orders (-), aur Return QC Hold ek hi table me date-wise dikhta hai.',
      ],
    },
    {
      step: 'Step 4',
      title: 'Daily Orders & Returns Entry (30 Second Daily Routine)',
      subtitle: 'Roz shaam ko bina AWB ya Customer Name ke seedha total count daalein',
      to: '/orders',
      cta: 'Orders & Packing Kholein',
      icon: PackageCheck,
      points: [
        '"+ Log Daily Orders" dabakar Platform, Date, aur har size ke kitne pcs gaye wo daalein.',
        'Save karte hi garment stock aur platform packing kit dono auto-deduct ho jaate hain.',
        'RTO ya Customer Return aane par "Log Return / RTO" use karein — returned pcs pehle QC Queue me hold hote hain.',
      ],
    },
    {
      step: 'Step 5',
      title: 'Return QC & Wash Queue (Manual Checking)',
      subtitle: 'Bina physically check kiye koi return piece sellable stock me nahi jayega',
      to: '/return-qc',
      cta: 'Return QC Queue Kholein',
      icon: RotateCcw,
      points: [
        'Sidebar me "Return QC Queue" me saare pending returns aur wash-hold items alag dikhte hain.',
        'Add to Stock: Fresh piece turant sellable stock me add karein.',
        'Move to Wash → Washed & Add to Stock: Ganda ya trial-wear piece dhulne ke baad hi stock me laayein.',
        'Damaged: Phata ya swap piece permanently damage loss me book karein.',
      ],
    },
    {
      step: 'Step 6',
      title: 'Quick Daily Kharcha, Supplier Bills & Bank Settlements',
      subtitle: '₹20 stationery label se lekar bade supplier bills aur bank NEFT payouts sab ek jagah',
      to: '/expenses',
      cta: 'Expenses & Payouts Kholein',
      icon: Landmark,
      points: [
        'Expenses me "Quick Kharcha" chips (+ Stationery Labels, + Tape, + Tempo/Auto, + Helper/Tea) se chhote kharche 5 second me add karein.',
        'Bank Settlements tab me "Unsettled Delivered Orders" tick karke 1 click me NEFT payout reconcile karein.',
        'Command Center Dashboard par True Net Profit, Low Stock alerts, Quick Price Calculator aur CSV Exports dekhein.',
      ],
    },
  ],
  english: [
    {
      step: 'Step 1',
      title: 'Settings & Business Profile Setup',
      subtitle: 'Save your store identity and default cost buffers first',
      to: '/settings',
      cta: 'Open Settings',
      icon: Settings,
      points: [
        'Set your Owner Name, Legal Name, and Store/Brand Name.',
        'Add your 15-digit GSTIN (optional) to auto-detect state and keep tax exports ready.',
        'Configure default Packaging Cost, Return Buffer %, and Target Margin % used by the Quick Price Calculator.',
      ],
    },
    {
      step: 'Step 2',
      title: 'Micro-Packaging & Packing Recipes (1-Click Setup)',
      subtitle: 'Track every polybag, inner cover, hang tag, tape roll & shipping label',
      to: '/inventory?tab=packaging',
      cta: 'Open Packaging',
      icon: Package,
      points: [
        'Click "One-Click Starter Kit" in Packaging & Consumables to pre-load common marketplace packing supplies.',
        `Click "+ Bundle" to enter bundle qty & cost — ${brand.appName} computes weighted cost per piece automatically.`,
        'Save Platform Packing Recipes so dispatching orders deducts exact consumables automatically.',
      ],
    },
    {
      step: 'Step 3',
      title: 'Inventory: Design Setup & Manufacturer Lot Inward',
      subtitle: 'Pure purchase-cost stock tracking with Date-Wise Size Ledger',
      to: '/inventory',
      cta: 'Open Inventory',
      icon: Shirt,
      points: [
        'Create each design with Manufacturer, Wholesale Cost/pc, Extra Tag/Pack Cost, and Color × Size quantities.',
        'Use "+ Add Lot" whenever fresh stock arrives from manufacturers.',
        'View chronological lot inwards (+), daily order dispatches (-), and return QC holds in one Date Ledger.',
      ],
    },
    {
      step: 'Step 4',
      title: 'Daily Orders & Returns Entry (< 30 Seconds)',
      subtitle: 'Log daily design-wise counts without AWB or Customer details',
      to: '/orders',
      cta: 'Open Orders',
      icon: PackageCheck,
      points: [
        'Click "+ Log Daily Orders", pick Platform and Date, and enter quantities per Color/Size.',
        'Saving auto-deducts both garment stock and the selected platform packing kit.',
        'Use "Log Return / RTO" to send returned pieces safely to the Return QC Queue.',
      ],
    },
    {
      step: 'Step 5',
      title: 'Return QC & Wash Queue',
      subtitle: 'Inspect every return before moving it back to sellable inventory',
      to: '/return-qc',
      cta: 'Open Return QC Queue',
      icon: RotateCcw,
      points: [
        'Track Pending Inspection, In Wash / Repack, Damaged Loss, and Restocked counts clearly.',
        'Click "Add to Stock" for fresh pieces, "Move to Wash" for dusty items, or "Damaged" to book unsellable loss.',
      ],
    },
    {
      step: 'Step 6',
      title: 'Quick Daily Kharcha, Bills & Bank Settlements',
      subtitle: 'Capture every tiny spend alongside supplier bills & NEFT payouts',
      to: '/expenses',
      cta: 'Open Expenses & Payouts',
      icon: Landmark,
      points: [
        'Use 1-tap "Quick Kharcha" presets (Labels, Tape, Tempo, Helper/Tea) to log small daily costs in seconds.',
        'Select Unsettled Delivered Orders in Bank Settlements to reconcile NEFT/UTR payouts smoothly.',
        'Check Command Center for True Net Profit, Low Stock alerts, Price Calculator, and 1-Click CSV Exports.',
      ],
    },
  ],
};

const QUICK_CHEATSHEET = {
  hinglish: [
    {
      action: '+ Quick Kharcha Chips',
      where: 'Expenses & Payouts',
      effect: 'Stationery label, tape, tempo ya chai jaise chhote daily kharche 2 tap me save karta hai.',
      badge: 'Small Spend',
    },
    {
      action: '+ New Design / + Add Lot',
      where: 'Inventory → Products & Date Ledger',
      effect: 'Naya design ya factory lot add karta hai aur Date Ledger update karta hai.',
      badge: 'Stock +',
    },
    {
      action: '+ Log Daily Orders',
      where: 'Orders & Packing',
      effect: 'Aaj ke orders record karta hai; garments aur packing kit apne aap minus hote hain.',
      badge: 'Stock -',
    },
    {
      action: 'Return QC Decisions',
      where: 'Return QC Queue',
      effect: 'Check karne ke baad fresh piece restock, wash hold ya damaged mark karta hai.',
      badge: 'QC Safe',
    },
    {
      action: 'Reconcile Selected',
      where: 'Expenses → Bank Settlements',
      effect: 'Delivered orders tick karke 1 click me NEFT bank payout reconcile karta hai.',
      badge: 'Bank ₹',
    },
  ],
  english: [
    {
      action: '+ Quick Kharcha Presets',
      where: 'Expenses & Payouts',
      effect: 'Logs tiny daily spends (labels, tape, tempo, helper) in 2 taps.',
      badge: 'Small Spend',
    },
    {
      action: '+ New Design / + Add Lot',
      where: 'Inventory → Products & Date Ledger',
      effect: 'Adds a new design or incoming manufacturer lot to the Date Ledger.',
      badge: 'Stock +',
    },
    {
      action: '+ Log Daily Orders',
      where: 'Orders & Packing',
      effect: 'Logs daily counts and auto-deducts garments + packing kits.',
      badge: 'Stock -',
    },
    {
      action: 'Return QC Decisions',
      where: 'Return QC Queue',
      effect: 'Restocks verified items, holds wash items, or books damage loss.',
      badge: 'QC Safe',
    },
    {
      action: 'Reconcile Selected',
      where: 'Expenses → Bank Settlements',
      effect: 'Matches delivered orders against marketplace NEFT/UTR payouts.',
      badge: 'Bank ₹',
    },
  ],
};

export default function GuidePage() {
  const [lang, setLang] = useState('hinglish');
  const sections = GUIDE_SECTIONS[lang];
  const flow = FLOW_STEPS[lang];
  const cheatSheet = QUICK_CHEATSHEET[lang];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-[#0B131E] text-white p-6 sm:p-7 shadow-lg border border-slate-800">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-2.5 max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              <BookOpen className="h-3.5 w-3.5" />
              {brand.appName} Easy Walkthrough
            </span>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white">
              {lang === 'hinglish'
                ? 'Chote Kharche se Bank Payout Tak — Simple Seller Guide'
                : 'From Small Daily Costs to Bank Payouts — Simple Seller Guide'}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {lang === 'hinglish'
                ? 'Kam samay me apni poori online dukan (Meesho, Flipkart, Amazon) aur har chhote-bade kharche ka pakka hisab kaise rakhein.'
                : 'Manage your multi-marketplace inventory, micro-packaging, daily orders, returns, and payouts in just 2 minutes a day.'}
            </p>
          </div>

          <div className="inline-flex self-start rounded-xl border border-white/15 bg-white/[0.05] p-1 shrink-0">
            <button
              type="button"
              onClick={() => setLang('hinglish')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                lang === 'hinglish' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Simple Hinglish
            </button>
            <button
              type="button"
              onClick={() => setLang('english')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                lang === 'english' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Simple English
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-2">
          {flow.map((item, idx) => (
            <div key={item} className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white">
                {item}
              </span>
              {idx < flow.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 text-emerald-400 shrink-0 hidden sm:inline" />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Step Cards */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {sections.map((sec) => {
          const Icon = sec.icon;
          return (
            <div
              key={sec.step}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
            >
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="inline-block rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      {sec.step}
                    </span>
                    <h3 className="mt-1 text-base font-bold text-slate-900">{sec.title}</h3>
                  </div>
                </div>

                <p className="text-xs font-medium text-slate-500">{sec.subtitle}</p>

                <ul className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                  {sec.points.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex justify-end border-t border-slate-100 pt-3.5">
                <Link
                  to={sec.to}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
                >
                  {sec.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </section>

      {/* Quick Cheat-Sheet */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                {lang === 'hinglish'
                  ? 'Quick Cheat-Sheet — Kisse Kya Hota Hai?'
                  : 'Quick Cheat-Sheet — What Every Action Does'}
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'hinglish'
                  ? 'Ek nazar me har feature ka kaam samjhein'
                  : 'At-a-glance reference for daily shortcuts'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
              <Droplets className="h-3 w-3" /> QC Safe
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-slate-700">
              <Calculator className="h-3 w-3" /> Auto Math
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-xs sm:text-sm">
            <thead className="bg-slate-50/70 text-left text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3">Button / Action</th>
                <th className="px-4 py-3">Page / Tab</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-5 py-3">What It Does</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cheatSheet.map((row) => (
                <tr key={row.action} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {row.action}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
                    {row.where}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {row.badge}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-xs sm:text-sm text-slate-600">{row.effect}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Daily Routine Footer */}
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-white text-emerald-600">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">
              {lang === 'hinglish'
                ? 'Roz ka Simple Routine (2 Minute Daily)'
                : 'Simple 2-Minute Daily Routine'}
            </p>
            <p className="text-xs text-slate-600">
              {lang === 'hinglish'
                ? '1) Aaj ke orders daalein → 2) Chhota kharcha (tape/labels/tempo) Quick Kharcha se add karein → 3) Return QC check karein.'
                : '1) Log daily orders → 2) Add tiny expenses via Quick Kharcha → 3) Inspect returns in Return QC Queue.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-emerald-600" /> Dashboard
          </Link>
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Boxes className="h-3.5 w-3.5 text-slate-600" /> Inventory
          </Link>
          <Link
            to="/expenses"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Receipt className="h-3.5 w-3.5 text-amber-600" /> Quick Kharcha
          </Link>
          <Link
            to="/orders"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <IndianRupee className="h-3.5 w-3.5" /> Start Logging
          </Link>
        </div>
      </section>
    </div>
  );
}
