import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Calculator, TrendingUp, AlertTriangle, CheckCircle, Settings, Target, Info, ScrollText, BarChart3, Edit3, PieChart as PieChartIcon, BarChart2, Download, Upload, ChevronRight, ChevronDown, ArrowUpDown, ChevronUp, Search, X } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from './firebase'; 

const YEARS = [2026, 2027, 2028, 2029, 2030];
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

// --- FORMATTERS E PARSERS ---
const formatCurrency = (val, currency = 'BRL') => {
  if (val === undefined || val === null || val === 0) return '-';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency, maximumFractionDigits: 2 }).format(val);
};

const formatPercent = (val) => {
  if (val === undefined || val === null) return '-';
  return new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(val);
};

const parseImportedNumber = (val) => {
  if (val === undefined || val === null) return 0;
  if (typeof val === 'number') return val;
  let str = String(val).trim();
  if (str === '') return 0;
  if (str.includes(',') && str.indexOf(',') > str.lastIndexOf('.')) {
      str = str.replace(/\./g, '').replace(',', '.'); 
  } else if (str.includes('.') && str.indexOf('.') > str.lastIndexOf(',')) {
      str = str.replace(/,/g, ''); 
  } else if (str.includes(',')) {
     str = str.replace(',', '.'); 
  }
  str = str.replace(/[^0-9\.-]/g, '');
  return parseFloat(str) || 0;
};

const downloadCSV = (content, filename) => {
  const blob = new Blob(["\uFEFF" + content], { type: 'text/csv;charset=utf-8;' }); 
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

// Gerador SVG Donut
function getDonutPath(x, y, outerRadius, innerRadius, startAngle, endAngle) {
  const startAngleRad = Math.PI * (startAngle - 90) / 180;
  const endAngleRad = Math.PI * (endAngle - 90) / 180;
  const p1x = x + outerRadius * Math.cos(startAngleRad);
  const p1y = y + outerRadius * Math.sin(startAngleRad);
  const p2x = x + outerRadius * Math.cos(endAngleRad);
  const p2y = y + outerRadius * Math.sin(endAngleRad);
  const p3x = x + innerRadius * Math.cos(endAngleRad);
  const p3y = y + innerRadius * Math.sin(endAngleRad);
  const p4x = x + innerRadius * Math.cos(startAngleRad);
  const p4y = y + innerRadius * Math.sin(startAngleRad);
  const largeArcFlag = endAngle - startAngle <= 180 ? 0 : 1;
  return `M ${p1x} ${p1y} A ${outerRadius} ${outerRadius} 0 ${largeArcFlag} 1 ${p2x} ${p2y} L ${p3x} ${p3y} A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${p4x} ${p4y} Z`;
}

// Componente inteligente de input (Jogadores)
const InputCell = ({ value, onChange, prefix = '', isPercent = false }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [localVal, setLocalVal] = useState(value);

  useEffect(() => { setLocalVal(value); }, [value]);

  const handleBlur = () => {
    setIsEditing(false);
    const num = parseFloat(localVal);
    if (!isNaN(num)) onChange(num);
    else setLocalVal(value);
  };

  if (isEditing) {
    return (
      <div className="relative flex items-center h-full min-w-[80px]">
        {prefix && <span className="absolute left-1 text-gray-500 text-xs font-bold">{prefix}</span>}
        <input 
          autoFocus type="number" value={localVal} onChange={(e) => setLocalVal(e.target.value)} onBlur={handleBlur} onKeyDown={(e) => e.key === 'Enter' && handleBlur()}
          className={`w-full bg-white border border-blue-500 rounded px-1 py-1 text-right text-sm outline-none shadow-sm ${prefix ? 'pl-5' : ''}`}
          step={isPercent ? "0.01" : "any"}
        />
        {isPercent && <span className="absolute right-1 text-gray-500 text-xs font-bold">%</span>}
      </div>
    );
  }

  let displayVal = localVal;
  if (!isNaN(localVal) && localVal !== '') {
     displayVal = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: isPercent ? 1 : 2, maximumFractionDigits: 2 }).format(localVal);
  }

  return (
    <div onClick={() => setIsEditing(true)} className="w-full cursor-text hover:bg-black/5 px-1 py-1 rounded text-right transition-colors relative min-h-[28px] flex items-center justify-end" title="Clique para editar">
      {prefix && <span className="absolute left-1 text-gray-400 text-xs font-bold pointer-events-none">{prefix}</span>}
      <span>{displayVal}</span>
      {isPercent && <span className="text-gray-500 text-xs font-bold ml-1">%</span>}
    </div>
  );
};

export default function App() {
  // --- STATE (FIREBASE STRICT) ---
  const [loading, setLoading] = useState(true);
  const [exchangeRates, setExchangeRates] = useState({ EUR: 6.05 });
  const [players, setPlayers] = useState([]); // INICIA VAZIO
  const [obligations, setObligations] = useState([]); // INICIA VAZIO

  // 1. Busca os dados do Firebase quando o painel abre
  useEffect(() => {
    const fetchData = async () => {
      try {
        const ratesSnap = await getDoc(doc(db, 'dashboard', 'exchangeRates'));
        if (ratesSnap.exists()) setExchangeRates(ratesSnap.data());

        const playersSnap = await getDoc(doc(db, 'dashboard', 'players'));
        if (playersSnap.exists()) {
           setPlayers(playersSnap.data().list || []);
        }

        const obsSnap = await getDoc(doc(db, 'dashboard', 'obligations'));
        if (obsSnap.exists()) {
           setObligations(obsSnap.data().list || []);
        }
      } catch (error) {
        console.error("Erro ao buscar dados do Firebase:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // Pivot Controls
  const [expandYears, setExpandYears] = useState({ 2026: true, 2027: false, 2028: false, 2029: false, 2030: false });
  const [expandGroup, setExpandGroup] = useState({ Clubes: true, Intermediários: true });

  // Sorting
  const [sortClubes, setSortClubes] = useState({ key: 'totalRow', direction: 'desc' });
  const [sortInt, setSortInt] = useState({ key: 'totalRow', direction: 'desc' });
  const [sortPlayers, setSortPlayers] = useState({ key: 'botaBrl', direction: 'desc' });

  // Filters
  const [filterQuery, setFilterQuery] = useState('');
  const [selectedCreditors, setSelectedCreditors] = useState([]);
  const [showFilterDropdown, setShowFilterDropdown] = useState(false);

  // General Controls
  const [only2026, setOnly2026] = useState(false);
  const [arrearsMode, setArrearsMode] = useState('none'); 
  const [customArrears, setCustomArrears] = useState({ 1:0, 2:0, 3:10, 4:10, 5:10, 6:10, 7:10, 8:10, 9:10, 10:10, 11:10, 12:10 }); 
  const [showCustomModal, setShowCustomModal] = useState(false);
  
  // VPL Controls
  const [showDiscounted, setShowDiscounted] = useState(false);
  const [discountRate, setDiscountRate] = useState(15.00); 
  const [limits, setLimits] = useState({ inf: 0.70, target: 1.00, sup: 1.20 });

  // Interaction
  const [hoveredSlice, setHoveredSlice] = useState(null);
  const fileInputPlayers = useRef(null);
  const fileInputObligations = useRef(null);
  const filterRef = useRef(null);

  // Fecha dropdown do filtro ao clicar fora
  useEffect(() => {
    function handleClickOutside(event) {
      if (filterRef.current && !filterRef.current.contains(event.target)) setShowFilterDropdown(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // --- FILTROS DE CREDORES ---
  const allCreditors = useMemo(() => Array.from(new Set(obligations.map(o => o.creditor))).sort(), [obligations]);
  const filteredCreditorsList = useMemo(() => {
    return allCreditors.filter(c => c.toLowerCase().includes(filterQuery.toLowerCase()));
  }, [allCreditors, filterQuery]);

  const toggleCreditorFilter = (creditor) => {
    setSelectedCreditors(prev => prev.includes(creditor) ? prev.filter(c => c !== creditor) : [...prev, creditor]);
  };

  // --- CALCULATIONS ---
  const sumTrValue = players.reduce((acc, p) => acc + p.trValue, 0);
  const sumAdjustedValue = players.reduce((acc, p) => acc + p.adjustedValue, 0);
  const totalMarketValueEUR = players.reduce((acc, p) => acc + (p.adjustedValue * p.pct), 0);
  const totalMarketValueBRL = totalMarketValueEUR * exchangeRates.EUR;

  const sortedPlayers = useMemo(() => {
    let sortable = [...players];
    sortable.sort((a, b) => {
      let aValue = a[sortPlayers.key];
      let bValue = b[sortPlayers.key];
      if (sortPlayers.key === 'botaEur') { aValue = a.adjustedValue * a.pct; bValue = b.adjustedValue * b.pct; } 
      else if (sortPlayers.key === 'botaBrl') { aValue = a.adjustedValue * a.pct * exchangeRates.EUR; bValue = b.adjustedValue * b.pct * exchangeRates.EUR; } 
      else if (sortPlayers.key === 'name') { aValue = a.name.toLowerCase(); bValue = b.name.toLowerCase(); }
      if (aValue < bValue) return sortPlayers.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortPlayers.direction === 'asc' ? 1 : -1;
      return 0;
    });
    return sortable;
  }, [players, sortPlayers, exchangeRates.EUR]);

  // VPL Factors
  const factors = useMemo(() => {
    const ratePercentage = discountRate / 100;
    const getDiscountFactor = (months) => 1 / Math.pow(1 + ratePercentage, months / 12);
    const f = { atrasado: 1 };
    YEARS.forEach(y => {
       MONTHS.forEach((m, i) => {
          const distance = (y - 2026) * 12 + i;
          f[`y${y}m${i+1}`] = getDiscountFactor(distance);
       });
    });
    return f;
  }, [discountRate]);

  // Process Obligations
  const processedData = useMemo(() => {
    const initSummary = () => {
      const s = { atrasado: 0, totalRow: 0 };
      YEARS.forEach(y => { s[`total${y}`] = 0; MONTHS.forEach((m, i) => s[`y${y}m${i+1}`] = 0); });
      return s;
    };

    const summaryNominal = { Clubes: initSummary(), Intermediários: initSummary(), Total: initSummary() };
    const summaryVPL = { Clubes: initSummary(), Intermediários: initSummary(), Total: initSummary() };
    const itemsByGroup = { Clubes: [], Intermediários: [] };

    const filteredObs = obligations.filter(ob => selectedCreditors.length === 0 || selectedCreditors.includes(ob.creditor));

    filteredObs.forEach(ob => {
      let g = ob.group;
      if (g !== 'Clubes' && g !== 'Intermediários') g = 'Clubes'; // Fallback de segurança

      const nominal = { ...ob, totalRow: ob.atrasado || 0 };
      const vpl = { ...ob, atrasado: ob.atrasado || 0, totalRow: 0 };
      
      let allocatedAtrasado = {};
      MONTHS.forEach((m, i) => allocatedAtrasado[`y2026m${i+1}`] = 0);

      if (arrearsMode === 'march') {
        allocatedAtrasado.y2026m3 = ob.atrasado || 0;
      } else if (arrearsMode === 'spread') {
        const spreadVal = (ob.atrasado || 0) / 12;
        MONTHS.forEach((m, i) => allocatedAtrasado[`y2026m${i+1}`] = spreadVal);
      } else if (arrearsMode === 'custom') {
        MONTHS.forEach((m, i) => {
           allocatedAtrasado[`y2026m${i+1}`] = (ob.atrasado || 0) * ((customArrears[i+1] || 0) / 100);
        });
      }

      YEARS.forEach(y => {
        nominal[`total${y}`] = 0;
        vpl[`total${y}`] = 0;

        MONTHS.forEach((m, i) => {
           const key = `y${y}m${i+1}`;
           let baseVal = ob[key] || 0;
           if (only2026 && y > 2026) baseVal = 0;
           const finalNominalVal = baseVal + (allocatedAtrasado[key] || 0);
           const finalVPLVal = finalNominalVal * factors[key];

           nominal[key] = finalNominalVal;
           nominal[`total${y}`] += finalNominalVal;
           nominal.totalRow += finalNominalVal;

           vpl[key] = finalVPLVal;
           vpl[`total${y}`] += finalVPLVal;
           vpl.totalRow += finalVPLVal;

           summaryNominal[g][key] += finalNominalVal;
           summaryNominal.Total[key] += finalNominalVal;
           summaryVPL[g][key] += finalVPLVal;
           summaryVPL.Total[key] += finalVPLVal;
        });

        summaryNominal[g][`total${y}`] += nominal[`total${y}`];
        summaryNominal.Total[`total${y}`] += nominal[`total${y}`];
        summaryVPL[g][`total${y}`] += vpl[`total${y}`];
        summaryVPL.Total[`total${y}`] += vpl[`total${y}`];
      });

      summaryNominal[g].atrasado += (ob.atrasado || 0);
      summaryNominal.Total.atrasado += (ob.atrasado || 0);
      summaryNominal[g].totalRow += nominal.totalRow;
      summaryNominal.Total.totalRow += nominal.totalRow;

      if (arrearsMode === 'none') {
        vpl.totalRow += (ob.atrasado || 0); 
      }
      
      summaryVPL[g].atrasado += (ob.atrasado || 0);
      summaryVPL.Total.atrasado += (ob.atrasado || 0);
      summaryVPL[g].totalRow += vpl.totalRow;
      summaryVPL.Total.totalRow += vpl.totalRow;

      itemsByGroup[g].push({ id: ob.id, creditor: ob.creditor, nominal, vpl });
    });

    ['Clubes', 'Intermediários'].forEach(g => {
      const sortConf = g === 'Clubes' ? sortClubes : sortInt;
      itemsByGroup[g].sort((a, b) => {
        const aVal = showDiscounted ? a.vpl[sortConf.key] : a.nominal[sortConf.key];
        const bVal = showDiscounted ? b.vpl[sortConf.key] : b.nominal[sortConf.key];
        
        if (sortConf.key === 'creditor') {
          return sortConf.direction === 'asc' ? a.creditor.localeCompare(b.creditor) : b.creditor.localeCompare(a.creditor);
        }
        if ((aVal||0) < (bVal||0)) return sortConf.direction === 'asc' ? -1 : 1;
        if ((aVal||0) > (bVal||0)) return sortConf.direction === 'asc' ? 1 : -1;
        return 0;
      });
    });

    return { itemsByGroup, summaryNominal, summaryVPL };
  }, [obligations, arrearsMode, customArrears, factors, selectedCreditors, sortClubes, sortInt, showDiscounted, only2026]);

  const activeSummaryData = showDiscounted ? processedData.summaryVPL : processedData.summaryNominal;
  const discountedTotalObligationsBRL = processedData.summaryVPL.Total.totalRow;
  const nominalTotalObligationsBRL = processedData.summaryNominal.Total.totalRow;
  const currentRatio = totalMarketValueBRL / (discountedTotalObligationsBRL || 1);
  
  const calculateAchievement = (ratio) => {
    if (ratio < limits.inf) return 0;
    if (ratio >= limits.sup) return 1.2;
    if (ratio <= limits.target) {
      return 0.6 + ((ratio - limits.inf) / (limits.target - limits.inf)) * 0.4;
    } else {
      return 1.0 + ((ratio - limits.target) / (limits.sup - limits.target)) * 0.2;
    }
  };

  const achievement = calculateAchievement(currentRatio);

  // --- IMPORT / EXPORT LOGIC COM FIREBASE ---
  const exportPlayers = () => {
    const header = "Atleta;Valor Transfer Room (€);Valor Ajustado (€);% Botafogo;Valor de Mercado Botafogo (€);Valor de Mercado Botafogo (R$)\n";
    const rows = players.map(p => {
      const vBotaEur = p.adjustedValue * p.pct;
      const vBotaBrl = vBotaEur * exchangeRates.EUR;
      return `${p.name};${p.trValue};${p.adjustedValue};${p.pct};${vBotaEur};${vBotaBrl}`;
    }).join("\n");
    downloadCSV(header + rows, "Valor_Mercado_Jogadores.csv");
  };

  const importPlayers = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setLoading(true); // Mostra loading visual
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = evt.target.result;
      const lines = text.split('\n').filter(l => l.trim() !== '');
      const newPlayers = [];
      let localSumEur = 0; let localSumBrl = 0;
      
      for (let i = 1; i < lines.length; i++) {
        // Aceita planilhas separadas por ponto e vírgula ou por tabulação (Excel direto)
        const cols = lines[i].includes(';') ? lines[i].split(';') : lines[i].split('\t');
        if (cols.length >= 4) {
          const trVal = parseImportedNumber(cols[1]);
          const adjVal = parseImportedNumber(cols[2]);
          let pctRaw = cols[3];
          let pct = 1.0;
          if (pctRaw) {
             if (pctRaw.includes('%')) pct = parseImportedNumber(pctRaw) / 100;
             else { const num = parseImportedNumber(pctRaw); pct = num > 1 ? num / 100 : num; }
          }
          const botaBrl = cols.length >= 6 ? parseImportedNumber(cols[5]) : 0;
          newPlayers.push({ id: i, name: cols[0], trValue: trVal, adjustedValue: adjVal, pct: pct });
          localSumEur += (adjVal * pct);
          localSumBrl += botaBrl;
        }
      }
      
      if (newPlayers.length > 0) {
         setPlayers(newPlayers);
         let newExch = { EUR: exchangeRates.EUR };
         if (localSumEur > 0 && localSumBrl > 0) {
            newExch = { EUR: localSumBrl / localSumEur };
            setExchangeRates(newExch);
            await setDoc(doc(db, 'dashboard', 'exchangeRates'), newExch); // Salva o câmbio
         }
         await setDoc(doc(db, 'dashboard', 'players'), { list: newPlayers }); // SALVA NO FIREBASE
      }
      e.target.value = null;
      setLoading(false);
    };
    reader.readAsText(file, "UTF-8");
  };

  const exportObligations = () => {
    const cols = ["Grupo", "Credor", "Atrasado Base"];
    YEARS.forEach(y => MONTHS.forEach((m, i) => cols.push(`${m}/${y.toString().slice(2)}`)));
    const header = cols.join(";") + "\n";
    
    const rows = obligations.map(o => {
      const row = [o.group, o.creditor, o.atrasado || 0];
      YEARS.forEach(y => MONTHS.forEach((m, i) => row.push(o[`y${y}m${i+1}`] || 0)));
      return row.join(";");
    }).join("\n");
    downloadCSV(header + rows, "Fluxo_Obrigacoes.csv");
  };

  const importObligations = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setLoading(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = evt.target.result;
      const lines = text.split('\n').filter(l => l.trim() !== '');
      const newObs = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].includes(';') ? lines[i].split(';') : lines[i].split('\t');
        if (cols.length >= 3) { 
          const ob = { id: i, group: cols[0]?.trim() || 'Clubes', creditor: cols[1]?.trim() || 'Desconhecido', atrasado: parseImportedNumber(cols[2]) };
          let colIdx = 3;
          YEARS.forEach(y => {
             MONTHS.forEach((m, mi) => {
                ob[`y${y}m${mi+1}`] = parseImportedNumber(cols[colIdx]);
                colIdx++;
             });
          });
          newObs.push(ob);
        }
      }
      if (newObs.length > 0) {
         setObligations(newObs);
         await setDoc(doc(db, 'dashboard', 'obligations'), { list: newObs }); // SALVA NO FIREBASE
      }
      e.target.value = null;
      setLoading(false);
    };
    reader.readAsText(file, "UTF-8");
  };

  // --- DATA PARA GRÁFICOS ---
  const pieDataSVG = useMemo(() => {
    if (players.length === 0) return { slices: [], total: 0 };
    const sorted = [...players].sort((a,b) => b.adjustedValue - a.adjustedValue);
    const top7 = sorted.slice(0, 7);
    const othersValue = sorted.slice(7).reduce((acc, p) => acc + p.adjustedValue, 0);
    const data = [...top7.map(p => ({ name: p.name, value: p.adjustedValue })), { name: 'Demais Jogadores', value: othersValue }].filter(d => d.value > 0);
    const total = data.reduce((acc, d) => acc + d.value, 0);
    const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#9ca3af'];
    let currentAngle = 0;
    const slices = data.map((d, i) => {
       const pct = d.value / total;
       const startAngle = currentAngle;
       const endAngle = currentAngle + (pct * 360);
       const pathData = getDonutPath(100, 100, 100, 50, startAngle, endAngle);
       currentAngle = endAngle;
       return { ...d, pct, color: colors[i], pathData };
    });
    return { slices, total };
  }, [players]);

  const barData = useMemo(() => {
    return YEARS.map(y => ({
      label: y.toString(),
      nominal: processedData.summaryNominal.Total[`total${y}`],
      discounted: processedData.summaryVPL.Total[`total${y}`]
    }));
  }, [processedData]);

  const maxBarValue = Math.max(...barData.map(d => Math.max(d.nominal, d.discounted)), 1);
  const variations = [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3];

  // --- RENDERS AUXILIARES ---
  const handleSortPivot = (group, key) => {
    const isClub = group === 'Clubes';
    const currentSort = isClub ? sortClubes : sortInt;
    const direction = (currentSort.key === key && currentSort.direction === 'desc') ? 'asc' : 'desc';
    if (isClub) setSortClubes({ key, direction });
    else setSortInt({ key, direction });
  };

  const getPivotSortIcon = (group, key) => {
    const isClub = group === 'Clubes';
    const currentSort = isClub ? sortClubes : sortInt;
    if (currentSort.key === key) {
      return currentSort.direction === 'asc' ? <ChevronUp size={12} className="inline text-blue-800" /> : <ChevronDown size={12} className="inline text-blue-800" />;
    }
    return <ArrowUpDown size={10} className="inline text-gray-400 opacity-50" />;
  };

  const getCellStyles = (ratio) => {
    if (ratio < limits.inf - 0.2) return { bg: '#450a0a', text: '#ffffff' }; 
    if (ratio < limits.inf - 0.1) return { bg: '#7f1d1d', text: '#ffffff' }; 
    if (ratio < limits.inf) return { bg: '#dc2626', text: '#ffffff' }; 
    if (ratio < limits.target) return { bg: '#fca5a5', text: '#000000' }; 
    if (ratio < limits.sup) return { bg: '#4ade80', text: '#000000' }; 
    if (ratio < limits.sup + 0.2) return { bg: '#16a34a', text: '#ffffff' }; 
    if (ratio < limits.sup + 0.4) return { bg: '#14532d', text: '#ffffff' }; 
    return { bg: '#052e16', text: '#ffffff' }; 
  };

  // Alterado para salvar no firebase a cada edição inline
  const handlePlayerChange = async (id, field, value) => {
    const updatedPlayers = players.map(p => p.id === id ? { ...p, [field]: Number(value) } : p);
    setPlayers(updatedPlayers);
    await setDoc(doc(db, 'dashboard', 'players'), { list: updatedPlayers });
  };

  const requestSort = (key) => {
    let direction = 'desc';
    if (sortPlayers && sortPlayers.key === key && sortPlayers.direction === 'desc') {
      direction = 'asc';
    }
    setSortPlayers({ key, direction });
  };

  const getSortIcon = (columnKey) => {
    if (sortPlayers?.key === columnKey) {
      return sortPlayers.direction === 'asc' ? <ChevronUp size={14} className="inline text-blue-600 ml-1" /> : <ChevronDown size={14} className="inline text-blue-600 ml-1" />;
    }
    return <ArrowUpDown size={12} className="inline text-gray-400 ml-1 opacity-50" />;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-black border-t-transparent rounded-full animate-spin"></div>
          <p className="text-gray-500 font-bold uppercase tracking-widest text-sm">Sincronizando Banco de Dados...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-800 pb-20">
      <header className="bg-black text-white p-6 shadow-md">
        <div className="max-w-[1400px] mx-auto flex flex-col justify-center gap-2">
          <h1 className="text-2xl md:text-3xl font-bold flex items-center gap-3">
            <Target className="text-white shrink-0" size={32} />
            Indicador de Cobertura Financeira: Valor de Mercado vs. Obrigações
          </h1>
          <p className="text-gray-400 text-sm uppercase tracking-widest font-semibold ml-11">Gestão de Metas | SAF Botafogo</p>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto p-4 md:p-6 space-y-8">
        
        {/* SECTION 1: INTRO & DASHBOARD */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col justify-center">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2"><Info className="text-gray-400" /> Objetivo da Meta</h2>
            <p className="text-gray-600 mb-4 leading-relaxed">
              Garantir a sustentabilidade financeira, monitorando se o clube possui <strong>ativos (jogadores)</strong> suficientes para cobrir suas <strong>obrigações a pagar (clubes e intermediários)</strong>.
            </p>
            <div className="bg-gray-100 p-4 rounded-lg flex items-center justify-center font-mono text-sm md:text-lg font-semibold border border-gray-200">
              <span className="mx-2 text-green-700 text-center">Valor de Mercado dos Jogadores</span> / <span className="mx-2 text-purple-700 text-center">Total de Obrigações (Descontado a {discountRate.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}% a.a.)</span>
            </div>
          </div>

          <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col justify-center items-center text-center relative overflow-hidden">
            <h3 className="text-gray-500 font-semibold mb-2 uppercase tracking-wider text-sm">Status Atual do Indicador</h3>
            <div className="text-5xl font-black text-black mb-1">{currentRatio.toFixed(2)}x</div>
            <p className="text-gray-500 text-xs">
              Para cada R$ 1,00 em obrigação, temos R$ {currentRatio.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})} em ativos.
            </p>
            
            <div className="w-full mt-5 space-y-3">
              <div className="flex justify-between items-center text-sm border-b pb-2">
                <span className="text-gray-600 text-left">Valor de Mercado dos Jogadores:</span>
                <span className="font-bold text-green-700">{formatCurrency(totalMarketValueBRL)}</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-gray-600 text-left pr-2">Total de Obrigações (Descontado):</span>
                <span className="font-bold text-purple-700 transition-all whitespace-nowrap">{formatCurrency(discountedTotalObligationsBRL)}</span>
              </div>
              <div className="text-[10px] text-gray-400 text-right mt-1 font-medium uppercase tracking-wide">
                Valor Nominal: {formatCurrency(nominalTotalObligationsBRL)}
              </div>
            </div>
            <div className={`absolute top-0 left-0 w-full h-1 ${achievement >= 1 ? 'bg-green-500' : achievement >= limits.inf ? 'bg-yellow-400' : 'bg-red-500'}`}></div>
          </div>
        </section>

        {/* SECTION 2: OBRIGAÇÕES */}
        <section className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          
          <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2"><ScrollText className="text-blue-700" /> Fluxo Consolidado</h2>
              <p className="text-gray-500 text-sm mt-1">Expanda os anos e as linhas para detalhamento. As colunas são clicáveis para ordenação.</p>
            </div>
            
            <div className="flex flex-wrap gap-2">
              <input type="file" accept=".csv" ref={fileInputObligations} onChange={importObligations} style={{ display: 'none' }} />
              <button onClick={() => fileInputObligations.current.click()} className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 text-sm font-medium rounded hover:bg-gray-50 shadow-sm transition-colors">
                <Upload size={16}/> Importar Dados
              </button>
              <button onClick={exportObligations} className="flex items-center gap-2 px-3 py-1.5 bg-black text-white border border-black text-sm font-medium rounded hover:bg-gray-800 shadow-sm transition-colors">
                <Download size={16}/> Exportar (CSV)
              </button>
            </div>
          </div>

          <div className="p-4 bg-white border-b border-gray-100 flex flex-col lg:flex-row items-start lg:items-center gap-4 shadow-sm relative z-10">
            
            {/* Filtro Credor */}
            <div className="relative" ref={filterRef}>
              <div className="flex items-center gap-2 border border-gray-300 rounded-md px-3 py-1.5 bg-white shadow-sm cursor-text" onClick={() => setShowFilterDropdown(true)}>
                 <Search size={16} className="text-gray-400"/>
                 <input 
                   type="text" placeholder="Filtrar Credor..." value={filterQuery} onChange={(e) => { setFilterQuery(e.target.value); setShowFilterDropdown(true); }}
                   className="outline-none text-sm w-48"
                 />
                 {selectedCreditors.length > 0 && (
                   <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-1.5 py-0.5 rounded-full">{selectedCreditors.length}</span>
                 )}
              </div>
              {showFilterDropdown && (
                <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-gray-200 shadow-xl rounded-md z-50 max-h-60 overflow-y-auto">
                   {selectedCreditors.length > 0 && (
                     <div className="p-2 border-b border-gray-100 flex flex-wrap gap-1">
                        {selectedCreditors.map(c => (
                           <div key={c} className="flex items-center gap-1 bg-gray-100 text-xs px-2 py-1 rounded">
                              <span className="truncate max-w-[150px]">{c}</span>
                              <X size={12} className="cursor-pointer text-gray-500 hover:text-red-500" onClick={() => toggleCreditorFilter(c)}/>
                           </div>
                        ))}
                     </div>
                   )}
                   <div className="p-2">
                     {filteredCreditorsList.map(c => (
                       <label key={c} className="flex items-center gap-2 p-1.5 hover:bg-gray-50 rounded cursor-pointer text-sm">
                         <input type="checkbox" checked={selectedCreditors.includes(c)} onChange={() => toggleCreditorFilter(c)} className="rounded text-blue-600"/>
                         <span className="truncate">{c}</span>
                       </label>
                     ))}
                     {filteredCreditorsList.length === 0 && <p className="text-xs text-gray-500 p-2 text-center">Nenhum credor encontrado.</p>}
                   </div>
                </div>
              )}
            </div>

            <div className="w-px h-6 bg-gray-300 hidden lg:block"></div>

            <div className="flex items-center gap-2 text-sm font-medium">
              <span className="text-gray-600">Alocar Atrasados em 2026:</span>
              <select 
                className="bg-gray-50 border border-gray-300 rounded-md px-2 py-1 outline-none focus:border-black font-semibold"
                value={arrearsMode} onChange={(e) => { setArrearsMode(e.target.value); if(e.target.value === 'custom') setShowCustomModal(true); }}
              >
                <option value="none">Não colocar</option>
                <option value="spread">Diluir em 12x</option>
                <option value="march">Tudo em Março</option>
                <option value="custom">Personalizar (%)</option>
              </select>
              {arrearsMode === 'custom' && <button onClick={() => setShowCustomModal(true)} className="text-blue-600 hover:text-blue-800"><Edit3 size={16}/></button>}
            </div>

            <div className="w-px h-6 bg-gray-300 hidden lg:block"></div>

            <div className="flex items-center gap-2 bg-purple-50 px-3 py-1.5 rounded border border-purple-200">
               <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-purple-800 select-none">
                  <input type="checkbox" className="form-checkbox text-purple-600 rounded w-4 h-4" checked={showDiscounted} onChange={(e) => setShowDiscounted(e.target.checked)} />
                  Valores Descontados (VPL)
               </label>
               {showDiscounted && (
                  <div className="flex items-center gap-1 border-l border-purple-300 pl-3 transition-all">
                    <span className="text-[10px] font-bold text-purple-600 uppercase">Taxa (a.a):</span>
                    <input type="number" value={discountRate} onChange={(e) => setDiscountRate(Number(e.target.value))} className="w-14 text-right outline-none text-purple-900 font-black bg-transparent border-b border-purple-400/50" step="0.5" />
                    <span className="text-purple-600 font-bold text-sm">%</span>
                  </div>
               )}
            </div>
            
            <div className="w-px h-6 bg-gray-300 hidden lg:block"></div>

            <label className="flex items-center gap-2 cursor-pointer text-sm font-medium px-3">
              <input type="checkbox" className="form-checkbox text-black rounded" checked={only2026} onChange={(e) => setOnly2026(e.target.checked)} />
              Considerar obrigações SOMENTE de 2026
            </label>
          </div>

          {/* TABELA DINÂMICA (PIVOT) */}
          <div className="overflow-x-auto bg-gray-50 relative pb-10 min-h-[200px]">
            {obligations.length === 0 ? (
               <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 gap-2">
                  <ScrollText size={32} className="opacity-50"/>
                  <p className="text-sm font-bold">Nenhum dado de obrigações encontrado no banco.</p>
                  <button onClick={() => fileInputObligations.current.click()} className="text-blue-500 text-xs underline mt-2">Importar a planilha de Fluxo agora</button>
               </div>
            ) : (
            <table className="w-full text-left text-xs whitespace-nowrap border-collapse">
              {/* === SESSÃO CLUBES === */}
              <thead className={`${showDiscounted ? 'bg-purple-100 text-purple-900 border-purple-300' : 'bg-gray-200 text-gray-800 border-gray-400'} border-y-2`}>
                <tr>
                  <th className="py-2 px-3 font-semibold min-w-[200px]" onClick={() => handleSortPivot('Clubes', 'creditor')}>
                    <span className="cursor-pointer hover:underline">Clubes / Credor {getPivotSortIcon('Clubes', 'creditor')}</span>
                  </th>
                  <th className="py-2 px-3 font-semibold text-right border-l border-black/10" title="Valor base sem desconto" onClick={() => handleSortPivot('Clubes', 'atrasado')}>
                     <span className="cursor-pointer hover:underline">Atrasado Base {getPivotSortIcon('Clubes', 'atrasado')}</span>
                  </th>
                  
                  {YEARS.map(y => (
                    <React.Fragment key={y}>
                      {expandYears[y] && MONTHS.map((m, i) => (
                        <th key={m} className={`py-2 px-2 font-medium text-right border-l border-black/5 ${!showDiscounted && y===2026 ? 'bg-blue-100/50' : ''}`} onClick={() => handleSortPivot('Clubes', `y${y}m${i+1}`)}>
                           <span className="cursor-pointer hover:underline">{m}/{y.toString().slice(2)} {getPivotSortIcon('Clubes', `y${y}m${i+1}`)}</span>
                        </th>
                      ))}
                      <th 
                        className={`py-2 px-3 font-bold text-right border-l border-black/10 select-none transition-colors ${showDiscounted ? 'bg-purple-200/50 hover:bg-purple-300' : 'bg-blue-200/50 hover:bg-blue-300'}`}
                      >
                        <div className="flex items-center justify-end gap-1 cursor-pointer" onClick={() => setExpandYears({...expandYears, [y]: !expandYears[y]})}>
                          {expandYears[y] ? <ChevronRight size={12}/> : <ChevronDown size={12}/>} 
                          <span onClick={(e) => { e.stopPropagation(); handleSortPivot('Clubes', `total${y}`); }} className="hover:underline">
                            {showDiscounted ? `VPL ${y}` : `Total ${y}`} {getPivotSortIcon('Clubes', `total${y}`)}
                          </span>
                        </div>
                      </th>
                    </React.Fragment>
                  ))}
                  
                  <th className={`py-2 px-4 font-black text-right border-l border-black/20 ${showDiscounted ? 'bg-purple-200' : 'bg-gray-300'}`} onClick={() => handleSortPivot('Clubes', 'totalRow')}>
                     <span className="cursor-pointer hover:underline">{showDiscounted ? 'VPL CLUBES' : 'TOTAL CLUBES'} {getPivotSortIcon('Clubes', 'totalRow')}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                <tr className={`font-bold cursor-pointer transition-colors text-sm ${showDiscounted ? 'bg-purple-50 hover:bg-purple-100' : 'bg-gray-100 hover:bg-gray-200'}`} onClick={() => setExpandGroup({...expandGroup, Clubes: !expandGroup.Clubes})}>
                  <td className="py-3 px-3 flex items-center gap-1"><ChevronDown size={14} className={`transition-transform ${!expandGroup.Clubes ? '-rotate-90' : ''}`}/> TOTAL CLUBES</td>
                  <td className="py-3 px-3 text-right border-l border-black/5">{formatCurrency(activeSummaryData.Clubes.atrasado)}</td>
                  {YEARS.map(y => (
                    <React.Fragment key={y}>
                      {expandYears[y] && MONTHS.map((m, i) => (
                        <td key={m} className="py-3 px-2 text-right border-l border-black/5 font-medium">{formatCurrency(activeSummaryData.Clubes[`y${y}m${i+1}`])}</td>
                      ))}
                      <td className="py-3 px-3 text-right border-l border-black/10 text-blue-900">{formatCurrency(activeSummaryData.Clubes[`total${y}`])}</td>
                    </React.Fragment>
                  ))}
                  <td className="py-3 px-4 text-right border-l border-black/20 text-[13px]">{formatCurrency(activeSummaryData.Clubes.totalRow)}</td>
                </tr>
                
                {expandGroup.Clubes && processedData.itemsByGroup.Clubes.map((itemPair) => {
                  const item = showDiscounted ? itemPair.vpl : itemPair.nominal;
                  return (
                    <tr key={item.id} className="hover:bg-gray-50 text-[11px] text-gray-700">
                      <td className="py-2 px-3 pl-8 truncate max-w-[200px] font-medium text-gray-900">{item.creditor}</td>
                      <td className={`py-2 px-3 text-right border-l border-gray-100 ${showDiscounted ? 'text-gray-400' : 'text-red-600'}`}>{formatCurrency(item.atrasado)}</td>
                      {YEARS.map(y => (
                        <React.Fragment key={y}>
                          {expandYears[y] && MONTHS.map((m, i) => (
                            <td key={m} className="py-2 px-2 text-right border-l border-gray-100">{formatCurrency(item[`y${y}m${i+1}`])}</td>
                          ))}
                          <td className={`py-2 px-3 text-right border-l border-gray-100 font-bold ${showDiscounted ? 'text-purple-800/70' : 'text-blue-800/70'}`}>{formatCurrency(item[`total${y}`])}</td>
                        </React.Fragment>
                      ))}
                      <td className="py-2 px-4 font-bold text-right border-l border-gray-200 bg-gray-50/50 text-[12px]">{formatCurrency(item.totalRow)}</td>
                    </tr>
                  );
                })}
              </tbody>

              {/* === SESSÃO INTERMEDIÁRIOS === */}
              <thead className={`${showDiscounted ? 'bg-purple-100 text-purple-900 border-purple-300' : 'bg-gray-200 text-gray-800 border-gray-400'} border-y-2`}>
                <tr>
                  <th className="py-2 px-3 font-semibold" onClick={() => handleSortPivot('Intermediários', 'creditor')}>
                    <span className="cursor-pointer hover:underline">Intermediários / Credor {getPivotSortIcon('Intermediários', 'creditor')}</span>
                  </th>
                  <th className="py-2 px-3 font-semibold text-right border-l border-black/10" onClick={() => handleSortPivot('Intermediários', 'atrasado')}>
                     <span className="cursor-pointer hover:underline">Atrasado Base {getPivotSortIcon('Intermediários', 'atrasado')}</span>
                  </th>
                  
                  {YEARS.map(y => (
                    <React.Fragment key={y}>
                      {expandYears[y] && MONTHS.map((m, i) => (
                        <th key={m} className={`py-2 px-2 font-medium text-right border-l border-black/5 ${!showDiscounted && y===2026 ? 'bg-blue-100/50' : ''}`} onClick={() => handleSortPivot('Intermediários', `y${y}m${i+1}`)}>
                           <span className="cursor-pointer hover:underline">{m}/{y.toString().slice(2)} {getPivotSortIcon('Intermediários', `y${y}m${i+1}`)}</span>
                        </th>
                      ))}
                      <th 
                        className={`py-2 px-3 font-bold text-right border-l border-black/10 select-none transition-colors ${showDiscounted ? 'bg-purple-200/50 hover:bg-purple-300' : 'bg-blue-200/50 hover:bg-blue-300'}`}
                      >
                        <div className="flex items-center justify-end gap-1 cursor-pointer" onClick={() => setExpandYears({...expandYears, [y]: !expandYears[y]})}>
                          {expandYears[y] ? <ChevronRight size={12}/> : <ChevronDown size={12}/>} 
                          <span onClick={(e) => { e.stopPropagation(); handleSortPivot('Intermediários', `total${y}`); }} className="hover:underline">
                            {showDiscounted ? `VPL ${y}` : `Total ${y}`} {getPivotSortIcon('Intermediários', `total${y}`)}
                          </span>
                        </div>
                      </th>
                    </React.Fragment>
                  ))}
                  
                  <th className={`py-2 px-4 font-black text-right border-l border-black/20 ${showDiscounted ? 'bg-purple-200' : 'bg-gray-300'}`} onClick={() => handleSortPivot('Intermediários', 'totalRow')}>
                     <span className="cursor-pointer hover:underline">{showDiscounted ? 'VPL AGENTES' : 'TOTAL AGENTES'} {getPivotSortIcon('Intermediários', 'totalRow')}</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                <tr className={`font-bold cursor-pointer transition-colors text-sm ${showDiscounted ? 'bg-purple-50 hover:bg-purple-100' : 'bg-gray-100 hover:bg-gray-200'}`} onClick={() => setExpandGroup({...expandGroup, Intermediários: !expandGroup.Intermediários})}>
                  <td className="py-3 px-3 flex items-center gap-1"><ChevronDown size={14} className={`transition-transform ${!expandGroup.Intermediários ? '-rotate-90' : ''}`}/> TOTAL INTERMEDIÁRIOS</td>
                  <td className="py-3 px-3 text-right border-l border-black/5">{formatCurrency(activeSummaryData.Intermediários.atrasado)}</td>
                  {YEARS.map(y => (
                    <React.Fragment key={y}>
                      {expandYears[y] && MONTHS.map((m, i) => (
                        <td key={m} className="py-3 px-2 text-right border-l border-black/5 font-medium">{formatCurrency(activeSummaryData.Intermediários[`y${y}m${i+1}`])}</td>
                      ))}
                      <td className="py-3 px-3 text-right border-l border-black/10 text-blue-900">{formatCurrency(activeSummaryData.Intermediários[`total${y}`])}</td>
                    </React.Fragment>
                  ))}
                  <td className="py-3 px-4 text-right border-l border-black/20 text-[13px]">{formatCurrency(activeSummaryData.Intermediários.totalRow)}</td>
                </tr>
                
                {expandGroup.Intermediários && processedData.itemsByGroup.Intermediários.map((itemPair) => {
                  const item = showDiscounted ? itemPair.vpl : itemPair.nominal;
                  return (
                    <tr key={item.id} className="hover:bg-gray-50 text-[11px] text-gray-700">
                      <td className="py-2 px-3 pl-8 truncate max-w-[200px] font-medium text-gray-900">{item.creditor}</td>
                      <td className={`py-2 px-3 text-right border-l border-gray-100 ${showDiscounted ? 'text-gray-400' : 'text-red-600'}`}>{formatCurrency(item.atrasado)}</td>
                      {YEARS.map(y => (
                        <React.Fragment key={y}>
                          {expandYears[y] && MONTHS.map((m, i) => (
                            <td key={m} className="py-2 px-2 text-right border-l border-gray-100">{formatCurrency(item[`y${y}m${i+1}`])}</td>
                          ))}
                          <td className={`py-2 px-3 text-right border-l border-gray-100 font-bold ${showDiscounted ? 'text-purple-800/70' : 'text-blue-800/70'}`}>{formatCurrency(item[`total${y}`])}</td>
                        </React.Fragment>
                      ))}
                      <td className="py-2 px-4 font-bold text-right border-l border-gray-200 bg-gray-50/50 text-[12px]">{formatCurrency(item.totalRow)}</td>
                    </tr>
                  );
                })}
              </tbody>

              {/* === TOTAIS GERAIS === */}
              <tfoot className={`font-black text-sm border-t-4 border-black ${showDiscounted ? 'bg-purple-900 text-white' : 'bg-gray-900 text-white'}`}>
                <tr>
                  <td className="py-4 px-3 uppercase tracking-wide">
                     {showDiscounted ? `TOTAL DESCONTADO` : 'TOTAL GERAL'}
                  </td>
                  <td className={`py-4 px-3 text-right border-l border-white/10 ${showDiscounted ? 'text-purple-300 opacity-60' : 'text-red-400'}`}>
                     {formatCurrency(activeSummaryData.Total.atrasado)}
                  </td>
                  {YEARS.map(y => (
                    <React.Fragment key={y}>
                      {expandYears[y] && MONTHS.map((m, i) => (
                        <td key={m} className="py-4 px-2 text-right text-[11px] font-medium border-l border-white/10 opacity-80">
                           {formatCurrency(activeSummaryData.Total[`y${y}m${i+1}`])}
                        </td>
                      ))}
                      <td className={`py-4 px-3 text-right border-l border-white/20 ${showDiscounted ? 'text-purple-200' : 'text-blue-300'}`}>
                         {formatCurrency(activeSummaryData.Total[`total${y}`])}
                      </td>
                    </React.Fragment>
                  ))}
                  <td className="py-4 px-4 text-right text-green-400 text-base border-l border-white/20">
                     {formatCurrency(activeSummaryData.Total.totalRow)}
                  </td>
                </tr>
              </tfoot>
            </table>
            )}
          </div>
          {showDiscounted && (
             <div className="bg-purple-50 px-4 py-2 border-t border-purple-200">
               <p className="text-xs text-purple-700 font-medium">* No cálculo do VPL Total, o valor "Atrasado Base" não é somado novamente para evitar dupla contagem, pois os pagamentos foram diluídos nas competências de 2026 e descontados nestes respectivos meses.</p>
             </div>
          )}
        </section>

        {/* GRÁFICO DE BARRAS (NOMINAL VS DESCONTADO) */}
        <section className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="text-lg font-bold text-gray-800 uppercase flex items-center gap-2 mb-6">
            <BarChart2 size={20} className="text-gray-500"/> Total de obrigações: Nominal x Descontado
          </h3>
          <div className="flex items-end gap-4 h-64 border-b-2 border-l-2 border-gray-200 pt-4 pb-2 px-4 relative w-full overflow-x-auto">
             <div className="absolute left-0 top-0 h-full w-full flex flex-col justify-between pointer-events-none opacity-20 z-0 pb-2">
                {[1, 0.75, 0.5, 0.25, 0].map(step => (
                  <div key={step} className="w-full border-t border-gray-400"></div>
                ))}
             </div>
             
             {barData.map((d, i) => (
                <div key={i} className="flex-1 flex flex-col items-center justify-end h-full gap-2 z-10 min-w-[80px] transition-all">
                   <div className="flex items-end gap-1 sm:gap-2 w-full justify-center h-full">
                      <div 
                        className="w-1/3 bg-blue-300 rounded-t shadow-sm relative group cursor-pointer transition-all duration-500 hover:opacity-80"
                        style={{ height: `${(d.nominal / maxBarValue) * 100}%` }}
                      >
                         <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 whitespace-nowrap z-50 transition-opacity">
                            Nominal: {formatCurrency(d.nominal)}
                         </div>
                      </div>
                      <div 
                        className="w-1/3 bg-purple-600 rounded-t shadow-sm relative group cursor-pointer transition-all duration-500 hover:opacity-80"
                        style={{ height: `${(d.discounted / maxBarValue) * 100}%` }}
                      >
                         <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 whitespace-nowrap z-50 transition-opacity">
                            VPL: {formatCurrency(d.discounted)}
                         </div>
                      </div>
                   </div>
                   <span className="text-xs font-bold text-gray-600 mt-2 truncate w-full text-center">{d.label}</span>
                </div>
             ))}
          </div>
          <div className="flex justify-center gap-6 mt-4">
             <div className="flex items-center gap-2"><div className="w-3 h-3 bg-blue-300 rounded"></div><span className="text-xs font-medium text-gray-600">Nominal</span></div>
             <div className="flex items-center gap-2"><div className="w-3 h-3 bg-purple-600 rounded"></div><span className="text-xs font-medium text-gray-600">Descontado (VPL)</span></div>
          </div>
        </section>

        {/* SECTION 3: ATIVOS (JOGADORES) */}
        <section className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            
           <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h2 className="text-xl font-bold flex items-center gap-2"><TrendingUp className="text-green-700" /> Valor de Mercado dos Jogadores</h2>
              <p className="text-gray-500 text-sm mt-1">O câmbio de paridade utilizado (R$ {exchangeRates.EUR.toLocaleString('pt-BR', {minimumFractionDigits: 2})}) é atualizado ao importar a base.</p>
            </div>
            
            <div className="flex flex-col items-end gap-3">
              <div className="bg-green-50 text-green-800 px-6 py-2 rounded-lg border border-green-200 shadow-sm flex flex-col items-end">
                <span className="text-xs uppercase font-bold text-green-600 mb-0.5">Valor de Mercado dos Jogadores</span>
                <span className="text-2xl font-black leading-none">{formatCurrency(totalMarketValueBRL)}</span>
              </div>
              <div className="flex gap-2">
                <input type="file" accept=".csv" ref={fileInputPlayers} onChange={importPlayers} style={{ display: 'none' }} />
                <button onClick={() => fileInputPlayers.current.click()} className="flex items-center gap-2 px-3 py-1.5 bg-white border border-gray-300 text-xs font-medium rounded hover:bg-gray-50 shadow-sm transition-colors">
                  <Upload size={14}/> Importar CSV
                </button>
                <button onClick={exportPlayers} className="flex items-center gap-2 px-3 py-1.5 bg-black text-white border border-black text-xs font-medium rounded hover:bg-gray-800 shadow-sm transition-colors">
                  <Download size={14}/> Exportar CSV
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[600px] min-h-[200px] relative">
            {players.length === 0 ? (
               <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-400 gap-2">
                  <TrendingUp size={32} className="opacity-50"/>
                  <p className="text-sm font-bold">Nenhum jogador cadastrado no banco.</p>
                  <button onClick={() => fileInputPlayers.current.click()} className="text-green-600 text-xs underline mt-2">Importar a planilha de Jogadores agora</button>
               </div>
            ) : (
             <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-gray-100 text-gray-600 sticky top-0 z-10 shadow-sm">
                <tr>
                  <th onClick={() => requestSort('name')} className="py-3 px-4 font-semibold cursor-pointer hover:bg-gray-200 select-none transition-colors">
                    Atleta {getSortIcon('name')}
                  </th>
                  <th onClick={() => requestSort('trValue')} className="py-3 px-4 font-semibold text-right cursor-pointer hover:bg-gray-200 select-none transition-colors" title="Referente ao dia 23/02/2026">
                     Valor Transfer Room (€) <span className="text-red-500 font-bold">*</span> {getSortIcon('trValue')}
                  </th>
                  <th onClick={() => requestSort('adjustedValue')} className="py-3 px-4 font-semibold text-right cursor-pointer hover:bg-gray-200 select-none transition-colors">
                    Valor Ajustado (€) {getSortIcon('adjustedValue')}
                  </th>
                  <th onClick={() => requestSort('pct')} className="py-3 px-4 font-semibold text-center cursor-pointer hover:bg-gray-200 select-none transition-colors">
                    % Botafogo {getSortIcon('pct')}
                  </th>
                  <th onClick={() => requestSort('botaEur')} className="py-3 px-4 font-semibold text-right bg-green-50/50 cursor-pointer hover:bg-green-100 select-none transition-colors">
                    Valor de Mercado Botafogo (€) {getSortIcon('botaEur')}
                  </th>
                  <th onClick={() => requestSort('botaBrl')} className="py-3 px-4 font-bold text-right bg-green-50 text-green-800 cursor-pointer hover:bg-green-200 select-none transition-colors">
                    Valor de Mercado Botafogo (R$) {getSortIcon('botaBrl')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {sortedPlayers.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 transition-colors bg-white">
                    <td className="py-2 px-4 font-medium text-gray-900">{p.name}</td>
                    <td className="py-1 px-2 border-l border-gray-100 w-40">
                      <InputCell value={p.trValue} onChange={(v) => handlePlayerChange(p.id, 'trValue', v)} prefix="€" />
                    </td>
                    <td className="py-1 px-2 border-l border-gray-100 w-40">
                      <InputCell value={p.adjustedValue} onChange={(v) => handlePlayerChange(p.id, 'adjustedValue', v)} prefix="€" />
                    </td>
                    <td className="py-1 px-2 border-l border-gray-100 w-24 bg-gray-50/50">
                       <InputCell value={p.pct * 100} onChange={(v) => handlePlayerChange(p.id, 'pct', v/100)} isPercent />
                    </td>
                    <td className="py-2 px-4 font-bold text-right bg-green-50/10 border-l border-green-50 text-green-700">
                      {formatCurrency(p.adjustedValue * p.pct, 'EUR')}
                    </td>
                    <td className="py-2 px-4 font-bold text-right bg-green-50/30 border-l border-green-100 text-green-800">
                      {formatCurrency(p.adjustedValue * p.pct * exchangeRates.EUR)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-800 text-white sticky bottom-0 z-10">
                <tr>
                  <td className="py-4 px-4 font-bold text-right">TOTAIS (Proporção Botafogo):</td>
                  <td className="py-4 px-4 font-bold text-right text-sm">
                    {formatCurrency(sumTrValue, 'EUR')}
                  </td>
                  <td className="py-4 px-4 font-bold text-right text-sm">
                    {formatCurrency(sumAdjustedValue, 'EUR')}
                  </td>
                  <td className="py-4 px-4 font-bold text-center text-sm text-gray-400">
                    -
                  </td>
                  <td className="py-4 px-4 font-bold text-right text-lg text-green-200">
                    {formatCurrency(totalMarketValueEUR, 'EUR')}
                  </td>
                  <td className="py-4 px-4 font-black text-right text-xl text-green-400">
                    {formatCurrency(totalMarketValueBRL)}
                  </td>
                </tr>
              </tfoot>
             </table>
            )}
          </div>
          <div className="px-6 pb-4 pt-4 bg-white border-t border-gray-200">
             <p className="text-xs text-gray-500 flex items-center gap-1"><span className="text-red-500 font-bold">*</span> Os valores da coluna "Valor Transfer Room (€)" são referentes ao dia 23 de fevereiro de 2026.</p>
          </div>
          
          {/* GRÁFICO PIE: JOGADORES MAIS VALIOSOS (SVG INTERATIVO) */}
          <div className="p-6 bg-gray-50 border-t border-gray-200">
            <h3 className="text-lg font-bold text-gray-800 uppercase flex items-center gap-2 mb-6">
              <PieChartIcon size={20} className="text-green-600"/> Jogadores Mais Valiosos
            </h3>
            <div className="flex flex-col md:flex-row items-center justify-center gap-8 lg:gap-16">
               
               <div className="relative w-64 h-64 flex items-center justify-center">
                  <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-xl overflow-visible z-10">
                    {pieDataSVG.slices.map((slice, i) => (
                      <path
                        key={i}
                        d={slice.pathData}
                        fill={slice.color}
                        onMouseEnter={() => setHoveredSlice(slice)}
                        onMouseLeave={() => setHoveredSlice(null)}
                        onTouchStart={() => setHoveredSlice(slice)}
                        className="cursor-pointer transition-all duration-200 hover:opacity-80"
                        style={{ transformOrigin: 'center', transform: hoveredSlice?.name === slice.name ? 'scale(1.03)' : 'scale(1)' }}
                      />
                    ))}
                  </svg>
                  
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                     <div className="w-28 h-28 rounded-full flex flex-col items-center justify-center">
                        {hoveredSlice ? (
                           <div className="text-center p-2 animate-in fade-in zoom-in duration-200">
                              <p className="text-[11px] font-bold leading-tight text-gray-600 truncate px-1 max-w-[100px]" title={hoveredSlice.name}>{hoveredSlice.name}</p>
                              <p className="text-[11px] font-black text-gray-900 my-0.5">{formatCurrency(hoveredSlice.value, 'EUR')}</p>
                              <p className="text-[11px] text-gray-500 font-bold">{formatPercent(hoveredSlice.pct)}</p>
                           </div>
                        ) : (
                           <span className="text-[11px] text-gray-400 uppercase font-bold tracking-widest text-center">Toque na<br/>Fatia</span>
                        )}
                     </div>
                  </div>
               </div>
               
               <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 w-full max-w-lg">
                 {pieDataSVG.slices.map((slice, i) => (
                   <div 
                     key={i} 
                     className={`flex items-center justify-between text-sm bg-white p-2 rounded shadow-sm border cursor-pointer transition-colors ${hoveredSlice?.name === slice.name ? 'border-gray-400 bg-gray-100' : 'border-gray-100 hover:bg-gray-50'}`}
                     onMouseEnter={() => setHoveredSlice(slice)}
                     onMouseLeave={() => setHoveredSlice(null)}
                     onTouchStart={() => setHoveredSlice(slice)}
                   >
                      <div className="flex items-center gap-2 truncate pr-2">
                        <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: slice.color }}></div>
                        <span className="font-medium text-gray-700 truncate">{slice.name}</span>
                      </div>
                      <div className="flex flex-col text-right shrink-0">
                        <span className="font-bold text-gray-900">{formatCurrency(slice.value, 'EUR')}</span>
                        <span className="text-[10px] text-gray-400 font-bold">{formatPercent(slice.pct)}</span>
                      </div>
                   </div>
                 ))}
               </div>
            </div>
          </div>
        </section>

        {/* SECTION 4: SENSITIVITY MATRIX & GOAL CALCULATOR */}
        <section className="space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-xl font-bold flex items-center gap-2 mb-2"><BarChart3 className="text-blue-600" /> Simulação de Cenários (Análise de Sensibilidade)</h2>
            <p className="text-sm text-gray-500 mb-6">A matriz abaixo mostra o indicador resultante das variações no valor de mercado (colunas) e nas obrigações descontadas (linhas). Responde em tempo real aos filtros acima.</p>
            
            <div className="overflow-x-auto pb-4">
              <div className="flex">
                <div 
                  className="flex items-center justify-center p-2 bg-gray-50 border-y border-l border-gray-300 text-xs font-bold text-gray-500 uppercase tracking-widest text-center rounded-l-lg min-w-[32px]" 
                  style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                >
                  Variação das Obrigações (VPL)
                </div>
                <table className="w-full text-center text-xs border-collapse">
                  <thead>
                    <tr>
                        <th colSpan={8} className="p-3 text-gray-500 font-bold uppercase tracking-widest bg-gray-50 border-y border-r border-gray-300 rounded-tr-lg">
                          Variação Valor de Mercado dos Jogadores
                        </th>
                    </tr>
                    <tr>
                        <th className="w-24 border p-2 bg-gray-100 border-gray-300"></th>
                        {variations.map(v => (
                          <th key={`head-${v}`} className={`border border-gray-300 p-2 font-bold bg-gray-100 ${v===0 ? 'text-blue-700 ring-inset ring-2 ring-blue-300' : 'text-gray-700'}`}>
                              {v === 0 ? 'Atual' : `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`}
                              <div className="text-[9px] font-normal text-gray-400 mt-1 whitespace-nowrap">
                                {formatCurrency(totalMarketValueBRL * (1 + v))}
                              </div>
                          </th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {variations.map((rowVar) => {
                        const obVal = discountedTotalObligationsBRL * (1 + rowVar);
                        return (
                          <tr key={`row-${rowVar}`}>
                              <th className={`border border-gray-300 p-2 font-bold text-right bg-gray-100 ${rowVar===0 ? 'text-blue-700 ring-inset ring-2 ring-blue-300' : 'text-gray-700'}`}>
                                {rowVar === 0 ? 'Atual' : `${rowVar > 0 ? '+' : ''}${Math.round(rowVar * 100)}%`}
                                <div className="text-[9px] font-normal text-gray-400 mt-1 whitespace-nowrap transition-all">
                                    {formatCurrency(obVal)}
                                </div>
                              </th>
                              {variations.map(colVar => {
                                const mvVal = totalMarketValueBRL * (1 + colVar);
                                const ratio = mvVal / (obVal || 1);
                                const styles = getCellStyles(ratio);
                                const isCenter = colVar === 0 && rowVar === 0;
                                return (
                                    <td 
                                      key={`cell-${colVar}-${rowVar}`} 
                                      className={`border border-gray-300 p-3 font-bold text-sm transition-transform hover:scale-110 hover:shadow-lg hover:z-20 cursor-default ${isCenter ? 'ring-2 ring-black z-10 relative shadow-xl' : ''}`} 
                                      style={{ backgroundColor: styles.bg, color: styles.text }}
                                      title={`VM: ${formatCurrency(mvVal)} / OB: ${formatCurrency(obVal)}`}
                                    >
                                      {ratio.toFixed(2)}x
                                    </td>
                                )
                              })}
                          </tr>
                        )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex justify-end gap-2 text-xs font-medium text-gray-500 mt-2">
               <span>Pior</span>
               <div className="w-4 h-4 bg-[#7f1d1d]"></div>
               <div className="w-4 h-4 bg-[#ef4444]"></div>
               <div className="w-4 h-4 bg-[#fca5a5]"></div>
               <div className="w-4 h-4 bg-[#bbf7d0]"></div>
               <div className="w-4 h-4 bg-[#4ade80]"></div>
               <div className="w-4 h-4 bg-[#16a34a]"></div>
               <span>Melhor</span>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-xl font-bold flex items-center gap-2 mb-2"><CheckCircle className="text-black" /> Régua e Atingimento da Meta</h2>
            <p className="text-sm text-gray-500 mb-6 leading-relaxed">
              A régua permite atingimentos parciais para valores entre o limite inferior e o limite superior. O atingimento será 0% para todos os casos em que o indicador estiver abaixo do limite inferior. O atingimento será 120% para todos os casos em que o indicador estiver acima do limite superior.
            </p>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              <div className="flex flex-col p-4 rounded bg-red-50 text-red-800 border border-red-100">
                <span className="text-[10px] md:text-[11px] uppercase tracking-wide font-bold">Não Atingimento (0%)</span>
                <span className="mt-2 text-sm flex items-center gap-1 font-medium">
                  Abaixo de <input type="number" step="0.01" className="w-14 bg-transparent font-black outline-none border-b border-red-300 text-red-900" value={limits.inf} onChange={(e) => setLimits({...limits, inf: Number(e.target.value)})}/>x
                </span>
              </div>
              <div className="flex flex-col p-4 rounded bg-yellow-50 text-yellow-800 border border-yellow-100">
                <span className="text-[10px] md:text-[11px] uppercase tracking-wide font-bold">Limite Inferior (60%)</span>
                <span className="mt-2 text-sm font-black text-yellow-900">{limits.inf.toFixed(2)}x</span>
              </div>
              <div className="flex flex-col p-4 rounded bg-green-50 text-green-800 border border-green-200 shadow-sm ring-1 ring-green-400">
                <span className="text-[10px] md:text-[11px] uppercase tracking-wide font-bold flex items-center gap-1"><Target size={14}/> Target (100%)</span>
                <span className="mt-2 text-sm flex items-center gap-1 font-medium">
                  Exatamente <input type="number" step="0.01" className="w-14 bg-transparent font-black outline-none border-b border-green-400 text-green-900" value={limits.target} onChange={(e) => setLimits({...limits, target: Number(e.target.value)})}/>x
                </span>
              </div>
              <div className="flex flex-col p-4 rounded bg-blue-50 text-blue-800 border border-blue-100">
                <span className="text-[10px] md:text-[11px] uppercase tracking-wide font-bold">Limite Superior (120%)</span>
                <span className="mt-2 text-sm flex items-center gap-1 font-medium">
                  <input type="number" step="0.01" className="w-14 bg-transparent font-black outline-none border-b border-blue-300 text-blue-900" value={limits.sup} onChange={(e) => setLimits({...limits, sup: Number(e.target.value)})}/>x ou mais
                </span>
              </div>
            </div>

            <div className="pt-2">
              <h3 className="text-sm font-bold text-gray-700 mb-3 text-center uppercase tracking-wide">Seu Cenário Atual ({currentRatio.toFixed(2)}x)</h3>
              
              {/* Barra de Progresso Preenchida */}
              <div className="relative h-6 bg-gray-200 rounded-full shadow-inner border border-gray-300">
                <div 
                  className={`absolute top-0 left-0 h-full transition-all duration-500 ease-out rounded-full ${achievement >= 1 ? 'bg-green-500' : achievement >= limits.inf ? 'bg-yellow-400' : 'bg-red-500'}`}
                  style={{ width: `${Math.min((achievement / 1.2) * 100, 100)}%` }}
                ></div>
                {/* Marcadores Verticais Subtis na Barra */}
                <div className="absolute top-0 h-full border-l border-white/40" style={{ left: '50%' }}></div>
                <div className="absolute top-0 h-full border-l border-black/20" style={{ left: '83.33%' }}></div>
              </div>
              
              {/* Rótulos da Barra */}
              <div className="relative mt-2 text-xs font-bold text-gray-400 h-4">
                <span className="absolute left-0">0%</span>
                <span className="absolute text-yellow-600" style={{ left: '50%', transform: 'translateX(-50%)' }}>60%</span>
                <span className="absolute text-green-600" style={{ left: '83.33%', transform: 'translateX(-50%)' }}>100%</span>
                <span className="absolute right-0 text-blue-600">120%</span>
              </div>

              <div className="text-center mt-6">
                <span className="text-5xl font-black text-gray-800">{formatPercent(achievement)}</span>
                <p className="text-sm text-gray-500 mt-1">de atingimento da meta com indicador em <strong>{currentRatio.toFixed(2)}x</strong>.</p>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 5: CONCLUSÃO */}
        <section className="bg-gray-900 text-white rounded-xl shadow-lg p-6 md:p-8">
          <h2 className="text-xl font-bold mb-6 flex items-center gap-2"><Settings className="text-gray-400" /> Considerações Finais</h2>
          <div className="space-y-6">
            
            <div className="bg-gray-800/50 rounded-lg border border-gray-700 overflow-hidden">
               <div className="bg-blue-900/50 px-4 py-2 border-b border-gray-700">
                 <h3 className="text-xs font-bold text-blue-400 uppercase tracking-wider">Recomendações</h3>
               </div>
               <div className="p-4 space-y-4">
                 <div>
                   <h4 className="text-sm font-bold text-white mb-1">Considerar todas as obrigações futuras</h4>
                   <p className="text-gray-300 text-sm leading-relaxed">
                     O indicador não deve se restringir às obrigações de curto prazo. Avaliar a totalidade do passivo garante a análise da solvência global e evita mascarar a alavancagem através da prorrogação de pagamentos para anos futuros.
                   </p>
                 </div>
                 <div className="h-px bg-gray-700/50"></div>
                 <div>
                   <h4 className="text-sm font-bold text-white mb-1">Distribuir corretamente os valores atrasados</h4>
                   <p className="text-gray-300 text-sm leading-relaxed">
                     A alocação realista das dívidas vencidas traz previsibilidade ao fluxo de caixa e permite mitigar riscos. Valores em atraso crítico devem ser priorizados, pois carregam risco de punições severas, como multas agressivas ou "transfer bans" na FIFA.
                   </p>
                 </div>
                 <div className="h-px bg-gray-700/50"></div>
                 <div>
                   <h4 className="text-sm font-bold text-white mb-1">Descontar as obrigações futuras</h4>
                   <p className="text-gray-300 text-sm leading-relaxed">
                     Se o valor do elenco representa os preços de "hoje", as dívidas também devem ser trazidas a valor presente (VPL). O desconto incorpora o custo do dinheiro no tempo, igualando a base de comparação entre os ativos imediatos e os passivos de longo prazo.
                   </p>
                 </div>
               </div>
            </div>

            <div className="bg-gray-800/50 rounded-lg border border-gray-700 overflow-hidden">
               <div className="bg-yellow-900/30 px-4 py-2 border-b border-gray-700">
                 <h3 className="text-xs font-bold text-yellow-500 uppercase tracking-wider">Observação</h3>
               </div>
               <div className="p-4">
                 <h4 className="text-sm font-bold text-white mb-1">Valor de mercado trata-se de estimativa</h4>
                 <p className="text-gray-300 text-sm leading-relaxed">
                   Os números do Transfer Room são projeções sem liquidez imediata. Em uma negociação real, o montante pode ser significativamente diferente devido à percepção de mercado, proximidade do fim do contrato ou histórico de lesões. É essencial revisar esses valores periodicamente com uma visão interna especializada, especialmente ao receber propostas concretas.
                 </p>
               </div>
            </div>

          </div>
        </section>
      </main>

      {/* MODAL ARREARS CUSTOM */}
      {showCustomModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-4 bg-gray-900 text-white flex justify-between items-center">
              <h3 className="font-bold flex items-center gap-2"><Edit3 size={18}/> Distribuição Personalizada de Atrasados</h3>
              <button onClick={() => setShowCustomModal(false)} className="text-gray-400 hover:text-white transition-colors">&times;</button>
            </div>
            <div className="p-6">
              <p className="text-sm text-gray-500 mb-6">
                Defina qual percentual (%) do montante total atrasado deve ser alocado em cada mês de 2026. O total ideal deve somar 100%.
              </p>
              
              <div className="grid grid-cols-2 gap-4 mb-6">
                {Object.keys(customArrears).map((key, i) => (
                  <div key={key} className="flex items-center justify-between bg-gray-50 p-2 rounded-lg border border-gray-200">
                    <span className="text-sm font-bold text-gray-600 w-16">{MONTHS[i]}/26</span>
                    <input 
                      type="number" 
                      className="w-20 border border-gray-300 rounded px-2 py-1 text-right text-sm outline-none focus:border-black transition-colors"
                      value={customArrears[key]}
                      onChange={(e) => setCustomArrears({...customArrears, [key]: Number(e.target.value)})}
                    />
                    <span className="text-xs font-bold text-gray-500 ml-1">%</span>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center p-4 bg-gray-100 rounded-lg border border-gray-200">
                <span className="font-bold text-gray-800 text-sm uppercase tracking-wide">Total Alocado:</span>
                <span className={`text-lg font-black ${Object.values(customArrears).reduce((a,b)=>a+b,0) === 100 ? 'text-green-600' : 'text-red-600'}`}>
                  {Object.values(customArrears).reduce((a,b)=>a+b,0)}%
                </span>
              </div>

              <button 
                onClick={() => setShowCustomModal(false)}
                className="w-full mt-6 bg-black text-white py-3 rounded-lg font-bold hover:bg-gray-800 transition-colors shadow-md"
              >
                Confirmar e Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}