"use client";
import { useEffect, useState } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseEther, formatEther } from "viem";
import { ConnectButton } from "./ConnectButton";

const ADDR = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "0x0") as `0x${string}`;
const ABI = [
  { name: "createRound", type: "function", stateMutability: "payable", inputs: [{ name: "name", type: "string" }, { name: "durationDays", type: "uint256" }], outputs: [] },
  { name: "addProject", type: "function", stateMutability: "nonpayable", inputs: [{ name: "roundId", type: "uint256" }, { name: "name", type: "string" }], outputs: [] },
  { name: "contribute", type: "function", stateMutability: "payable", inputs: [{ name: "projectId", type: "uint256" }], outputs: [] },
  { name: "finalize", type: "function", stateMutability: "nonpayable", inputs: [{ name: "roundId", type: "uint256" }], outputs: [] },
  { name: "getRound", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "tuple", components: [{ name: "admin", type: "address" }, { name: "name", type: "string" }, { name: "matchingPool", type: "uint256" }, { name: "endTime", type: "uint256" }, { name: "finalized", type: "bool" }, { name: "createdAt", type: "uint256" }] }] },
  { name: "getProject", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "tuple", components: [{ name: "roundId", type: "uint256" }, { name: "owner", type: "address" }, { name: "name", type: "string" }, { name: "totalContrib", type: "uint256" }, { name: "contributorCount", type: "uint256" }, { name: "sumSqrt", type: "uint256" }, { name: "matched", type: "uint256" }] }] },
  { name: "getRoundProjects", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "uint256[]" }] },
  { name: "totalRounds", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
] as const;
const fmt = (a: string) => `${a.slice(0,6)}...${a.slice(-4)}`;

function ProjectRow({ id, busy, onContrib }: any) {
  const { data: p } = useReadContract({ address: ADDR, abi: ABI, functionName: "getProject", args: [id] });
  const [amt, setAmt] = useState("1");
  if (!p) return null;
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl px-4 py-3 space-y-2">
      <div className="flex justify-between"><span className="font-bold text-sm">{p.name}</span><span className="text-xs text-gray-500">by {fmt(p.owner)}</span></div>
      <div className="text-xs text-gray-500">{formatEther(p.totalContrib)} USDC from {p.contributorCount.toString()} backers{p.matched>0n && ` · matched +${formatEther(p.matched)}`}</div>
      <div className="flex gap-2"><input value={amt} onChange={e=>setAmt(e.target.value)} type="number" className="w-20 bg-gray-800 border border-gray-700 rounded-lg px-2 py-1.5 text-sm focus:outline-none" /><button onClick={()=>onContrib(id,amt)} disabled={busy} className="flex-1 py-1.5 bg-green-500 text-black font-bold rounded-lg hover:bg-green-400 disabled:opacity-40 text-sm">{busy?"...":"Contribute"}</button></div>
    </div>
  );
}

export default function App() {
  const { address, isConnected } = useAccount();
  const [tab, setTab] = useState<"view"|"create">("view");
  const [viewId, setViewId] = useState("0");
  const [projName, setProjName] = useState("");
  const [form, setForm] = useState({ name: "", pool: "100", days: "7" });
  const { data: total, refetch: rTotal } = useReadContract({ address: ADDR, abi: ABI, functionName: "totalRounds" });
  const { data: r, refetch: rR } = useReadContract({ address: ADDR, abi: ABI, functionName: "getRound", args: [BigInt(viewId||"0")] });
  const { data: projects, refetch: rP } = useReadContract({ address: ADDR, abi: ABI, functionName: "getRoundProjects", args: [BigInt(viewId||"0")] });
  const { writeContract, data: txHash, isPending, reset } = useWriteContract();
  const { isSuccess, isLoading: isConfirming } = useWaitForTransactionReceipt({ hash: txHash, query: { enabled: !!txHash } });
  useEffect(() => { if(!isSuccess) return; rTotal(); rR(); rP(); reset(); setProjName(""); setForm({name:"",pool:"100",days:"7"}); setTab("view"); }, [isSuccess]); // eslint-disable-line
  const busy = isPending || isConfirming;
  const isAdmin = address?.toLowerCase() === r?.admin.toLowerCase();
  const ended = r && Number(r.endTime)*1000 <= Date.now();

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3"><span className="text-2xl">🌱</span><span className="font-bold text-lg">Arc Quadratic</span><span className="text-xs bg-green-500/20 text-green-400 border border-green-500/30 px-2 py-0.5 rounded-full">{total?.toString() ?? "0"} rounds</span></div>
        <ConnectButton />
      </header>
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-8 space-y-6">
        <div className="text-center"><h1 className="text-4xl font-extrabold bg-gradient-to-br from-green-400 to-emerald-500 bg-clip-text text-transparent">Quadratic Funding 🌱</h1><p className="text-gray-400 text-sm mt-1">Match pool rewards broad support</p></div>
        {busy && <div className="text-center text-sm text-green-400 bg-green-500/10 border border-green-500/20 rounded-xl py-3 animate-pulse">{isPending ? "Confirm in wallet..." : "Processing..."}</div>}
        <div className="flex gap-2">{(["view","create"] as const).map(t => <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 rounded-xl text-sm font-semibold capitalize transition-all ${tab===t?"bg-green-500 text-black":"bg-gray-800 text-gray-400 hover:bg-gray-700"}`}>{t==="create"?"New Round":"View Round"}</button>)}</div>
        {tab === "create" && <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
          <div className="space-y-1"><label className="text-xs text-gray-500 uppercase tracking-wider">Round Name</label><input value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="Spring grants" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500" /></div>
          <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><label className="text-xs text-gray-500 uppercase tracking-wider">Matching Pool (USDC)</label><input value={form.pool} onChange={e=>setForm(f=>({...f,pool:e.target.value}))} type="number" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none" /></div><div className="space-y-1"><label className="text-xs text-gray-500 uppercase tracking-wider">Duration (days)</label><input value={form.days} onChange={e=>setForm(f=>({...f,days:e.target.value}))} type="number" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2.5 text-sm focus:outline-none" /></div></div>
          <button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"createRound",args:[form.name,BigInt(form.days||"1")],value:parseEther(form.pool||"0")})} disabled={!isConnected||busy||!form.name} className="w-full py-3 font-bold rounded-xl bg-gradient-to-r from-green-500 to-emerald-500 text-black hover:opacity-90 disabled:opacity-40">{busy?"...":"Create Round 🌱"}</button>
        </div>}
        {tab === "view" && <div className="space-y-4">
          <input value={viewId} onChange={e=>setViewId(e.target.value)} placeholder="Round ID" type="number" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500" />
          {r && <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-start"><div><h3 className="font-bold text-lg">{r.name}</h3><p className="text-xs text-gray-500">by {fmt(r.admin)}</p></div><span className="text-green-400 font-bold">{formatEther(r.matchingPool)} match</span></div>
            <div className="flex gap-2"><input value={projName} onChange={e=>setProjName(e.target.value)} placeholder="Add a project..." className="flex-1 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2 text-sm focus:outline-none" /><button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"addProject",args:[BigInt(viewId),projName]})} disabled={!isConnected||busy||!projName} className="px-3 py-2 bg-green-500 text-black font-bold rounded-xl hover:bg-green-400 disabled:opacity-40 text-sm">{busy?"...":"Add"}</button></div>
            <div className="space-y-2">{projects?.map(pid => <ProjectRow key={pid.toString()} id={pid} busy={busy} onContrib={(id:bigint,amt:string)=>writeContract({address:ADDR,abi:ABI,functionName:"contribute",args:[id],value:parseEther(amt||"0")})} />)}</div>
            {isAdmin && ended && !r.finalized && <button onClick={()=>writeContract({address:ADDR,abi:ABI,functionName:"finalize",args:[BigInt(viewId)]})} disabled={busy} className="w-full py-2.5 bg-green-500 text-black font-bold rounded-xl hover:bg-green-400 disabled:opacity-40">{busy?"...":"Finalize & Distribute Match"}</button>}
          </div>}
        </div>}
      </main>
      <footer className="border-t border-gray-800 py-4 text-center text-gray-600 text-xs">Built on <a href="https://arc.network" target="_blank" rel="noopener noreferrer" className="text-green-400 hover:underline">Arc Network</a></footer>
    </div>
  );
}
